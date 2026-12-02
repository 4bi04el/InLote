import { z } from 'zod';
import { visualElementSchema, formatSchema, type Format, type Template, type VisualElement, templateSchema, FORMATS, canvasSchema } from './documents';
import { workspaceSchema as workspaceV2Schema, migrateTemplateV1 as legacyV1, workspaceFieldSchema, type WorkspaceField } from './workspace-v2';
import { canvasFor } from '../rendering/formats';
export { workspaceFieldSchema, type WorkspaceField } from './workspace-v2';
export const WORKSPACE_SCHEMA_VERSION = 3 as const;
const id = z.string().trim().min(1).max(128);
const name = z.string().trim().min(1).max(200);
const fieldSource = z.strictObject({ kind: z.literal('field'), fieldId: id });
export const sharedContentSchema = z.discriminatedUnion('type', [
  z.strictObject({ id, name, type: z.literal('text'), source: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('fixed'), value: z.string() }), fieldSource]) }),
  z.strictObject({ id, name, type: z.literal('image'), source: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('fixed'), value: id.nullable() }), fieldSource]) }),
]);
export type SharedContent = z.infer<typeof sharedContentSchema>;
const instanceBase = { boardId: formatSchema };
export const visualInstanceSchema = z.discriminatedUnion('type', [
  visualElementSchema.options[0].omit({ content: true, binding: true }).extend({ ...instanceBase, contentId: id }),
  visualElementSchema.options[1].omit({ assetId: true, binding: true }).extend({ ...instanceBase, contentId: id }),
  visualElementSchema.options[2].extend(instanceBase),
]);
export type VisualInstance = z.infer<typeof visualInstanceSchema>;
const boardSchema = (format: Format) => z.strictObject({ id: z.literal(format), format: z.literal(format), canvas: canvasSchema, elements: z.array(visualInstanceSchema) });
export const workspaceSchema = z.strictObject({
  schemaVersion: z.literal(3), id, name, revision: z.number().int().positive(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  artboards: z.strictObject({ feed: boardSchema('feed'), story: boardSchema('story') }),
  dynamicFields: z.array(workspaceFieldSchema), contents: z.array(sharedContentSchema),
}).superRefine((doc, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  const fields = new Map(doc.dynamicFields.map((field) => [field.id, field]));
  const contents = new Map(doc.contents.map((content) => [content.id, content]));
  if (fields.size !== doc.dynamicFields.length || new Set(doc.dynamicFields.map((field) => field.key)).size !== fields.size) issue('ID ou chave de campo duplicado.');
  if (contents.size !== doc.contents.length) issue('ID de conteúdo duplicado.');
  const fieldOwners = new Set<string>(), used = new Set<string>(), ids = new Set<string>();
  for (const content of doc.contents) if (content.source.kind === 'field') {
    const field = fields.get(content.source.fieldId);
    if (!field || field.dataType !== content.type) issue('Campo ausente ou incompatível com conteúdo.');
    if (fieldOwners.has(content.source.fieldId)) issue('Um campo deve possuir um único conteúdo canônico.');
    fieldOwners.add(content.source.fieldId);
  }
  for (const boardId of ['feed', 'story'] as const) {
    const board = doc.artboards[boardId];
    if (board.canvas.height !== FORMATS[boardId].height) issue('Dimensões incompatíveis com a prancheta.');
    for (const element of board.elements) {
      if (ids.has(element.id)) issue('ID de instância duplicado.');
      ids.add(element.id);
      if (element.boardId !== boardId) issue('Instância pertence a outra prancheta.');
      if (element.type === 'text' && element.minFontSize > element.fontSize) issue('Fonte mínima inválida.');
      if (element.type === 'shape') continue;
      const content = contents.get(element.contentId);
      used.add(element.contentId);
      if (!content || content.type !== element.type) issue('Conteúdo ausente ou incompatível.');
      if (content?.source.kind === 'field') {
        const field = fields.get(content.source.fieldId);
        if (field && field.scope !== 'shared' && field.scope !== boardId) issue('Campo exclusivo não pode ser usado nesta prancheta.');
      }
    }
  }
  if (doc.contents.some((content) => !used.has(content.id))) issue('Conteúdo sem instância.');
});
export type Workspace = z.infer<typeof workspaceSchema>;
export function emptyWorkspace(): Workspace {
  const now = new Date().toISOString();
  return workspaceSchema.parse({ schemaVersion: 3, id: crypto.randomUUID(), name: 'Template sem título', revision: 1, createdAt: now, updatedAt: now, contents: [], dynamicFields: [],
    artboards: { feed: { id: 'feed', format: 'feed', canvas: canvasFor('feed'), elements: [] }, story: { id: 'story', format: 'story', canvas: canvasFor('story'), elements: [] } } });
}
/** Migração explícita, determinística e sem escrita: IDs de instâncias/campos preservados. */
export function migrateWorkspaceV2(input: unknown): Workspace {
  const legacy = workspaceV2Schema.parse(input);
  const contents: SharedContent[] = [];
  const fieldContents = new Map<string, string>();
  const artboards = { ...legacy.artboards } as unknown as Workspace['artboards'];
  for (const boardId of ['feed', 'story'] as const) {
    const elements = legacy.artboards[boardId].elements.map((element): VisualInstance => {
      if (element.type === 'shape') return { ...element, boardId };
      let contentId = element.binding ? fieldContents.get(element.binding.fieldId) : undefined;
      if (!contentId) {
        contentId = `content-${contents.length + 1}`;
        if (element.binding) fieldContents.set(element.binding.fieldId, contentId);
        contents.push(element.type === 'text'
          ? { id: contentId, name: element.name, type: 'text', source: element.binding ? { kind: 'field', fieldId: element.binding.fieldId } : { kind: 'fixed', value: element.content } }
          : { id: contentId, name: element.name, type: 'image', source: element.binding ? { kind: 'field', fieldId: element.binding.fieldId } : { kind: 'fixed', value: element.assetId } });
      }
      return instanceFromVisual(element, boardId, contentId);
    });
    artboards[boardId] = { ...legacy.artboards[boardId], elements };
  }
  return workspaceSchema.parse({ ...legacy, schemaVersion: 3, contents, artboards });
}
export function migrateTemplateV1(input: Template): Workspace { return migrateWorkspaceV2(legacyV1(input)); }
export function parseWorkspace(input: unknown): Workspace {
  if (typeof input === 'object' && input !== null && 'schemaVersion' in input) {
    if (input.schemaVersion === 1) return migrateTemplateV1(templateSchema.parse(input));
    if (input.schemaVersion === 2) return migrateWorkspaceV2(input);
  }
  return workspaceSchema.parse(input);
}
export function instanceFromVisual(element: VisualElement, boardId: Format, contentId?: string): VisualInstance {
  if (element.type === 'shape') return { ...element, boardId };
  if (element.type === 'text') { const { content: _value, binding: _binding, ...visual } = element; return { ...visual, boardId, contentId: contentId! }; }
  const { assetId: _value, binding: _binding, ...visual } = element;
  return { ...visual, boardId, contentId: contentId! };
}
export function contentFor(workspace: Workspace, element: VisualInstance) {
  return element.type === 'shape' ? undefined : workspace.contents.find((content) => content.id === element.contentId);
}
export function contentValue(content: SharedContent, fields: WorkspaceField[]): string | null {
  if (content.source.kind === 'fixed') return content.source.value;
  const field = fields.find((field) => content.source.kind === 'field' && field.id === content.source.fieldId);
  if (!field) throw new Error('Campo ausente.');
  return field.defaultValue;
}
export function contentUsages(workspace: Workspace, contentId: string) {
  return (['feed', 'story'] as const).flatMap((boardId) => workspace.artboards[boardId].elements
    .filter((entry) => entry.type !== 'shape' && entry.contentId === contentId).map((element) => ({ boardId, id: element.id, name: element.name })));
}
export function resolveElement(element: VisualInstance, workspace: Workspace): VisualElement {
  const { boardId: _board, ...visual } = element;
  if (element.type === 'shape') return visual as VisualElement;
  const content = contentFor(workspace, element);
  if (!content) throw new Error('Conteúdo ausente.');
  const { contentId: _id, ...properties } = visual as Exclude<VisualInstance, { type: 'shape' }>;
  const binding = content.source.kind === 'field' ? { fieldId: content.source.fieldId, target: element.type === 'text' ? 'content' as const : 'assetId' as const } : undefined;
  const value = contentValue(content, workspace.dynamicFields);
  return { ...properties, ...(element.type === 'text' ? { content: value } : { assetId: value, visible: element.visible && value !== null }), ...(binding ? { binding } : {}) } as VisualElement;
}
/** Projeção única compartilhada por prévia e exportação. */
export function boardTemplate(workspace: Workspace, format: Format): Template {
  const board = workspace.artboards[format];
  return templateSchema.parse({ id: workspace.id, schemaVersion: 1, name: workspace.name, revision: workspace.revision, createdAt: workspace.createdAt, updatedAt: workspace.updatedAt,
    format, canvas: board.canvas, elements: board.elements.map((element) => resolveElement(element, workspace)),
    dynamicFields: workspace.dynamicFields.filter((field) => field.scope === 'shared' || field.scope === format).map(({ id, key, name, dataType, defaultValue, required }) => ({ id, key, name, dataType, defaultValue, required })),
  });
}
export function defaultIssues(workspace: Workspace, format: Format): string[] {
  const used = new Set(workspace.artboards[format].elements.filter((element) => element.visible).flatMap((element) => {
    const content = contentFor(workspace, element); return content?.source.kind === 'field' ? [content.source.fieldId] : [];
  }));
  return workspace.dynamicFields.filter((field) => used.has(field.id) && field.required && (field.dataType === 'text' ? !field.defaultValue.trim() : field.defaultValue === null))
    .map((field) => `Preencha o valor padrão de “${field.name}” para exportar.`);
}
