import { app, BrowserWindow, ipcMain, protocol, session, dialog, nativeImage, type IpcMainInvokeEvent } from 'electron';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { APP_INFO_CHANNEL, appInfoSchema, validateAppInfoRequest, SAVE_PNG_CHANNEL, savePngResultSchema, validateSavePngRequest } from '../ipc/contracts';
import { savePng } from './save-png';
import { TemplateStorage, StorageError } from './template-storage';
import { STORAGE_CHANNELS, storageRequest, openTemplateSchema, saveTemplateSchema, putAssetSchema, editorStateSchema, templateResultSchema, templateSummarySchema, assetResultSchema, assetStoredSchema } from '../ipc/storage-contracts';
import { z } from 'zod';
import { pngDimensions } from '../../src/shared/png';
import { APP_ENTRY, DEV_ORIGIN, contentSecurityPolicy, isAllowedRequest, secureWebPreferences } from './security';
import { configureSmokeUserData } from './smoke-profile';
import { LibraryStorage } from './library-storage';
import { LIBRARY_CHANNELS, libraryFoldersResultSchema, libraryListItemsSchema, libraryItemsResultSchema, libraryFolderInputSchema, libraryFolderRenameSchema, libraryFolderMoveSchema, libraryIdRequestSchema, libraryOkSchema, libraryItemInputSchema, libraryImportResultSchema, libraryItemRenameSchema, libraryItemMoveSchema, libraryThumbnailSchema, libraryImageSchema, libraryUsageSchema } from '../ipc/library-contracts';
import { imageDimensions, type ImageMediaType } from '../../src/shared/image';

