import assert from 'node:assert/strict';
import { access, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';

export const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** @param {Uint8Array} bytes */
export function inspectPng(bytes) {
  if (bytes.byteLength < 24) throw new Error('PNG truncado antes do cabeçalho de dimensões.');
  assert.deepEqual([...bytes.subarray(0, 8)], PNG_SIGNATURE, 'Assinatura PNG inválida.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** @typedef {{x:number,y:number,width:number,height:number}} SmokeRect */

/** Interseção geométrica de retângulos em coordenadas de tela. @param {SmokeRect[]} rectangles */
export function intersectRectangles(rectangles) {
  if (!rectangles.length) return null;
  const left = Math.max(...rectangles.map((rect) => rect.x));
  const top = Math.max(...rectangles.map((rect) => rect.y));
  const right = Math.min(...rectangles.map((rect) => rect.x + rect.width));
  const bottom = Math.min(...rectangles.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top), right, bottom };
}

/** Valida um retângulo DOM serializado, indicando exatamente qual medida falhou. @param {SmokeRect & {right:number,bottom:number}|null} rect @param {string} label */
export function validateSmokeRect(rect, label) {
  if (!rect) throw new Error(`${label}: getBoundingClientRect não produziu um retângulo.`);
  for (const field of ['x', 'y', 'width', 'height', 'right', 'bottom']) {
    if (typeof rect[field] !== 'number' || !Number.isFinite(rect[field])) {
      throw new Error(`${label}.${field}: dimensão/posição inválida (${String(rect[field])}).`);
    }
  }
  if (rect.width <= 0) throw new Error(`${label}.width: esperado > 0; recebido ${rect.width}.`);
  if (rect.height <= 0) throw new Error(`${label}.height: esperado > 0; recebido ${rect.height}.`);
  return rect;
}

/** Obtém um ponto no canvas realmente visível e confirma seu hit-test DOM. @param {import('@playwright/test').Page} page @param {import('@playwright/test').Locator} editor @param {'feed'|'story'} format */
export async function compositionCanvasHitTarget(page, editor, format) {
  const layout = await editor.evaluate((root, targetFormat) => {
    const frame = root.querySelector(`[data-testid="artboard"][data-format="${targetFormat}"] [data-testid="composition-frame"]`);
    const viewport = root.querySelector('[data-testid="editor-viewport"]');
    const rect = (element) => {
      if (!(element instanceof HTMLElement)) return null;
      const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    if (!(frame instanceof HTMLElement) || !(viewport instanceof HTMLElement)) throw new Error('Canvas ou viewport ausente para o hit-test.');
    const clips = [];
    const unsupportedClips = [];
    for (let ancestor = frame.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor), bounds = rect(ancestor);
      if (!bounds) continue;
      if (style.clipPath !== 'none') unsupportedClips.push({ tag: ancestor.tagName, clipPath: style.clipPath });
      if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) {
        unsupportedClips.push({ tag: ancestor.tagName, display: style.display, visibility: style.visibility, opacity: style.opacity });
      }
      if (['hidden', 'clip', 'scroll', 'auto'].includes(style.overflowX) || ['hidden', 'clip', 'scroll', 'auto'].includes(style.overflowY)) {
        clips.push({ x: bounds.x + ancestor.clientLeft, y: bounds.y + ancestor.clientTop,
          width: ancestor.clientWidth, height: ancestor.clientHeight });
      }
    }
    return { frame: rect(frame), viewport: rect(viewport), window: { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight,
      right: window.innerWidth, bottom: window.innerHeight }, viewportClient: { width: viewport.clientWidth, height: viewport.clientHeight },
      viewportScroll: { left: viewport.scrollLeft, top: viewport.scrollTop },
      notice: rect(root.querySelector('.editor-notice')), shell: rect(root), clips, unsupportedClips,
      camera: { zoom: viewport.dataset.cameraZoom, panX: viewport.dataset.cameraPanX, panY: viewport.dataset.cameraPanY },
      format: targetFormat };
  }, format);
  const frameRect = validateSmokeRect(layout.frame, `artboard ${format} composition-frame`);
  validateSmokeRect(layout.viewport, 'editor-viewport');
  const windowRect = validateSmokeRect(layout.window, 'window.innerWidth/innerHeight');
  const visibleRect = intersectRectangles([frameRect, windowRect, ...layout.clips]);
  if (!visibleRect || visibleRect.width <= 0 || visibleRect.height <= 0) return { ...layout, visibleRect, point: null, hit: null };
  const point = { x: visibleRect.x + visibleRect.width / 2, y: visibleRect.y + visibleRect.height / 2 };
  const hit = await page.evaluate(({ x, y, format: targetFormat }) => {
    const root = document.querySelector('[data-testid="editor-root"]');
    const frame = root?.querySelector(`[data-testid="artboard"][data-format="${targetFormat}"] [data-testid="composition-frame"]`);
    const target = document.elementFromPoint(x, y);
    return { x, y, tag: target?.tagName ?? null, className: target instanceof HTMLElement ? String(target.className) : null,
      testId: target instanceof HTMLElement ? target.dataset.testid ?? null : null,
      insideFrame: !!frame && !!target && frame.contains(target) };
  }, { ...point, format });
  return { ...layout, visibleRect, point, hit };
}

/** @param {import('@playwright/test').Locator} locator @param {string} description */
export async function unique(locator, description) {
  await expect(locator, `${description} deve identificar um único alvo.`).toHaveCount(1);
  return locator;
}

/** @param {import('@playwright/test').Page} page */
export async function navigateToEditor(page) {
  const nav = await unique(page.getByTestId('nav-editor'), 'Navegação para o editor');
  await nav.click();
  const editor = await unique(page.getByTestId('editor-root'), 'Editor');
  await expect(editor).toBeVisible();
  await expect(nav).toHaveAttribute('aria-current', 'page');
  return editor;
}

/** @param {import('@playwright/test').Page} page */
export async function editorRoot(page) {
  return unique(page.getByTestId('editor-root'), 'Editor');
}

/** @param {import('@playwright/test').Locator} editor @param {'feed'|'story'} format */
export async function activateArtboard(editor, format) {
  const fit = await unique(editor.getByTestId('camera-fit-all'), 'Enquadrar as pranchetas');
  const board = await unique(editor.locator(`[data-testid="artboard"][data-format="${format}"]`), `Prancheta ${format}`);
  const picker = await unique(editor.getByRole('group', { name: 'Prancheta ativa' }).getByRole('button', { name: format === 'feed' ? 'Feed' : 'Story', exact: true }), `Selecionar prancheta ${format} na barra fixa`);
  const measure = () => editor.evaluate(async (root, targetFormat) => {
    const view = root.querySelector('[data-testid="editor-viewport"]');
    const target = root.querySelector(`[data-testid="artboard"][data-format="${targetFormat}"]`);
    const rect = (element) => {
      if (!(element instanceof HTMLElement)) return null;
      const { x, y, width, height, right, bottom, left, top } = element.getBoundingClientRect();
      return { x, y, width, height, right, bottom, left, top };
    };
    if (!(view instanceof HTMLElement) || !(target instanceof HTMLElement)) throw new Error('Viewport/prancheta ausente durante o diagnóstico do enquadramento.');
    let visible = rect(target);
    const rootClip = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
    visible = { ...visible, left: Math.max(visible.left, rootClip.left), right: Math.min(visible.right, rootClip.right),
      top: Math.max(visible.top, rootClip.top), bottom: Math.min(visible.bottom, rootClip.bottom) };
    visible.width = Math.max(0, visible.right - visible.left); visible.height = Math.max(0, visible.bottom - visible.top);
    const clips = [];
    for (let ancestor = target.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor), bounds = rect(ancestor);
      if (!bounds) continue;
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        visible = { ...visible, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
      }
      const clipsX = style.overflowX !== 'visible', clipsY = style.overflowY !== 'visible';
      if (clipsX || clipsY) {
        const clip = { left: bounds.left + ancestor.clientLeft, top: bounds.top + ancestor.clientTop,
          right: bounds.left + ancestor.clientLeft + ancestor.clientWidth,
          bottom: bounds.top + ancestor.clientTop + ancestor.clientHeight };
        visible = { ...visible,
          left: clipsX ? Math.max(visible.left, clip.left) : visible.left,
          right: clipsX ? Math.min(visible.right, clip.right) : visible.right,
          top: clipsY ? Math.max(visible.top, clip.top) : visible.top,
          bottom: clipsY ? Math.min(visible.bottom, clip.bottom) : visible.bottom };
        visible.width = Math.max(0, visible.right - visible.left);
        visible.height = Math.max(0, visible.bottom - visible.top);
      }
      clips.push({ tag: ancestor.tagName, testId: ancestor.getAttribute('data-testid'), rect: bounds,
        overflowX: style.overflowX, overflowY: style.overflowY, display: style.display,
        visibility: style.visibility, clipPath: style.clipPath, transform: style.transform });
    }
    const bounds = rect(target);
    const area = (bounds?.width ?? 0) * (bounds?.height ?? 0);
    const visibleRatio = area ? visible.width * visible.height / area : 0;
    const intersection = await new Promise((resolve) => {
      const observer = new IntersectionObserver(([entry]) => {
        observer.disconnect();
        const r = entry.intersectionRect, root = entry.rootBounds;
        resolve({ isIntersecting: entry.isIntersecting, ratio: entry.intersectionRatio,
          intersectionRect: { x: r.x, y: r.y, width: r.width, height: r.height },
          rootBounds: root && { x: root.x, y: root.y, width: root.width, height: root.height } });
      });
      observer.observe(target);
    });
    return { viewport: rect(view), viewportClient: { width: view.clientWidth, height: view.clientHeight },
      scroll: { left: view.scrollLeft, top: view.scrollTop },
      camera: { zoom: view.dataset.cameraZoom, panX: view.dataset.cameraPanX, panY: view.dataset.cameraPanY },
      artboard: bounds, artboardVisibleRect: visible, artboardVisibleRatio: visibleRatio, intersection, clips };
  }, format);
  const beforeFit = await measure();
  await fit.click();
  const afterFit = await measure();
  // Mede a prancheta inteira e seus ancestrais de clipping; o título dentro do mundo é escalado junto com o canvas.
  try {
    await expect.poll(async () => (await measure()).artboardVisibleRatio, { message: `A prancheta ${format} deve permanecer inteira na área visível.` }).toBeGreaterThanOrEqual(0.999999);
    await expect(picker).toBeInViewport({ ratio: 0.999 });
    await expect(picker).toBeEnabled();
  } catch (error) {
    throw new Error(`Prancheta ${format} não ficou acessível após “Enquadrar ambas”. Geometria antes/depois: ${JSON.stringify({ beforeFit, afterFit, afterWait: await measure() })}`, { cause: error });
  }
  await picker.click();
  await expect(board).toHaveAttribute('data-active', 'true');
  await expect(picker).toHaveAttribute('aria-pressed', 'true');
  return board;
}

