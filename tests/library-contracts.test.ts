import { expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { libraryItemInputSchema, libraryListItemsSchema, libraryIdRequestSchema, libraryFoldersResultSchema, LIBRARY_CHANNELS } from '../electron/ipc/library-contracts';

const png = new Uint8Array(await readFile('tests/fixtures/library-test.png'));
const jpeg = new Uint8Array(await readFile('tests/fixtures/library-test.jpg'));

it('contratos B1 aceitam somente formatos reais declarados, IDs, nomes e limites válidos', () => {
  expect(libraryItemInputSchema.safeParse({ name: 'Foto.png', folderId: null, mediaType: 'image/png', bytes: png }).success).toBe(true);
  expect(libraryItemInputSchema.safeParse({ name: 'Foto.jpg', folderId: null, mediaType: 'image/jpeg', bytes: jpeg }).success).toBe(true);
  expect(libraryItemInputSchema.safeParse({ name: 'Foto.png', folderId: null, mediaType: 'image/png', bytes: jpeg }).success).toBe(false);
  expect(libraryItemInputSchema.safeParse({ name: '../Foto.png', folderId: null, mediaType: 'image/png', bytes: png }).success).toBe(false);
  expect(libraryItemInputSchema.safeParse({ name: 'Foto.png', folderId: '../escape', mediaType: 'image/png', bytes: png }).success).toBe(false);
  expect(libraryItemInputSchema.safeParse({ name: 'Foto.svg', folderId: null, mediaType: 'image/svg+xml', bytes: png }).success).toBe(false);
  expect(libraryIdRequestSchema.safeParse({ id: 'valid-id', path: '/private/file' }).success).toBe(false);
  expect(libraryListItemsSchema.parse({ offset: 0 }).limit).toBe(100);
  expect(libraryFoldersResultSchema.safeParse({ folders: [], revision: 1, recovered: false, path: '/private' }).success).toBe(false);
  expect(Object.values(LIBRARY_CHANNELS).every((channel) => channel.startsWith('inlote:library-'))).toBe(true);
});