app.setName('InLote');
configureSmokeUserData(app, process.env.INLOTE_SMOKE_USER_DATA);
app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  { scheme: 'inlote', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
const development = !app.isPackaged && process.argv.includes('--dev');
const entry = development ? `${DEV_ORIGIN}/` : APP_ENTRY;
let window: BrowserWindow | null = null;
let saving = false;
let storageOperations = 0;
let editorState = { dirty: false, busy: false };
let permitClose = false, closingDialog = false;
let queue: Promise<unknown> = Promise.resolve();
function storageTask<T>(action: () => Promise<T>): Promise<T> {
  storageOperations++;
  const result = queue.then(action).catch((error: unknown) => {
    throw new Error(error instanceof StorageError ? error.message : 'Não foi possível acessar o armazenamento local. Nenhum caminho externo é aceito.');
  }).finally(() => { storageOperations--; });
  queue = result.catch(() => undefined);
  return result;
}

function trustedSender(event: IpcMainInvokeEvent): boolean {
  return !!window && event.sender === window.webContents &&
    event.senderFrame === window.webContents.mainFrame && event.senderFrame?.url === entry;
}

async function createWindow() {
  window = new BrowserWindow({
    title: 'InLote', width: 1120, height: 760, minWidth: 760, minHeight: 560,
    show: false, backgroundColor: '#f5f4f0', autoHideMenuBar: true,
    webPreferences: secureWebPreferences(resolve(app.getAppPath(), 'dist-electron/preload.cjs')),
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => { event.preventDefault(); });
  window.webContents.on('will-attach-webview', (event) => { event.preventDefault(); });
  window.once('ready-to-show', () => window?.show());
  permitClose = false;
  window.on('close', (event) => {
    if (permitClose) return;
    if (saving || storageOperations || editorState.busy) {
      event.preventDefault();
      if (!closingDialog && window) { closingDialog = true; void dialog.showMessageBox(window, { type: 'info', message: 'Aguarde a operação em andamento antes de fechar.', buttons: ['Continuar'], noLink: true }).finally(() => { closingDialog = false; }); }
      return;
    }
    if (!editorState.dirty) return;
    event.preventDefault();
    if (closingDialog || !window) return;
    closingDialog = true;
    void dialog.showMessageBox(window, { type: 'warning', message: 'Há alterações não salvas.', detail: 'Continue editando para salvar pelo editor, ou descarte as alterações e feche.', buttons: ['Continuar editando', 'Descartar e fechar'], defaultId: 0, cancelId: 0, noLink: true })
      .then(({ response }) => { if (response === 1 && !saving && !storageOperations && !editorState.busy) { permitClose = true; window?.close(); } })
      .finally(() => { closingDialog = false; });
  });
  window.on('closed', () => { window = null; });
  await window.loadURL(entry);
}

app.whenReady().then(async () => {
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  const appSession = session.defaultSession;
  appSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  appSession.setPermissionCheckHandler(() => false);
  appSession.on('will-download', (event) => event.preventDefault());
  appSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isAllowedRequest(details.url, development) });
  });
  appSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: {
      ...details.responseHeaders,
      'Content-Security-Policy': [contentSecurityPolicy(development)],
      'X-Content-Type-Options': ['nosniff'],
    } });
  });

  const root = resolve(app.getAppPath(), 'dist');
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.woff2': 'font/woff2',
  };
  protocol.handle('inlote', async (request) => {
    if (!isAllowedRequest(request.url, false) || request.method !== 'GET') return new Response(null, { status: 403 });
    try {
      const pathname = decodeURIComponent(new URL(request.url).pathname);
      const file = resolve(root, `.${pathname}`);
      if (!file.startsWith(root + sep) || !mime[extname(file)]) return new Response(null, { status: 403 });
      const data = await readFile(file);
      return new Response(new Uint8Array(data), { headers: {
        'Content-Type': mime[extname(file)],
        'Content-Security-Policy': contentSecurityPolicy(false),
        'X-Content-Type-Options': 'nosniff',
      } });
    } catch { return new Response(null, { status: 404 }); }
  });

  ipcMain.handle(APP_INFO_CHANNEL, (event, ...args: unknown[]) => {
    validateAppInfoRequest(trustedSender(event), args);
    return appInfoSchema.parse({ name: app.getName(), version: app.getVersion(), platform: process.platform });
  });
  ipcMain.handle(SAVE_PNG_CHANNEL, async (event, ...args: unknown[]) => {
    const request = validateSavePngRequest(trustedSender(event), args);
    if (!window || saving) throw new Error('Exportação indisponível neste momento.');
    saving = true;
    try { return savePngResultSchema.parse(await savePng(window, request)); }
    finally { saving = false; }
  });
  const storage = new TemplateStorage(app.getPath('userData'), {
    validatePng(bytes) {
      const image = nativeImage.createFromBuffer(Buffer.from(bytes)), expected = pngDimensions(bytes);
      const actual = image.getSize();
      if (image.isEmpty() || actual.width !== expected.width || actual.height !== expected.height) throw new StorageError('PNG não reconhecido pelo decodificador.');
    },
    validateImage(bytes, mediaType: ImageMediaType) {
      const expected = imageDimensions(bytes, mediaType), image = nativeImage.createFromBuffer(Buffer.from(bytes)), actual = image.getSize();
      if (image.isEmpty() || actual.width !== expected.width || actual.height !== expected.height) throw new StorageError('Imagem não reconhecida pelo decodificador.');
      return actual;
    },
    demoPng: async () => new Uint8Array(await readFile(resolve(app.getAppPath(), 'dist-electron/resources/demo-landscape.png'))),
  });
  await storage.initialize();
  const library = new LibraryStorage(storage.root, storage, {
    makeThumbnail(bytes, _mediaType) {
      const image = nativeImage.createFromBuffer(Buffer.from(bytes));
      if (image.isEmpty()) throw new StorageError('Imagem não reconhecida pelo decodificador.');
      const { width, height } = image.getSize(), scale = Math.min(256 / width, 256 / height, 1);
      return new Uint8Array(image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'best' }).toPNG());
    },
  });
  await library.initialize();
  ipcMain.handle(STORAGE_CHANNELS.listTemplates, (event, ...args: unknown[]) => {
    validateAppInfoRequest(trustedSender(event), args);
    return storageTask(async () => z.array(templateSummarySchema).parse(await storage.listTemplates()));
  });
  ipcMain.handle(STORAGE_CHANNELS.openTemplate, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, openTemplateSchema);
    return storageTask(async () => templateResultSchema.parse(await storage.openTemplate(request.id)));
  });
  ipcMain.handle(STORAGE_CHANNELS.saveTemplate, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, saveTemplateSchema);
    return storageTask(async () => templateResultSchema.parse(await storage.saveTemplate(request.document, request.expectedVersion, request.asCopy)));
  });
  ipcMain.handle(STORAGE_CHANNELS.putAsset, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, putAssetSchema);
    return storageTask(async () => assetStoredSchema.parse(await storage.putAsset(request.id, request.png)));
  });
  ipcMain.handle(STORAGE_CHANNELS.getAsset, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, openTemplateSchema);
    return storageTask(async () => assetResultSchema.parse(await storage.getAsset(request.id)));
  });
  ipcMain.handle(STORAGE_CHANNELS.setEditorState, (event, ...args: unknown[]) => {
    editorState = storageRequest(trustedSender(event), args, editorStateSchema);
    return { status: 'ok' };
  });
  ipcMain.handle(LIBRARY_CHANNELS.listFolders, (event, ...args: unknown[]) => {
    validateAppInfoRequest(trustedSender(event), args);
    return storageTask(async () => libraryFoldersResultSchema.parse(await library.listLibraryFolders()));
  });
  ipcMain.handle(LIBRARY_CHANNELS.listItems, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryListItemsSchema);
    return storageTask(async () => libraryItemsResultSchema.parse(await library.listLibraryItems(request)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.createFolder, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryFolderInputSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.createFolder(request)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.renameFolder, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryFolderRenameSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.renameFolder(request.id, request.name)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.moveFolder, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryFolderMoveSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.moveFolder(request.id, request.parentId)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.deleteFolder, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryIdRequestSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.deleteFolder(request.id)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.importImage, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryItemInputSchema);
    return storageTask(async () => libraryImportResultSchema.parse(await library.importImage(request)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.renameItem, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryItemRenameSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.renameItem(request.id, request.name)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.moveItem, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryItemMoveSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.moveItem(request.id, request.folderId)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.removeItem, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryIdRequestSchema);
    return storageTask(async () => libraryOkSchema.parse(await library.removeItem(request.id)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.getThumbnail, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryIdRequestSchema);
    return storageTask(async () => libraryThumbnailSchema.parse(await library.getThumbnail(request.id)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.getImage, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryIdRequestSchema);
    return storageTask(async () => libraryImageSchema.parse(await library.getImage(request.id)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.getUsage, (event, ...args: unknown[]) => {
    const request = storageRequest(trustedSender(event), args, libraryIdRequestSchema);
    return storageTask(async () => libraryUsageSchema.parse(await library.getItemUsage(request.id)));
  });
  ipcMain.handle(LIBRARY_CHANNELS.confirmRecovery, (event, ...args: unknown[]) => {
    validateAppInfoRequest(trustedSender(event), args);
    return storageTask(async () => libraryOkSchema.parse(await library.confirmRecovery()));
  });
  await createWindow();
  app.on('second-instance', () => { window?.show(); window?.focus(); });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) void createWindow(); });
}).catch((error: unknown) => {
  console.error('Falha ao iniciar o InLote:', error);
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
