import { z } from 'zod';
import { workspaceSchema } from '../../src/domain/workspace';
import { MAX_PNG_BYTES, pngDimensions } from '../../src/shared/png';
export const storageIdSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
export const versionSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const pngBytesSchema = z.instanceof(Uint8Array).refine((bytes) => {
  try { const { width, height } = pngDimensions(bytes); return bytes.length <= MAX_PNG_BYTES && width > 0 && height > 0 && width <= 8192 && height <= 8192 && width * height * 4 <= 128 * 1024 * 1024; } catch { return false; }
}, 'PNG inválido ou acima dos limites.');
export const saveTemplateSchema = z.strictObject({ document: workspaceSchema, expectedVersion: versionSchema.nullable(), asCopy: z.boolean() });
export const openTemplateSchema = z.strictObject({ id: storageIdSchema });
export const putAssetSchema = z.strictObject({ id: storageIdSchema, png: pngBytesSchema });
export const editorStateSchema = z.strictObject({ dirty: z.boolean(), busy: z.boolean() });
export const templateResultSchema = z.strictObject({ document: workspaceSchema, version: versionSchema, recovered: z.boolean(), sourceSchemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3)]) });
export const templateSummarySchema = z.strictObject({ id: storageIdSchema, name: z.string(), createdAt: z.string().nullable(), updatedAt: z.string().nullable(), status: z.enum(['ready', 'recovered', 'unavailable']) });
export const storageOkSchema = z.strictObject({ status: z.literal('ok') });
export const assetResultSchema = z.strictObject({ id: storageIdSchema, png: pngBytesSchema });
export const assetStoredSchema = z.strictObject({ id: storageIdSchema });
export type TemplateResult = z.infer<typeof templateResultSchema>;
export type TemplateSummary = z.infer<typeof templateSummarySchema>;
export const STORAGE_CHANNELS = { listTemplates: 'inlote:templates-list', openTemplate: 'inlote:template-open', saveTemplate: 'inlote:template-save', putAsset: 'inlote:asset-put', getAsset: 'inlote:asset-get', setEditorState: 'inlote:editor-state' } as const;
export interface StorageApi {
  listTemplates(): Promise<TemplateSummary[]>;
  openTemplate(request: z.infer<typeof openTemplateSchema>): Promise<TemplateResult>;
  saveTemplate(request: z.infer<typeof saveTemplateSchema>): Promise<TemplateResult>;
  putAsset(request: z.infer<typeof putAssetSchema>): Promise<z.infer<typeof assetStoredSchema>>;
  getAsset(request: z.infer<typeof openTemplateSchema>): Promise<z.infer<typeof assetResultSchema>>;
  setEditorState(request: z.infer<typeof editorStateSchema>): Promise<z.infer<typeof storageOkSchema>>;
}
export function storageRequest<T>(trusted: boolean, args: unknown[], schema: z.ZodType<T>): T {
  if (!trusted || args.length !== 1) throw new Error('Solicitação IPC não permitida.');
  const result = schema.safeParse(args[0]);
  if (!result.success) throw new Error('Solicitação de armazenamento inválida.');
  return result.data;
}
