import { realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, resolve } from 'node:path';

interface ElectronAppPaths {
  isPackaged: boolean;
  getAppPath(): string;
  getPath(name: 'userData'): string;
  setPath(name: 'userData', path: string): void;
}

/** Isola somente o main iniciado pelo smoke; nunca aceita caminho arbitrário. */
export function configureSmokeUserData(app: ElectronAppPaths, requested: string | undefined): string | null {
  if (requested === undefined) return null;
  if (app.isPackaged) throw new Error('Perfil de smoke não pode ser configurado em um aplicativo empacotado.');
  if (!isAbsolute(requested)) throw new Error('O perfil de smoke precisa ser absoluto.');

  const testResults = realpathSync(resolve(app.getAppPath(), 'test-results'));
  const profile = realpathSync(requested);
  if (!statSync(profile).isDirectory() || dirname(profile) !== testResults || !basename(profile).startsWith('inlote-smoke-')) {
    throw new Error('O perfil de smoke precisa ser um diretório inlote-smoke-* diretamente dentro de test-results.');
  }

  // Deve ocorrer no carregamento do main, antes de requestSingleInstanceLock,
  // TemplateStorage.initialize ou qualquer handler persistente.
  app.setPath('userData', profile);
  const effective = realpathSync(app.getPath('userData'));
  if (effective !== profile) throw new Error('Electron não aplicou o userData isolado solicitado.');
  return effective;
}