/** Restabelece uma câmera previsível com o controle público do editor. @param {import('@playwright/test').Locator} editor */
export async function fitAllArtboards(editor) {
  const button = await unique(editor.getByTestId('camera-fit-all'), 'Enquadrar as pranchetas');
  await button.click();
  const feed = await unique(editor.locator('[data-testid="artboard"][data-format="feed"]'), 'Prancheta Feed');
  const story = await unique(editor.locator('[data-testid="artboard"][data-format="story"]'), 'Prancheta Story');
  await expect(feed).toBeInViewport();
  await expect(story).toBeInViewport();
}

/** @param {import('@playwright/test').Locator} editor */
export async function layerList(editor) {
  return unique(editor.getByTestId('layers-panel'), 'Painel de camadas');
}

/** @param {import('@playwright/test').Locator} editor @param {string} id */
export async function layerById(editor, id) {
  return unique(editor.locator(`[data-testid="layer-select"][data-element-id="${id}"]`), `Camada ${id}`);
}

/** @param {import('@playwright/test').Locator} layers */
export async function layerIds(layers) {
  return layers.getByTestId('layer-select').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-element-id')));
}

/** @param {import('@playwright/test').Locator} layers @param {Set<string|null>} before @param {string} description */
export async function newlyAddedLayer(layers, before, description) {
  const after = await layerIds(layers);
  const added = after.filter((id) => id && !before.has(id));
  assert.equal(added.length, 1, `${description}: exatamente uma nova camada é esperada.`);
  return unique(layers.locator(`[data-testid="layer-select"][data-element-id="${added[0]}"]`), description);
}

