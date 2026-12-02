/** Contrato V2 congelado: validação/migração e referência de compatibilidade. Editor atual usa workspace.ts (V3). */
import { z } from 'zod';
import { canvasSchema, dynamicFieldSchema, templateSchema, visualElementSchema, FORMATS, type Format, type Template, type VisualElement } from './documents';
import { canvasFor } from '../rendering/formats';

export const WORKSPACE_SCHEMA_VERSION = 2 as const;
export const fieldScopeSchema = z.enum(['shared', 'feed', 'story']);
export const workspaceFieldSchema = z.discriminatedUnion('dataType', [
  dynamicFieldSchema.options[0].extend({ scope: fieldScopeSchema, maxLength: z.number().int().positive().optional() }),
  dynamicFieldSchema.options[1].extend({ scope: fieldScopeSchema }),
]).superRefine((field, ctx) => {
  if (field.dataType === 'text' && field.maxLength !== undefined && Array.from(field.defaultValue).length > field.maxLength) {
    ctx.addIssue({ code: 'custom', path: ['defaultValue'], message: 'Valor padrão excede o limite de caracteres.' });
  }
});
export type WorkspaceField = z.infer<typeof workspaceFieldSchema>;
function boardSchema(format: Format) {
  return z.strictObject({ id: z.literal(format), format: z.literal(format), canvas: canvasSchema, elements: z.array(visualElementSchema) });
}
export const workspaceSchema = z.strictObject({
  schemaVersion: z.literal(WORKSPACE_SCHEMA_VERSION), id: z.string().min(1).max(128), name: z.string().trim().min(1).max(200),
  revision: z.number().int().positive(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  artboards: z.strictObject({ feed: boardSchema('feed'), story: boardSchema('story') }),
  dynamicFields: z.array(workspaceFieldSchema),
}).superRefine((workspace, ctx) => {
  const fields = new Map(workspace.dynamicFields.map((field) => [field.id, field]));
  if (fields.size !== workspace.dynamicFields.length) ctx.addIssue({ code: 'custom', path: ['dynamicFields'], message: 'ID de campo duplicado.' });
  if (new Set(workspace.dynamicFields.map((field) => field.key)).size !== workspace.dynamicFields.length) ctx.addIssue({ code: 'custom', path: ['dynamicFields'], message: 'Chave de campo duplicada.' });
  const ids = new Set<string>();
  for (const format of ['feed', 'story'] as const) {
    const board = workspace.artboards[format];
    if (board.id !== format || board.format !== format || board.canvas.height !== FORMATS[format].height) ctx.addIssue({ code: 'custom', path: ['artboards', format], message: 'Formato ou dimensões incompatíveis.' });
    board.elements.forEach((element, index) => {
      if (ids.has(element.id)) ctx.addIssue({ code: 'custom', path: ['artboards', format, 'elements', index], message: 'ID de elemento duplicado.' });
      ids.add(element.id);
      if (element.type === 'text' && element.minFontSize > element.fontSize) ctx.addIssue({ code: 'custom', message: 'Fonte mínima inválida.' });
      if (element.type === 'shape' || !element.binding) return;
      const field = fields.get(element.binding.fieldId);
      if (!field || field.dataType !== (element.type === 'text' ? 'text' : 'image') || (field.scope !== 'shared' && field.scope !== format)) {
        ctx.addIssue({ code: 'custom', path: ['artboards', format, 'elements', index, 'binding'], message: 'Vínculo de campo incompatível com tipo ou prancheta.' });
      }
    });
  }
});
export type Workspace = z.infer<typeof workspaceSchema>;

export function emptyWorkspace(): Workspace {
  const now = new Date().toISOString();
  return workspaceSchema.parse({ schemaVersion: 2, id: crypto.randomUUID(), name: 'Template sem título', revision: 1, createdAt: now, updatedAt: now,
    artboards: { feed: { id: 'feed', format: 'feed', canvas: canvasFor('feed'), elements: [] }, story: { id: 'story', format: 'story', canvas: canvasFor('story'), elements: [] } }, dynamicFields: [],
  });
}

/** Conversão explícita: preserva IDs/layout; a outra prancheta nasce vazia. */
export function migrateTemplateV1(input: Template): Workspace {
  const legacy = templateSchema.parse(input);
  const empty = emptyWorkspace();
  return workspaceSchema.parse({
    ...empty, id: legacy.id, name: legacy.name, revision: legacy.revision, createdAt: legacy.createdAt, updatedAt: legacy.updatedAt,
    artboards: { ...empty.artboards, [legacy.format]: { id: legacy.format, format: legacy.format, canvas: legacy.canvas, elements: legacy.elements.map((element) => element.type === 'text'
      ? { ...element, fontWeight: element.fontWeight === 'normal' ? 400 : element.fontWeight === 'bold' ? 700 : element.fontWeight, fontStyle: element.fontStyle ?? 'normal' } : element) } },
    dynamicFields: legacy.dynamicFields.map((field) => ({ ...field, scope: legacy.format })),
  });
}
export function parseWorkspace(input: unknown): Workspace {
  if (typeof input === 'object' && input !== null && 'schemaVersion' in input && input.schemaVersion === 1) return migrateTemplateV1(templateSchema.parse(input));
  return workspaceSchema.parse(input);
}

export function resolveElement(element: VisualElement, fields: WorkspaceField[]): VisualElement {
  if (element.type === 'shape' || !element.binding) return element.type === 'image' && !element.assetId ? { ...element, visible: false } : element;
  const field = fields.find((entry) => entry.id === element.binding?.fieldId);
  if (element.type === 'text' && field?.dataType === 'text') return { ...element, content: field.defaultValue };
  if (element.type === 'image' && field?.dataType === 'image') return { ...element, assetId: field.defaultValue, visible: element.visible && field.defaultValue !== null };
  throw new Error('Campo dinâmico não encontrado ou incompatível.');
}

/** Adaptador em memória para o renderizador de uma composição; não é um arquivo V1 novo. */
export function boardTemplate(workspace: Workspace, format: Format, resolveDefaults = true): Template {
  const fields = workspace.dynamicFields.filter((field) => field.scope === 'shared' || field.scope === format);
  const board = workspace.artboards[format];
  return templateSchema.parse({
    id: workspace.id, schemaVersion: 1, name: workspace.name, revision: workspace.revision, createdAt: workspace.createdAt, updatedAt: workspace.updatedAt,
    format, canvas: board.canvas, elements: resolveDefaults ? board.elements.map((element) => resolveElement(element, fields)) : board.elements,
    dynamicFields: fields.map(({ id, key, name, dataType, defaultValue, required }) => ({ id, key, name, dataType, defaultValue, required })),
  });
}
export function defaultIssues(workspace: Workspace, format: Format): string[] {
  const used = new Set(workspace.artboards[format].elements.flatMap((element) => element.type !== 'shape' && element.visible && element.binding ? [element.binding.fieldId] : []));
  return workspace.dynamicFields.filter((field) => used.has(field.id) && field.required &&
    (field.dataType === 'text' ? !field.defaultValue.trim() : field.defaultValue === null)).map((field) => `Preencha o valor padrão de “${field.name}” para exportar.`);
}
