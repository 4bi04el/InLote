import { expect, it } from 'vitest';
import { editorStateSchema, openTemplateSchema, putAssetSchema, saveTemplateSchema, storageRequest } from '../electron/ipc/storage-contracts';
import { emptyWorkspace } from '../src/domain/workspace';
import { pngHeader } from './png-fixture';
it('contratos validam confiança, aridade, IDs, PNG e entradas estritas', () => {
  expect(storageRequest(true, [{ id: 'valid-id' }], openTemplateSchema)).toEqual({ id: 'valid-id' });
  for (const trusted of [true, false]) for (const args of [[], [{ id: '../x' }], [{ id: '/tmp/x' }], [{ id: 'ok', path: '/tmp/x' }], [{ id: 'ok' }, {}]]) expect(() => storageRequest(trusted, args, openTemplateSchema)).toThrow();
  expect(() => storageRequest(false, [{ id: 'valid-id' }], openTemplateSchema)).toThrow();
  expect(putAssetSchema.safeParse({ id: 'ok', png: pngHeader(9000, 10) }).success).toBe(false);
  expect(putAssetSchema.safeParse({ id: 'ok', png: pngHeader(8192, 8192) }).success).toBe(false);
  expect(editorStateSchema.safeParse({ dirty: true, busy: false, path: '/tmp' }).success).toBe(false);
  const request = { document: emptyWorkspace(), expectedVersion: null, asCopy: false };
  expect(saveTemplateSchema.parse(request)).toEqual(request);
  expect(saveTemplateSchema.safeParse({ ...request, expectedVersion: '../escape' }).success).toBe(false);
  expect(saveTemplateSchema.safeParse({ ...request, target: '/private/path' }).success).toBe(false);
});
