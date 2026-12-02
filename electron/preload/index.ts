import { contextBridge, ipcRenderer } from 'electron';
import { z } from 'zod';
import { STORAGE_CHANNELS, openTemplateSchema, saveTemplateSchema, putAssetSchema, editorStateSchema, templateResultSchema, templateSummarySchema, assetResultSchema, assetStoredSchema, storageOkSchema } from '../ipc/storage-contracts';
import { APP_INFO_CHANNEL, appInfoSchema, SAVE_PNG_CHANNEL, savePngRequestSchema, savePngResultSchema, type InLoteApi, type SavePngRequest } from '../ipc/contracts';
import { LIBRARY_CHANNELS, libraryFoldersResultSchema, libraryListItemsSchema, libraryItemsResultSchema, libraryFolderInputSchema, libraryFolderRenameSchema, libraryFolderMoveSchema, libraryIdRequestSchema, libraryOkSchema, libraryItemInputSchema, libraryImportResultSchema, libraryItemRenameSchema, libraryItemMoveSchema, libraryThumbnailSchema, libraryImageSchema, libraryUsageSchema } from '../ipc/library-contracts';

const api: InLoteApi = Object.freeze({
  listTemplates: async () => z.array(templateSummarySchema).parse(await ipcRenderer.invoke(STORAGE_CHANNELS.listTemplates)),
  openTemplate: async (request: Parameters<InLoteApi['openTemplate']>[0]) => templateResultSchema.parse(await ipcRenderer.invoke(STORAGE_CHANNELS.openTemplate, openTemplateSchema.parse(request))),
  saveTemplate: async (request: Parameters<InLoteApi['saveTemplate']>[0]) => templateResultSchema.parse(await ipcRenderer.invoke(STORAGE_CHANNELS.saveTemplate, saveTemplateSchema.parse(request))),
  putAsset: async (request: Parameters<InLoteApi['putAsset']>[0]) => assetStoredSchema.parse(await ipcRenderer.invoke(STORAGE_CHANNELS.putAsset, putAssetSchema.parse(request))),
  getAsset: async (request: Parameters<InLoteApi['getAsset']>[0]) => assetResultSchema.parse(await ipcRenderer.invoke(STORAGE_CHANNELS.getAsset, openTemplateSchema.parse(request))),
  setEditorState: async (request: Parameters<InLoteApi['setEditorState']>[0]) => storageOkSchema.parse(await ipcRenderer.invoke(STORAGE_CHANNELS.setEditorState, editorStateSchema.parse(request))),
  listLibraryFolders: async () => libraryFoldersResultSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.listFolders)),
  listLibraryItems: async (request: Parameters<InLoteApi['listLibraryItems']>[0]) => libraryItemsResultSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.listItems, libraryListItemsSchema.parse(request))),
  createLibraryFolder: async (request: Parameters<InLoteApi['createLibraryFolder']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.createFolder, libraryFolderInputSchema.parse(request))),
  renameLibraryFolder: async (request: Parameters<InLoteApi['renameLibraryFolder']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.renameFolder, libraryFolderRenameSchema.parse(request))),
  moveLibraryFolder: async (request: Parameters<InLoteApi['moveLibraryFolder']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.moveFolder, libraryFolderMoveSchema.parse(request))),
  deleteLibraryFolder: async (request: Parameters<InLoteApi['deleteLibraryFolder']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.deleteFolder, libraryIdRequestSchema.parse(request))),
  importLibraryImage: async (request: Parameters<InLoteApi['importLibraryImage']>[0]) => libraryImportResultSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.importImage, libraryItemInputSchema.parse(request))),
  renameLibraryItem: async (request: Parameters<InLoteApi['renameLibraryItem']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.renameItem, libraryItemRenameSchema.parse(request))),
  moveLibraryItem: async (request: Parameters<InLoteApi['moveLibraryItem']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.moveItem, libraryItemMoveSchema.parse(request))),
  removeLibraryItem: async (request: Parameters<InLoteApi['removeLibraryItem']>[0]) => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.removeItem, libraryIdRequestSchema.parse(request))),
  getLibraryThumbnail: async (request: Parameters<InLoteApi['getLibraryThumbnail']>[0]) => libraryThumbnailSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.getThumbnail, libraryIdRequestSchema.parse(request))),
  getLibraryImage: async (request: Parameters<InLoteApi['getLibraryImage']>[0]) => libraryImageSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.getImage, libraryIdRequestSchema.parse(request))),
  getLibraryItemUsage: async (request: Parameters<InLoteApi['getLibraryItemUsage']>[0]) => libraryUsageSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.getUsage, libraryIdRequestSchema.parse(request))),
  confirmLibraryRecovery: async () => libraryOkSchema.parse(await ipcRenderer.invoke(LIBRARY_CHANNELS.confirmRecovery)),
  getAppInfo: async () => appInfoSchema.parse(await ipcRenderer.invoke(APP_INFO_CHANNEL)),
  savePng: async (request: SavePngRequest) => savePngResultSchema.parse(await ipcRenderer.invoke(SAVE_PNG_CHANNEL, savePngRequestSchema.parse(request))),
});
contextBridge.exposeInMainWorld('inlote', api);
