import { expect, it, vi } from 'vitest';
import { APP_INFO_CHANNEL, SAVE_PNG_CHANNEL } from '../electron/ipc/contracts';
import { pngHeader } from './png-fixture';

const mocks = vi.hoisted(() => ({ expose: vi.fn(), invoke: vi.fn() }));
vi.mock('electron', () => ({
  contextBridge: { exposeInMainWorld: mocks.expose }, ipcRenderer: { invoke: mocks.invoke },
}));

it('preload expõe somente operações explícitas e valida o retorno do main', async () => {
  await import('../electron/preload/index');
  const [name, api] = mocks.expose.mock.calls[0];
  expect(name).toBe('inlote');
  expect(Object.keys(api)).toEqual(['listTemplates', 'openTemplate', 'saveTemplate', 'putAsset', 'getAsset', 'setEditorState', 'listLibraryFolders', 'listLibraryItems', 'createLibraryFolder', 'renameLibraryFolder', 'moveLibraryFolder', 'deleteLibraryFolder', 'importLibraryImage', 'renameLibraryItem', 'moveLibraryItem', 'removeLibraryItem', 'getLibraryThumbnail', 'getLibraryImage', 'getLibraryItemUsage', 'confirmLibraryRecovery', 'getAppInfo', 'savePng']);
  expect(Object.isFrozen(api)).toBe(true);
  mocks.invoke.mockResolvedValue({ name: 'InLote', version: '0.1.0', platform: 'linux' });
  await expect(api.getAppInfo()).resolves.toEqual({ name: 'InLote', version: '0.1.0', platform: 'linux' });
  expect(mocks.invoke).toHaveBeenCalledWith(APP_INFO_CHANNEL);
  mocks.invoke.mockResolvedValue({ name: 'invalid' });
  await expect(api.getAppInfo()).rejects.toThrow();
  const request = { format: 'feed', png: pngHeader(1080, 1440) };
  mocks.invoke.mockResolvedValue({ status: 'saved' });
  await expect(api.savePng(request)).resolves.toEqual({ status: 'saved' });
  expect(mocks.invoke).toHaveBeenLastCalledWith(SAVE_PNG_CHANNEL, request);
  const calls = mocks.invoke.mock.calls.length;
  await expect(api.savePng({ ...request, path: '/tmp/other.png' })).rejects.toThrow();
  expect(mocks.invoke).toHaveBeenCalledTimes(calls);
  mocks.invoke.mockResolvedValue({ status: 'saved', path: '/private/path' });
  await expect(api.savePng(request)).rejects.toThrow();
  for (const method of ['openTemplate', 'getAsset']) {
    const calls = mocks.invoke.mock.calls.length;
    await expect(api[method]({ id: '../unsafe' })).rejects.toThrow();
    await expect(api[method]({ id: 'valid', path: '/private' })).rejects.toThrow();
    expect(mocks.invoke).toHaveBeenCalledTimes(calls);
  }
  mocks.invoke.mockResolvedValue([{ id: 'valid', name: 'Nome', createdAt: null, updatedAt: null, status: 'unavailable', path: '/private' }]);
  await expect(api.listTemplates()).rejects.toThrow();
  mocks.invoke.mockResolvedValue({ status: 'ok', unsafe: true });
  await expect(api.setEditorState({ dirty: false, busy: false })).rejects.toThrow();
  mocks.invoke.mockResolvedValue({ revision: 1 });
  await expect(api.createLibraryFolder({ name: 'Marcas', parentId: null })).resolves.toEqual({ revision: 1 });
  const libraryCalls = mocks.invoke.mock.calls.length;
  await expect(api.createLibraryFolder({ name: '../escape', parentId: null })).rejects.toThrow();
  expect(mocks.invoke).toHaveBeenCalledTimes(libraryCalls);
  mocks.invoke.mockResolvedValue({ id: 'entry', png: new Uint8Array(4), path: '/private' });
  await expect(api.getLibraryThumbnail({ id: 'entry' })).rejects.toThrow();
  mocks.invoke.mockResolvedValue({ revision: 1, extra: '/private' });
  await expect(api.confirmLibraryRecovery()).rejects.toThrow();

});
