import { _electron as electron, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { verifyRendering } from './rendering-smoke.mjs';
import { verifyEditor } from './editor-smoke.mjs';
import { verifyLinkedContents } from './linked-content-smoke.mjs';
import { verifyPersistence } from './persistence-smoke.mjs';
import { verifyLibrary } from './library-smoke.mjs';
import { verifyLibraryUi } from './library-ui-smoke.mjs';
import { navigateToEditor, unique } from './smoke-helpers.mjs';

const scenarios = {
  rendering: verifyRendering,
  editor: verifyEditor,
  linked: verifyLinkedContents,
  persistence: verifyPersistence,
  library: verifyLibrary,
  'library-ui': verifyLibraryUi,
};

/** @typedef {{x:number,y:number,width:number,height:number,right:number,bottom:number}} SmokeRect */

async function measureApplicationLayout(page) {
  return page.evaluate(() => {
    const required = (selector) => {
      const element = document.querySelector(selector);
      if (!(element instanceof HTMLElement)) throw new Error(`Elemento de layout ausente: ${selector}`);
      return element;
    };
    const rect = (element) => {
      const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    const shell = required('[data-testid="app-shell"]');
    const sidebar = required('[data-testid="application-sidebar"]');
    const main = required('main');
    const editor = document.querySelector('[data-testid="editor-root"]');
    const frameInfo = editor ? [...editor.querySelectorAll('[data-testid="artboard"]')].map((board) => {
      const frame = board.querySelector('[data-testid="composition-frame"]');
      const canvas = frame?.querySelector('canvas');
      return { format: board.getAttribute('data-format'), state: frame?.getAttribute('data-render-state') ?? null,
        width: canvas?.width ?? 0, height: canvas?.height ?? 0 };
    }) : [];
    const getEditorPart = (id) => editor?.querySelector(`[data-testid="${id}"]`) ?? null;
    const viewport = getEditorPart('editor-viewport');
    return {
      window: { width: window.innerWidth, height: window.innerHeight },
      shell: rect(shell), sidebar: rect(sidebar), main: rect(main),
      editor: editor instanceof HTMLElement ? rect(editor) : null,
      topbar: getEditorPart('editor-topbar') instanceof HTMLElement ? rect(getEditorPart('editor-topbar')) : null,
      layout: getEditorPart('editor-layout') instanceof HTMLElement ? rect(getEditorPart('editor-layout')) : null,
      panels: ['editor-tools', 'editor-workspace', 'editor-dock'].map((id) => {
        const element = getEditorPart(id);
        return element instanceof HTMLElement ? { id, ...rect(element) } : null;
      }),
      viewport: viewport instanceof HTMLElement ? rect(viewport) : null,
      camera: viewport instanceof HTMLElement ? { zoom: viewport.dataset.cameraZoom, panX: viewport.dataset.cameraPanX, panY: viewport.dataset.cameraPanY } : null,
      frames: frameInfo,
    };
  });
}

/** @param {Awaited<ReturnType<typeof measureApplicationLayout>>} layout @param {boolean} navigationOpen */
function navigationGeometryValid(layout, navigationOpen) {
  const withinWindow = layout.shell.x >= -1 && layout.shell.width >= layout.window.width - 1 &&
    layout.main.x >= -1 && layout.main.width > layout.window.width * 0.5 && layout.main.right <= layout.window.width + 1;
  const columnsMatch = navigationOpen
    ? layout.sidebar.width > 0 && layout.main.x >= layout.sidebar.right - 1
    : layout.sidebar.width === 0 && Math.abs(layout.main.x) <= 1 && layout.main.width >= layout.window.width - 1;
  return withinWindow && columnsMatch;
}

/** @param {Awaited<ReturnType<typeof measureApplicationLayout>>} layout */
function editorGeometryValid(layout) {
  if (!layout.editor || !layout.topbar || !layout.layout || !layout.viewport || !layout.camera) return false;
  const inside = (outer, inner) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 &&
    inner.right <= outer.right + 1 && inner.bottom <= outer.bottom + 1;
  const overlap = (left, right) => Math.min(left.right, right.right) - Math.max(left.x, right.x) > 1 &&
    Math.min(left.bottom, right.bottom) - Math.max(left.y, right.y) > 1;
  const panels = layout.panels;
  if (panels.some((panel) => !panel || !inside(layout.layout, panel))) return false;
  const presentPanels = panels.filter(Boolean);
  if (presentPanels.some((panel, index) => presentPanels.slice(index + 1).some((other) => overlap(panel, other)))) return false;
  return inside(layout.editor, layout.topbar) && inside(layout.editor, layout.layout) &&
    layout.viewport.width > 100 && layout.viewport.height > 100 &&
    inside(layout.layout, layout.viewport) && inside(panels[1], layout.viewport) &&
    Math.abs(layout.viewport.bottom - panels[1].bottom) <= 1 &&
    layout.frames.length === 2 && layout.frames.every((frame) => frame.state === 'ready' && frame.width === 1080 &&
      frame.height === (frame.format === 'feed' ? 1440 : 1920));
}

const requested = process.argv.slice(2).filter((arg) => arg.startsWith('--scenario='));
if (requested.length > 1) throw new Error('Informe no máximo um --scenario.');
const scenario = requested[0]?.slice('--scenario='.length) ?? 'all';
if (scenario !== 'all' && !Object.hasOwn(scenarios, scenario)) {
  throw new Error(`Cenário inválido "${scenario}". Opções: all, ${Object.keys(scenarios).join(', ')}.`);
}

const artifactsPath = resolve('test-results');
await mkdir(artifactsPath, { recursive: true });
const artifacts = await realpath(artifactsPath);
const profile = await mkdtemp(join(artifacts, `inlote-smoke-${scenario}-`));
let application;
let page;
const errors = [];
await writeFile(join(profile, 'run.json'), JSON.stringify({ scenario, requestedUserData: profile, startedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' });
console.log(`Perfil isolado preparado para cenário ${scenario}: ${profile}`);
process.on('uncaughtExceptionMonitor', (error) => {
  try {
    writeFileSync(join(profile, 'failure.json'), JSON.stringify({ scenario, message: error.message, stack: error.stack, pageErrors: errors }, null, 2) + '\n', { flag: 'wx' });
  } catch { /* Um erro já registrado pelo catch normal não deve substituir a falha original. */ }
});
try {
  // O runner também é seguro quando chamado diretamente: compila uma vez antes do Electron.
  const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit' });
  if (build.error) throw build.error;
  if (build.status !== 0) throw new Error(`Build do smoke falhou com status ${build.status}.`);
  application = await electron.launch({ env: { ...process.env, INLOTE_SMOKE_USER_DATA: profile }, chromiumSandbox: true, args: ['.', `--user-data-dir=${profile}`], timeout: 30000 });
  const observedPages = new WeakSet();
  const observePage = (window) => {
    if (observedPages.has(window)) return;
    observedPages.add(window);
    window.on('pageerror', (error) => errors.push(error.message));
  };
  application.on('window', observePage);
  for (const window of application.windows()) observePage(window);
  page = await application.firstWindow();
  observePage(page);
  const userData = await application.evaluate(({ app }) => app.getPath('userData'));
  assert.equal(await realpath(userData), profile, `Smoke deve usar exatamente o perfil isolado. Solicitado: ${profile}; efetivo: ${userData}`);
  await writeFile(join(profile, 'userData-evidence.json'), JSON.stringify({ requested: profile, effective: userData, canonicalEffective: await realpath(userData), matches: true }, null, 2) + '\n', { flag: 'wx' });
  console.log(`Smoke userData isolado confirmado: ${userData}`);
  await page.getByRole('heading', { name: 'Bem-vindo ao InLote', exact: true }).waitFor();
  await page.getByText('Versão 0.1.0', { exact: true }).waitFor();
  assert.equal(await page.title(), 'InLote');
  const api = await page.evaluate(async () => ({
    keys: Object.keys(window.inlote), info: await window.inlote.getAppInfo(),
    require: typeof window.require, process: typeof window.process,
  }));
  assert.deepEqual(api.keys, ['listTemplates', 'openTemplate', 'saveTemplate', 'putAsset', 'getAsset', 'setEditorState', 'listLibraryFolders', 'listLibraryItems', 'createLibraryFolder', 'renameLibraryFolder', 'moveLibraryFolder', 'deleteLibraryFolder', 'importLibraryImage', 'renameLibraryItem', 'moveLibraryItem', 'removeLibraryItem', 'getLibraryThumbnail', 'getLibraryImage', 'getLibraryItemUsage', 'confirmLibraryRecovery', 'getAppInfo', 'savePng']);
  assert.equal(api.info.name, 'InLote');
  assert.equal(api.require, 'undefined');
  assert.equal(api.process, 'undefined');
  const preferences = await application.evaluate(({ BrowserWindow }) => /** @type {any} */ (BrowserWindow.getAllWindows()[0].webContents).getLastWebPreferences());
  assert.equal(preferences.sandbox, true);
  assert.equal(preferences.contextIsolation, true);
  assert.equal(preferences.nodeIntegration, false);
  assert.equal(await application.evaluate(({ app }) => app.commandLine.hasSwitch('no-sandbox')), false);
  assert.equal(await page.evaluate(async () => {
    try { await fetch('https://example.com'); return false; } catch { return true; }
  }), true);
  const sidebar = await unique(page.getByTestId('primary-navigation'), 'Navegação principal');
  await expect(sidebar).toHaveCount(1);
  const navigationToggle = await unique(page.getByTestId('navigation-toggle'), 'Controle da navegação');
  await expect(navigationToggle).toHaveAccessibleName('Recolher navegação');
  await navigationToggle.click();
  await expect.poll(() => sidebar.evaluate((navigation) => /** @type {HTMLElement} */ (navigation).inert)).toBe(true);
  await expect(navigationToggle).toHaveAttribute('aria-expanded', 'false');
  const expandNavigation = navigationToggle;
  await expect(expandNavigation).toHaveAccessibleName('Expandir navegação');
  await expandNavigation.focus(); await expandNavigation.press('Enter');
  await expect.poll(() => sidebar.evaluate((navigation) => /** @type {HTMLElement} */ (navigation).inert)).toBe(false);
  await expect(expandNavigation).toHaveAttribute('aria-expanded', 'true');
  await page.getByTestId('nav-about').click();
  await page.getByRole('heading', { name: 'InLote', exact: true }).waitFor();
  await page.getByText('Etapa 1 — Fundação técnica. Sem serviços externos.', { exact: true }).waitFor();
  await expect(await unique(page.getByTestId('nav-about'), 'Navegação ativa Sobre')).toHaveAttribute('aria-current', 'page');
  await page.getByTestId('nav-home').click();
  await page.getByRole('heading', { name: 'Bem-vindo ao InLote', exact: true }).waitFor();
  await expect(await unique(page.getByTestId('nav-home'), 'Navegação ativa Início')).toHaveAttribute('aria-current', 'page');
  const verifyNavigationGeometry = async (open, context) => {
    await expect.poll(async () => navigationGeometryValid(await measureApplicationLayout(page), open),
      { message: `Geometria da aplicação com navegação ${open ? 'aberta' : 'recolhida'} (${context}).` }).toBe(true);
    return measureApplicationLayout(page);
  };
  await verifyNavigationGeometry(true, 'Home inicial');
  for (const cycle of [1, 2]) {
    await navigationToggle.click();
    await expect(navigationToggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => sidebar.evaluate((navigation) => /** @type {HTMLElement} */ (navigation).inert)).toBe(true);
    await verifyNavigationGeometry(false, `Home ciclo ${cycle}, recolhida`);
    await navigationToggle.click();
    await expect(navigationToggle).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(() => sidebar.evaluate((navigation) => /** @type {HTMLElement} */ (navigation).inert)).toBe(false);
    await verifyNavigationGeometry(true, `Home ciclo ${cycle}, expandida`);
  }
  await page.screenshot({ path: join(profile, 'startup.png') });
  const editor = await navigateToEditor(page);
  const editorFrames = editor.getByTestId('composition-frame');
  await expect(editorFrames).toHaveCount(2);
  await expect(editor.locator('[data-format="feed"] [data-testid="composition-frame"]')).toHaveAttribute('data-render-state', 'ready');
  await expect(editor.locator('[data-format="story"] [data-testid="composition-frame"]')).toHaveAttribute('data-render-state', 'ready');
  const editorOpenLayout = await verifyNavigationGeometry(true, 'Editor antes da alternância');
  assert.ok(editorGeometryValid(editorOpenLayout), `Painéis do editor devem caber sem sobreposição: ${JSON.stringify(editorOpenLayout)}`);
  for (const cycle of [1, 2]) {
    await navigationToggle.click();
    await expect(navigationToggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(async () => {
      const geometry = await measureApplicationLayout(page);
      return navigationGeometryValid(geometry, false) && editorGeometryValid(geometry);
    }, { message: `Editor deve manter painéis e canvas válidos recolhido (ciclo ${cycle}).` }).toBe(true);
    const collapsedLayout = await measureApplicationLayout(page);
    assert.deepEqual(collapsedLayout.camera, editorOpenLayout.camera, 'Alternar navegação não deve alterar pan ou zoom do editor.');
    await navigationToggle.click();
    await expect(navigationToggle).toHaveAttribute('aria-expanded', 'true');
    await expect.poll(async () => {
      const geometry = await measureApplicationLayout(page);
      return navigationGeometryValid(geometry, true) && editorGeometryValid(geometry);
    }, { message: `Editor deve restaurar painéis e canvas válidos expandido (ciclo ${cycle}).` }).toBe(true);
    const expandedLayout = await measureApplicationLayout(page);
    assert.deepEqual(expandedLayout.camera, editorOpenLayout.camera, 'Repetir a alternância não deve acumular alteração na câmera.');
    await expect(editor.getByTestId('element-add-text')).toBeEnabled();
  }
  const selectedScenarios = scenario === 'all' ? Object.entries(scenarios) : [[scenario, scenarios[scenario]]];
  for (const [name, verify] of selectedScenarios) {
    console.log(`Executando cenário smoke: ${name}`);
    if (name === 'linked' || name === 'persistence') {
      await navigateToEditor(page);
    }
    await verify(application, page, profile);
  }
  assert.deepEqual(errors, []);
  console.log(`Smoke OK: inicialização/segurança + ${scenario === 'all' ? 'todos os cenários' : scenario}.`);
} catch (error) {
  if (page) await page.screenshot({ path: join(profile, 'failure.png') }).catch(() => undefined);
  await writeFile(join(profile, 'failure.json'), JSON.stringify({ scenario, message: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : null, pageErrors: errors }, null, 2) + '\n', { flag: 'wx' }).catch(() => undefined);
  throw error;
} finally {
  if (application) {
    await application.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }); }).catch(() => undefined);
    await application.close();
  }
  console.log(`Perfil isolado e evidências preservados em ${profile}`);
}
