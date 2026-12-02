import { z } from 'zod';
import type { StorageApi } from './storage-contracts';
import type { LibraryApi } from './library-contracts';
import { formatSchema } from '../../src/domain/documents';
import { MAX_PNG_BYTES, assertPngFormat } from '../../src/shared/png';

export const APP_INFO_CHANNEL = 'inlote:app-info' as const;
export const appInfoRequestSchema = z.undefined();
export const appInfoSchema = z.strictObject({
  name: z.literal('InLote'),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  platform: z.literal('linux'),
});
export type AppInfo = z.infer<typeof appInfoSchema>;
export const SAVE_PNG_CHANNEL = 'inlote:save-png' as const;
export const savePngRequestSchema = z.strictObject({
  format: formatSchema,
  png: z.instanceof(Uint8Array).refine((bytes) => bytes.byteLength >= 33 && bytes.byteLength <= MAX_PNG_BYTES),
}).superRefine((request, ctx) => {
  try { assertPngFormat(request.png, request.format); }
  catch { ctx.addIssue({ code: 'custom', path: ['png'], message: 'PNG inválido ou dimensões incompatíveis.' }); }
});
export const savePngResultSchema = z.strictObject({ status: z.enum(['saved', 'cancelled']) });
export type SavePngRequest = z.infer<typeof savePngRequestSchema>;
export type SavePngResult = z.infer<typeof savePngResultSchema>;
export interface InLoteApi extends StorageApi, LibraryApi {
  getAppInfo(): Promise<AppInfo>;
  savePng(request: SavePngRequest): Promise<SavePngResult>;
}

export function validateSavePngRequest(trustedSender: boolean, args: unknown[]): SavePngRequest {
  if (!trustedSender || args.length !== 1) throw new Error('Solicitação IPC não permitida.');
  const result = savePngRequestSchema.safeParse(args[0]);
  if (!result.success) throw new Error('Solicitação PNG inválida.');
  return result.data;
}

/** A função recebe um booleano calculado pelo main, nunca pelo renderer. */
export function validateAppInfoRequest(trustedSender: boolean, args: unknown[]) {
  if (!trustedSender || args.length > 0) throw new Error('Solicitação IPC não permitida.');
  appInfoRequestSchema.parse(args[0]);
}
