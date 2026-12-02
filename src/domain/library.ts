import { z } from 'zod';
import { imageMediaTypeSchema } from '../shared/image';

export const LIBRARY_SCHEMA_VERSION = 1 as const;
export const LIBRARY_MAX_ITEMS = 5_000;
export const LIBRARY_MAX_FOLDERS = 1_000;
export const LIBRARY_MAX_DEPTH = 16;
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/);
const name = z.string().trim().min(1).max(200).refine((value) => !/[\\/\u0000-\u001f\u007f]/u.test(value), 'Nome inválido.');
const timestamp = z.iso.datetime();

export const libraryFolderSchema = z.strictObject({
  id,
  name,
  parentId: id.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type LibraryFolder = z.infer<typeof libraryFolderSchema>;

export const libraryItemSchema = z.strictObject({
  id,
  assetId: id,
  name,
  folderId: id.nullable(),
  mediaType: imageMediaTypeSchema,
  width: z.number().int().positive().max(8192),
  height: z.number().int().positive().max(8192),
  bytes: z.number().int().positive().max(20 * 1024 * 1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type LibraryItem = z.infer<typeof libraryItemSchema>;

export const libraryIndexSchema = z.strictObject({
  schemaVersion: z.literal(LIBRARY_SCHEMA_VERSION),
  revision: z.number().int().positive(),
  createdAt: timestamp,
  updatedAt: timestamp,
  folders: z.array(libraryFolderSchema).max(LIBRARY_MAX_FOLDERS),
  items: z.array(libraryItemSchema).max(LIBRARY_MAX_ITEMS),
}).superRefine((index, ctx) => {
  const folders = new Map(index.folders.map((folder) => [folder.id, folder]));
  const report = (message: string, path: (string | number)[] = []) => ctx.addIssue({ code: 'custom', path, message });
  if (folders.size !== index.folders.length) report('ID de pasta duplicado.');
  const itemIds = new Set(index.items.map((item) => item.id));
  const assetIds = new Set(index.items.map((item) => item.assetId));
  if (itemIds.size !== index.items.length) report('ID de item duplicado.');
  if (assetIds.size !== index.items.length) report('Um binário não pode ter mais de uma entrada na biblioteca.');
  const siblingNames = new Set<string>();
  index.folders.forEach((folder, position) => {
    if (folder.parentId && !folders.has(folder.parentId)) report('Pasta pai inexistente.', ['folders', position, 'parentId']);
    const siblingKey = `${folder.parentId ?? '<root>'}\0${normalizeLibraryName(folder.name)}`;
    if (siblingNames.has(siblingKey)) report('Já existe uma pasta com esse nome nesse nível.', ['folders', position, 'name']);
    siblingNames.add(siblingKey);
  });
  const folderItems = new Set<string>();
  index.items.forEach((item, position) => {
    if (item.folderId && !folders.has(item.folderId)) report('Pasta do item inexistente.', ['items', position, 'folderId']);
    const key = `${item.folderId ?? '<root>'}\0${normalizeLibraryName(item.name)}`;
    if (folderItems.has(key)) report('Já existe um item com esse nome nessa pasta.', ['items', position, 'name']);
    folderItems.add(key);
  });
  for (const folder of index.folders) {
    const seen = new Set<string>();
    let current: LibraryFolder | undefined = folder;
    let depth = 0;
    while (current) {
      if (seen.has(current.id)) { report('Ciclo na hierarquia de pastas.'); break; }
      seen.add(current.id);
      if (++depth > LIBRARY_MAX_DEPTH) { report(`A hierarquia excede ${LIBRARY_MAX_DEPTH} níveis.`); break; }
      current = current.parentId ? folders.get(current.parentId) : undefined;
    }
  }
});
export type LibraryIndex = z.infer<typeof libraryIndexSchema>;

export const libraryIdSchema = id;
export const libraryNameSchema = name;

export function normalizeLibraryName(value: string) {
  return value.normalize('NFKC').toLowerCase();
}

export function emptyLibraryIndex(now = new Date().toISOString()): LibraryIndex {
  return { schemaVersion: LIBRARY_SCHEMA_VERSION, revision: 1, createdAt: now, updatedAt: now, folders: [], items: [] };
}