/** @param {import('@playwright/test').Locator} editor @param {boolean} copy */
export async function saveTemplateThroughUi(editor, copy = false) {
  const button = await unique(editor.getByTestId(copy ? 'document-save-copy' : 'document-save'), copy ? 'Salvar como cópia' : 'Salvar template');
  await expect(button).toBeEnabled();
  await button.click();
}

/** Inicia cada cenário de documento com uma composição vazia via UI. @param {import('@playwright/test').Page} page @param {import('@playwright/test').Locator} editor */
export async function startNewDocumentThroughUi(page, editor) {
  const dirty = await unique(editor.getByTestId('dirty-indicator'), 'Indicador de salvamento');
  const mustDiscard = await dirty.getAttribute('data-state') === 'dirty';
  let dialogSeen = false;
  let dialogHandled;
  if (mustDiscard) {
    page.once('dialog', (dialog) => {
      dialogSeen = true;
      dialogHandled = (async () => {
        const type = dialog.type(), message = dialog.message();
        await dialog.accept();
        assert.equal(type, 'confirm', 'Novo deve solicitar confirmação explícita antes de descartar alterações.');
        assert.equal(message, 'Há alterações não salvas. Deseja descartá-las para trocar de template? Cancele para salvar primeiro.');
      })();
    });
  }
  const button = await unique(editor.getByTestId('document-new'), 'Novo template');
  await expect(button).toBeEnabled();
  await button.click();
  if (mustDiscard) {
    assert.ok(dialogSeen, 'O documento estava alterado; Novo deve apresentar a confirmação de descarte.');
    await dialogHandled;
  }
  await expect(dirty).toHaveAttribute('data-state', 'new');
  const layers = await layerList(editor);
  await expect(layers.getByTestId('layer-select')).toHaveCount(0);
  const feedPicker = await unique(editor.getByRole('group', { name: 'Prancheta ativa' }).getByRole('button', { name: 'Feed', exact: true }), 'Formato inicial do documento novo');
  await expect(feedPicker).toHaveAttribute('aria-pressed', 'true');
}

