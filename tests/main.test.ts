import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { APP_ENTRY } from '../electron/main/security';
import { APP_INFO_CHANNEL, SAVE_PNG_CHANNEL } from '../electron/ipc/contracts';
import { LIBRARY_CHANNELS } from '../electron/ipc/library-contracts';
import { pngHeader } from './png-fixture';
import { readFile } from 'node:fs/promises';

const state = vi.hoisted(() => ({
  handlers: new Map<string, (...args: any[]) => any>(),
  events: new Map<string, (...args: any[]) => any>(),
  lastStorage: null as any,
  lastLibrary: null as any,
  validateImported: undefined as undefined | ((bytes: Uint8Array) => void),
  readFile: vi.fn(), sandbox: vi.fn(), exit: vi.fn(), options: {} as any,
  contents: { mainFrame: { url: '' }, on: vi.fn(), setWindowOpenHandler: vi.fn() },
  load: vi.fn(), permissionRequest: vi.fn(), permissionCheck: vi.fn(),
  beforeRequest: vi.fn(), headers: vi.fn(), protocol: vi.fn(),
  writeFile: vi.fn(), dialog: vi.fn(), messageBox: vi.fn(), windowEvents: new Map<string, (...args: any[]) => any>(), close: vi.fn(), nativeImage: vi.fn(),
  order: [] as string[], userData: '/mock-user-data',
}));
vi.mock('../electron/main/template-storage', () => ({ StorageError: class extends Error {}, TemplateStorage: class { root = '/mock-user-data/inlote-data'; constructor(_root: string, options: { validatePng: (bytes: Uint8Array) => void }) { state.validateImported = options.validatePng; state.lastStorage = this; } initialize = () => { state.order.push('storage.initialize'); return Promise.resolve(); }; listTemplates = vi.fn().mockResolvedValue([]); openTemplate = vi.fn(); saveTemplate = vi.fn(); putAsset = vi.fn(); getAsset = vi.fn(); } }));
vi.mock('../electron/main/library-storage', () => ({ LibraryStorage: class { constructor(_root: string, _assets: unknown, _options: unknown) { state.lastLibrary = this; } initialize = vi.fn().mockResolvedValue(undefined); listLibraryFolders = vi.fn().mockResolvedValue({ folders: [], revision: 1, recovered: false }); listLibraryItems = vi.fn().mockResolvedValue({ items: [], total: 0, revision: 1, recovered: false }); createFolder = vi.fn().mockResolvedValue({ revision: 2 }); renameFolder = vi.fn().mockResolvedValue({ revision: 2 }); moveFolder = vi.fn().mockResolvedValue({ revision: 2 }); deleteFolder = vi.fn().mockResolvedValue({ revision: 2 }); importImage = vi.fn().mockResolvedValue({ status: 'created', item: { id: 'entry', assetId: 'binary', name: 'Foto', folderId: null, mediaType: 'image/png', width: 1, height: 1, bytes: 50, sha256: 'a'.repeat(64), createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() }, revision: 2 }); renameItem = vi.fn().mockResolvedValue({ revision: 2 }); moveItem = vi.fn().mockResolvedValue({ revision: 2 }); removeItem = vi.fn().mockResolvedValue({ revision: 2 }); getThumbnail = vi.fn().mockResolvedValue({ id: 'entry', png: new Uint8Array() }); getImage = vi.fn().mockResolvedValue({ id: 'entry', mediaType: 'image/png', bytes: new Uint8Array() }); getItemUsage = vi.fn().mockResolvedValue({ itemId: 'entry', templateCount: 0 }); confirmRecovery = vi.fn().mockResolvedValue({ revision: 1 }); } }));
vi.mock('node:fs/promises', () => ({ readFile: state.readFile, writeFile: state.writeFile }));
vi.mock('electron', () => ({
  dialog: { showSaveDialog: state.dialog, showMessageBox: state.messageBox },
  nativeImage: { createFromBuffer: state.nativeImage },
  app: {
    setName: vi.fn(), enableSandbox: state.sandbox, isPackaged: false,
    whenReady: () => { state.order.push('whenReady'); return Promise.resolve(); }, getAppPath: () => process.cwd(),
    getPath: () => state.userData, setPath: (_name: string, path: string) => { state.order.push('setPath'); state.userData = path; },
    requestSingleInstanceLock: () => true, getName: () => 'InLote', getVersion: () => '0.1.0',
    on: vi.fn(), quit: vi.fn(), exit: state.exit,
  },
  BrowserWindow: class {
    webContents = state.contents;
    constructor(options: unknown) { state.options = options; }
    once = vi.fn(); on = (name: string, handler: (...args: any[]) => any) => state.windowEvents.set(name, handler); show = vi.fn(); close = state.close;
    async loadURL(url: string) { state.contents.mainFrame.url = url; state.load(url); }
    static getAllWindows() { return []; }
  },
  ipcMain: { handle: (name: string, fn: (...args: any[]) => any) => state.handlers.set(name, fn) },
  protocol: { registerSchemesAsPrivileged: vi.fn(), handle: state.protocol },
  session: { defaultSession: {
    setPermissionRequestHandler: state.permissionRequest,
    setPermissionCheckHandler: state.permissionCheck,
    on: (event: string, fn: (...args: any[]) => any) => state.events.set(event, fn),
    webRequest: { onBeforeRequest: state.beforeRequest, onHeadersReceived: state.headers },
  } },
}));

