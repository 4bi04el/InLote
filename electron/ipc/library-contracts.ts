import { z } from 'zod';
import { libraryFolderSchema, libraryIdSchema, libraryItemSchema, libraryNameSchema } from '../../src/domain/library';
import { imageMediaTypeSchema, MAX_IMAGE_BYTES, validateImageBytes } from '../../src/shared/image';
import { pngDimensions } from '../../src/shared/png';

export const LIBRARY_CHANNELS = {
  listFolders: 'inlote:library-folders-list',
  listItems: 'inlote:library-items-list',
  createFolder: 'inlote:library-folder-create',
  renameFolder: 'inlote:library-folder-rename',
  moveFolder: 'inlote:library-folder-move',
  deleteFolder: 'inlote:library-folder-delete',
  importImage: 'inlote:library-image-import',
  renameItem: 'inlote:library-item-rename',
  moveItem: 'inlote:library-item-move',
  removeItem: 'inlote:library-item-remove',
  getThumbnail: 'inlote:library-thumbnail-get',
  getImage: 'inlote:library-image-get',
  getUsage: 'inlote:library-item-usage',
  confirmRecovery: 'inlote:library-recovery-confirm',
} as const;

export const libraryOkSchema = z.strictObject({ revision: z.number().int().positive() });
export const libraryFolderInputSchema = z.strictObject({ name: libraryNameSchema, parentId: libraryIdSchema.nullable() });
export const libraryFolderRenameSchema = z.strictObject({ id: libraryIdSchema, name: libraryNameSchema });
export const libraryFolderMoveSchema = z.strictObject({ id: libraryIdSchema, parentId: libraryIdSchema.nullable() });
export const libraryItemInputSchema = z.strictObject({ name: libraryNameSchema, folderId: libraryIdSchema.nullable(), mediaType: imageMediaTypeSchema,
  bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.byteLength <= MAX_IMAGE_BYTES, 'Imagem acima do limite.') }).superRefine((request, ctx) => {
  try { validateImageBytes(request.bytes, request.mediaType); }
  catch { ctx.addIssue({ code: 'custom', path: ['bytes'], message: 'Imagem inválida, MIME divergente ou acima dos limites.' }); }
});
export const libraryItemRenameSchema = z.strictObject({ id: libraryIdSchema, name: libraryNameSchema });
export const libraryItemMoveSchema = z.strictObject({ id: libraryIdSchema, folderId: libraryIdSchema.nullable() });
export const libraryListItemsSchema = z.strictObject({ folderId: libraryIdSchema.nullable().optional(), query: z.string().trim().max(200).optional(), offset: z.number().int().min(0).max(5_000).default(0), limit: z.number().int().min(1).max(100).default(100) });
export const libraryIdRequestSchema = z.strictObject({ id: libraryIdSchema });
export const libraryNoArgsSchema = z.undefined();
export const libraryFoldersResultSchema = z.strictObject({ folders: z.array(libraryFolderSchema).max(1_000), revision: z.number().int().positive(), recovered: z.boolean() });
export const libraryItemsResultSchema = z.strictObject({ items: z.array(libraryItemSchema).max(100), total: z.number().int().nonnegative(), revision: z.number().int().positive(), recovered: z.boolean() });
export const libraryImportResultSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('created'), item: libraryItemSchema, revision: z.number().int().positive() }),
  z.strictObject({ status: z.literal('duplicate'), item: libraryItemSchema, revision: z.number().int().positive() }),
]);
export const libraryThumbnailSchema = z.strictObject({ id: libraryIdSchema, png: z.instanceof(Uint8Array).refine((bytes) => {
  try { const size = pngDimensions(bytes); return bytes.length <= 1024 * 1024 && size.width <= 256 && size.height <= 256; } catch { return false; }
}) });
export const libraryImageSchema = z.strictObject({ id: libraryIdSchema, mediaType: imageMediaTypeSchema, bytes: z.instanceof(Uint8Array).refine((bytes) => bytes.byteLength <= MAX_IMAGE_BYTES) }).superRefine((image, ctx) => {
  try { validateImageBytes(image.bytes, image.mediaType); }
  catch { ctx.addIssue({ code: 'custom', path: ['bytes'], message: 'Imagem retornada inválida ou MIME divergente.' }); }
});
export const libraryUsageSchema = z.strictObject({ itemId: libraryIdSchema, templateCount: z.number().int().nonnegative() });

export interface LibraryApi {
  listLibraryFolders(): Promise<z.infer<typeof libraryFoldersResultSchema>>;
  listLibraryItems(request: z.input<typeof libraryListItemsSchema>): Promise<z.infer<typeof libraryItemsResultSchema>>;
  createLibraryFolder(request: z.infer<typeof libraryFolderInputSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  renameLibraryFolder(request: z.infer<typeof libraryFolderRenameSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  moveLibraryFolder(request: z.infer<typeof libraryFolderMoveSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  deleteLibraryFolder(request: z.infer<typeof libraryIdRequestSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  importLibraryImage(request: z.infer<typeof libraryItemInputSchema>): Promise<z.infer<typeof libraryImportResultSchema>>;
  renameLibraryItem(request: z.infer<typeof libraryItemRenameSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  moveLibraryItem(request: z.infer<typeof libraryItemMoveSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  removeLibraryItem(request: z.infer<typeof libraryIdRequestSchema>): Promise<z.infer<typeof libraryOkSchema>>;
  getLibraryThumbnail(request: z.infer<typeof libraryIdRequestSchema>): Promise<z.infer<typeof libraryThumbnailSchema>>;
  getLibraryImage(request: z.infer<typeof libraryIdRequestSchema>): Promise<z.infer<typeof libraryImageSchema>>;
  getLibraryItemUsage(request: z.infer<typeof libraryIdRequestSchema>): Promise<z.infer<typeof libraryUsageSchema>>;
  confirmLibraryRecovery(): Promise<z.infer<typeof libraryOkSchema>>;
}