/** @param {import('@playwright/test').Page} page @param {string} templateId */
export async function openTemplateThroughUi(page, templateId) {
  const card = await unique(page.locator(`[data-testid="template-list"] [data-template-id="${templateId}"]`), `Template ${templateId}`);
  const button = await unique(card.getByTestId('template-open'), `Abrir template ${templateId}`);
  await expect(button).toBeEnabled();
  await button.click();
}

/**
 * Realiza o caminho UI → IPC → diálogo simulado → arquivo local e valida o PNG.
 * @param {{application: import('@playwright/test').ElectronApplication, editor: import('@playwright/test').Locator, format: 'feed'|'story', destination: string, buttonTestId?: string, statusTestId?: string}} options
 */
export async function exportPng(options) {
  const { application, editor, format, destination } = options;
  const button = await unique(editor.getByTestId(options.buttonTestId ?? `export-${format}`), `Exportação ${format}`);
  const status = await unique(editor.getByTestId(options.statusTestId ?? 'export-status'), 'Estado da exportação');
  await expect(button).toBeEnabled();
  await assert.rejects(access(destination), `O destino de evidência já deve estar livre: ${destination}`);
  const previousOperationId = await status.getAttribute('data-operation-id');
  await application.evaluate(({ dialog }, { filePath, expectedFormat }) => {
    /** @type {any} */ (dialog).showSaveDialog = async (_window, dialogOptions) => {
      if (dialogOptions.defaultPath !== `inlote-${expectedFormat}.png`) throw new Error('Formato/exportação divergem no diálogo nativo.');
      return { canceled: false, filePath };
    };
  }, { filePath: destination, expectedFormat: format });
  await button.click();
  await expect.poll(() => status.getAttribute('data-operation-id')).not.toBe(previousOperationId);
  await expect(status).toHaveAttribute('data-state', 'success');
  const bytes = await readFile(destination);
  const dimensions = inspectPng(bytes);
  assert.deepEqual(dimensions, { width: 1080, height: format === 'feed' ? 1440 : 1920 }, `Dimensões PNG incorretas para ${format}.`);
  return { bytes, dimensions };
}

/** @param {import('@playwright/test').Page} page @param {string} artifacts @param {string} name @param {unknown} evidence @param {string} [screenshotName] */
export async function captureEvidence(page, artifacts, name, evidence, screenshotName = name) {
  await page.screenshot({ path: join(artifacts, `${screenshotName}.png`) });
  await writeFile(join(artifacts, `${name}.json`), `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx' });
}