async function boot() {
  await import('../electron/main/index');
  await vi.waitFor(() => expect(state.load).toHaveBeenCalledWith(APP_ENTRY));
}

beforeEach(() => {
  // O main inicializa por efeito de importação. clearMocks não limpa esse cache.
  vi.resetModules();
  vi.resetAllMocks();
  state.handlers.clear();
  state.lastLibrary = null;
  state.windowEvents.clear();
  state.messageBox.mockResolvedValue({ response: 0 });
  state.events.clear();
  state.contents.mainFrame.url = '';
  state.options = {};
  state.order.length = 0; state.userData = '/mock-user-data';
});

describe('Inicialização do processo principal com Electron simulado', () => {
  it('aplica userData do smoke e o confirma antes do lock e da inicialização persistente', async () => {
    const results = resolve(process.cwd(), 'test-results'); mkdirSync(results, { recursive: true });
    const profile = mkdtempSync(join(results, 'inlote-smoke-main-test-'));
    try {
      vi.stubEnv('INLOTE_SMOKE_USER_DATA', profile);
      await boot();
      expect(state.userData).toBe(profile);
      expect(state.order.indexOf('setPath')).toBeGreaterThanOrEqual(0);
      expect(state.order.indexOf('setPath')).toBeLessThan(state.order.indexOf('whenReady'));
      expect(state.order.indexOf('whenReady')).toBeLessThan(state.order.indexOf('storage.initialize'));
    } finally {
      vi.unstubAllEnvs();
      rmSync(profile, { recursive: true, force: true });
    }
  });
  it('cria janela segura e permite IPC somente do frame principal esperado', async () => {
    await boot();
    expect(state.exit).not.toHaveBeenCalled();
    expect(state.sandbox).toHaveBeenCalledOnce();
    expect(state.options.webPreferences).toMatchObject({ contextIsolation: true, sandbox: true, nodeIntegration: false });
    const handler = state.handlers.get(APP_INFO_CHANNEL)!;
    const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
    expect(handler(event)).toEqual({ name: 'InLote', version: '0.1.0', platform: 'linux' });
    expect(() => handler({ ...event, sender: {} })).toThrow();
    expect(() => handler({ ...event, senderFrame: { url: APP_ENTRY } })).toThrow();
    expect(() => handler(event, {})).toThrow();
    state.contents.mainFrame.url = 'https://example.com';
    expect(() => handler(event)).toThrow();
    state.contents.mainFrame.url = APP_ENTRY;
    expect(state.contents.setWindowOpenHandler.mock.calls[0][0]()).toEqual({ action: 'deny' });
    const preventDefault = vi.fn();
    for (const [, callback] of state.contents.on.mock.calls) callback({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(2);
  });
  it('nega permissões e requisições externas', async () => {
    await boot();
    const callback = vi.fn();
    state.permissionRequest.mock.calls[0][0]({}, 'camera', callback);
    expect(callback).toHaveBeenCalledWith(false);
    expect(state.permissionCheck.mock.calls[0][0]()).toBe(false);
    state.beforeRequest.mock.calls[0][0]({ url: 'https://example.com' }, callback);
    expect(callback).toHaveBeenLastCalledWith({ cancel: true });
    state.beforeRequest.mock.calls[0][0]({ url: APP_ENTRY }, callback);
    expect(callback).toHaveBeenLastCalledWith({ cancel: false });
  });
  it('protocolo limita leitura ao build e devolve erros sem caminhos locais', async () => {
    await boot();
    const handler = state.protocol.mock.calls[0][1];
    state.readFile.mockResolvedValue(Buffer.from('<html lang="pt-BR"></html>'));
    const response = await handler({ url: APP_ENTRY, method: 'GET' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    expect(response.headers.get('content-security-policy')).toContain("connect-src 'none'");
    const font = await handler({ url: 'inlote://app/assets/local-font.woff2', method: 'GET' });
    expect(font.status).toBe(200);
    expect(font.headers.get('content-type')).toBe('font/woff2');
    for (const url of ['inlote://other/index.html', 'inlote://app/%2e%2e%2fpackage.json', 'inlote://app/package.json']) {
      expect((await handler({ url, method: 'GET' })).status).toBe(403);
    }
    expect((await handler({ url: APP_ENTRY, method: 'POST' })).status).toBe(403);
    state.readFile.mockRejectedValue(new Error('missing'));
    expect((await handler({ url: APP_ENTRY, method: 'GET' })).status).toBe(404);
  });
  it('exporta apenas PNG validado para destino escolhido e não sobrescreve arquivos', async () => {
    await boot();
    const handler = state.handlers.get(SAVE_PNG_CHANNEL)!;
    const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
    const request = { format: 'feed', png: pngHeader(1080, 1440) };
    state.nativeImage.mockReturnValue({ isEmpty: () => false, getSize: () => ({ width: 1080, height: 1440 }) });
    state.dialog.mockResolvedValue({ canceled: false, filePath: '/selected/export.png' });
    await expect(handler({ ...event, sender: {} }, request)).rejects.toThrow();
    await expect(handler({ ...event, senderFrame: { url: APP_ENTRY } }, request)).rejects.toThrow();
    await expect(handler(event, request, {})).rejects.toThrow();
    await expect(handler(event, { ...request, path: '/arbitrary.png' })).rejects.toThrow();
    await expect(handler(event, { ...request, png: pngHeader(1, 1) })).rejects.toThrow();
    expect(state.dialog).not.toHaveBeenCalled();
    expect(state.writeFile).not.toHaveBeenCalled();
    await expect(handler(event, request)).resolves.toEqual({ status: 'saved' });
    expect(state.writeFile).toHaveBeenCalledWith('/selected/export.png', request.png, { flag: 'wx' });
    state.writeFile.mockRejectedValue(Object.assign(new Error('private path'), { code: 'EEXIST' }));
    await expect(handler(event, request)).rejects.toThrow('Já existe um arquivo com esse nome.');
  });
  it('respeita cancelamento e rejeita imagem que o decoder não reconhece', async () => {
    await boot();
    const handler = state.handlers.get(SAVE_PNG_CHANNEL)!;
    const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
    const request = { format: 'story', png: pngHeader(1080, 1920) };
    state.nativeImage.mockReturnValue({ isEmpty: () => false, getSize: () => ({ width: 1080, height: 1920 }) });
    state.dialog.mockResolvedValue({ canceled: true });
    await expect(handler(event, request)).resolves.toEqual({ status: 'cancelled' });
    expect(state.writeFile).not.toHaveBeenCalled();
    state.nativeImage.mockReturnValue({ isEmpty: () => true, getSize: () => ({ width: 0, height: 0 }) });
    await expect(handler(event, request)).rejects.toThrow('O PNG não pôde ser validado.');
    expect(state.dialog).toHaveBeenCalledTimes(1);
  });
});

it('novos contratos de armazenamento recusam remetentes, frames, aridade e caminhos arbitrários', async () => {
  await boot();
  const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
  for (const name of ['inlote:templates-list', 'inlote:template-open', 'inlote:template-save', 'inlote:asset-put', 'inlote:asset-get', 'inlote:editor-state']) {
    const handler = state.handlers.get(name)!;
    expect(handler).toBeTypeOf('function');
    expect(() => handler({ ...event, sender: {} }, { id: 'valid' })).toThrow();
    expect(() => handler({ ...event, senderFrame: { url: APP_ENTRY } }, { id: 'valid' })).toThrow();
    expect(() => handler(event, { id: 'valid' }, {})).toThrow();
    expect(() => handler(event, { id: '../escape', path: '/private/file' })).toThrow();
  }
});

it('registra IPC explícito da biblioteca, valida as entradas e não aceita caminhos ou formatos falsos', async () => {
  await boot();
  const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
  const folders = state.handlers.get(LIBRARY_CHANNELS.listFolders)!;
  await expect(folders(event)).resolves.toEqual({ folders: [], revision: 1, recovered: false });
  expect(() => folders(event, {})).toThrow();
  const create = state.handlers.get(LIBRARY_CHANNELS.createFolder)!;
  await expect(create(event, { name: 'Marcas', parentId: null })).resolves.toEqual({ revision: 2 });
  expect(() => create({ ...event, sender: {} }, { name: 'Outra', parentId: null })).toThrow();
  expect(() => create(event, { name: '../escape', parentId: null })).toThrow();
  expect(() => state.handlers.get(LIBRARY_CHANNELS.getImage)!(event, { id: '../escape' })).toThrow();
  const jpeg = new Uint8Array(await readFile('tests/fixtures/library-test.jpg'));
  expect(() => state.handlers.get(LIBRARY_CHANNELS.importImage)!(event, { name: 'Falso.png', folderId: null, mediaType: 'image/png', bytes: jpeg })).toThrow();
  expect(state.lastLibrary.createFolder).toHaveBeenCalledWith({ name: 'Marcas', parentId: null });
});

it('fechamento pendente permite cancelar e exige descarte explícito antes de fechar', async () => {
  await boot(); const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
  state.handlers.get('inlote:editor-state')!(event, { dirty: true, busy: false });
  const preventDefault = vi.fn(); state.windowEvents.get('close')!({ preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(state.messageBox).toHaveBeenCalledOnce());
  expect(state.close).not.toHaveBeenCalled();
  await Promise.resolve(); await Promise.resolve();
  state.messageBox.mockResolvedValue({ response: 1 }); state.windowEvents.get('close')!({ preventDefault });
  await vi.waitFor(() => expect(state.close).toHaveBeenCalledOnce());
});

it('fechamento durante operação é bloqueado mesmo sem alterações pendentes', async () => {
  await boot(); const event = { sender: state.contents, senderFrame: state.contents.mainFrame };
  state.handlers.get('inlote:editor-state')!(event, { dirty: false, busy: true });
  const preventDefault = vi.fn(); state.windowEvents.get('close')!({ preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce(); expect(state.close).not.toHaveBeenCalled();
  expect(state.messageBox).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ message: 'Aguarde a operação em andamento antes de fechar.' }));
});

it('PNG gerenciado exige decoder nativo e dimensões iguais ao cabeçalho validado', async () => {
  await boot(); const bytes = pngHeader(10, 20);
  state.nativeImage.mockReturnValue({ isEmpty: () => true, getSize: () => ({ width: 10, height: 20 }) });
  expect(() => state.validateImported!(bytes)).toThrow('decodificador');
  state.nativeImage.mockReturnValue({ isEmpty: () => false, getSize: () => ({ width: 1, height: 1 }) });
  expect(() => state.validateImported!(bytes)).toThrow('decodificador');
  state.nativeImage.mockReturnValue({ isEmpty: () => false, getSize: () => ({ width: 10, height: 20 }) });
  expect(() => state.validateImported!(bytes)).not.toThrow();
});
it('erros inesperados do armazenamento não expõem caminhos locais ao renderer', async () => {
  await boot(); state.lastStorage.listTemplates.mockRejectedValue(new Error('EACCES ${PROJECT_ROOT}'));
  const handler = state.handlers.get('inlote:templates-list')!;
  await expect(handler({ sender: state.contents, senderFrame: state.contents.mainFrame })).rejects.toThrow('Não foi possível acessar o armazenamento local.');
  try { await handler({ sender: state.contents, senderFrame: state.contents.mainFrame }); }
  catch (error) { expect(String(error)).not.toContain('${PROJECT_ROOT}'); }
});
