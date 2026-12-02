import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureSmokeUserData } from '../electron/main/smoke-profile';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'inlote-smoke-profile-'));
  roots.push(root);
  const results = join(root, 'test-results'), profile = join(results, `inlote-smoke-${crypto.randomUUID()}`);
  mkdirSync(profile, { recursive: true });
  return { root, results, profile };
}
function mockApp(root: string, isPackaged = false) {
  let userData = '/default-user-data';
  return {
    app: { isPackaged, getAppPath: () => root, getPath: () => userData, setPath: (_name: 'userData', value: string) => { userData = value; } },
    effective: () => userData,
  };
}

describe('perfil isolado de smoke Electron', () => {
  it('não altera configuração normal sem opt-in', () => {
    const { root } = fixture(), { app, effective } = mockApp(root);
    expect(configureSmokeUserData(app, undefined)).toBeNull();
    expect(effective()).toBe('/default-user-data');
  });
  it('configura e confirma exatamente o diretório temporário permitido', () => {
    const { root, profile } = fixture(), { app, effective } = mockApp(root);
    expect(configureSmokeUserData(app, profile)).toBe(profile);
    expect(effective()).toBe(profile);
  });
  it('recusa caminhos fora de test-results antes de chamar setPath', () => {
    const { root } = fixture(), { app, effective } = mockApp(root), setPath = vi.spyOn(app, 'setPath');
    const outside = join(root, 'private'); mkdirSync(outside);
    expect(() => configureSmokeUserData(app, outside)).toThrow('inlote-smoke-*');
    expect(setPath).not.toHaveBeenCalled();
    expect(effective()).toBe('/default-user-data');
  });
  it('recusa pacote de produção e divergência no caminho efetivo', () => {
    const { root, profile } = fixture(), packaged = mockApp(root, true);
    expect(() => configureSmokeUserData(packaged.app, profile)).toThrow('empacotado');
    const wrong = mockApp(root); wrong.app.setPath = () => undefined;
    const fallback = join(root, 'fallback-user-data'); mkdirSync(fallback);
    wrong.app.getPath = () => fallback;
    expect(() => configureSmokeUserData(wrong.app, profile)).toThrow('não aplicou');
  });
  it('exige o diretório dedicado, não um caminho relativo ou uma pasta de nome genérico', () => {
    const { root, results } = fixture(), { app } = mockApp(root);
    const generic = join(results, 'profile'); mkdirSync(generic);
    expect(() => configureSmokeUserData(app, 'test-results/profile')).toThrow('absoluto');
    expect(() => configureSmokeUserData(app, generic)).toThrow('inlote-smoke-*');
    expect(basename(generic)).toBe('profile');
  });
});
