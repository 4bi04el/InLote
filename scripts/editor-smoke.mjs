import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect } from '@playwright/test';
import { activateArtboard, compositionCanvasHitTarget, exportPng, fitAllArtboards, layerById, layerIds, layerList as getLayerList, newlyAddedLayer, navigateToEditor, startNewDocumentThroughUi } from './smoke-helpers.mjs';

export async function verifyEditor(application, page, artifacts) {
  const editor = await navigateToEditor(page);
  await startNewDocumentThroughUi(page, editor);
  const inspector = editor.getByRole('complementary', { name: 'Propriedades do elemento' });
  const layerList = await getLayerList(editor);
  /** @type {'feed'|'story'} */
  let active = 'feed';
  let expectedInstance = null;
  const coordinates = [];
  const geometryKeys = { X: 'x', Y: 'y', Largura: 'width', Altura: 'height', Rotação: 'rotation' };
  const boardView = (format) => editor.locator(`[data-testid="artboard"][data-format="${format}"]`);
  const getFrame = () => boardView(active).getByTestId('composition-frame');
  async function activate(format) {
    await activateArtboard(editor, format);
    active = format;
  }

  async function ready() {
    await expect(getFrame()).toHaveAttribute('data-render-state', 'ready');
    await expect(editor.getByTestId(`export-${active}`)).toBeEnabled();
  }
  async function snapshot(step) {
    const raw = await inspector.getAttribute('data-document-instance');
    const entry = { step, expectedBoard: active, expectedInstance, activeBoard: await inspector.getAttribute('data-active-board'), revision: Number(await inspector.getAttribute('data-document-revision')),
      documentInstance: raw ? JSON.parse(raw) : null, panel: {} };
    for (const label of Object.keys(geometryKeys)) {
      const field = inspector.getByLabel(label, { exact: true });
      if (await field.count()) entry.panel[label] = await field.inputValue();
    }
    entry.frame = await getFrame().boundingBox();
    coordinates.push(entry);
    return entry;
  }
  async function property(label, value) {
    try {
      await expect(inspector).toHaveAttribute('data-active-board', active);
      if (expectedInstance) await expect(await layerById(editor, expectedInstance)).toHaveAttribute('aria-pressed', 'true');
      await snapshot(`antes de ${label}=${value}`);
      const field = inspector.getByLabel(label, { exact: true });
      await field.fill(String(value));
      await snapshot(`rascunho ${label}=${value} antes de blur`);
      await field.press('Tab');
      await snapshot(`após blur ${label}=${value}`);
      await expect(field).toHaveValue(String(value));
      if (geometryKeys[label]) {
        const canonical = async () => JSON.parse(await inspector.getAttribute('data-document-instance'));
        await expect.poll(async () => (await canonical()).boardId).toBe(active);
        if (expectedInstance) await expect.poll(async () => (await canonical()).id).toBe(expectedInstance);
        await expect.poll(async () => (await canonical())[geometryKeys[label]], { message: 'O documento V3 deve confirmar a propriedade, além do rascunho do painel.' }).toBe(Number(value));
      }
      await ready();
    } catch (error) {
      await snapshot(`falha ${label}=${value}`);
      await writeFile(join(artifacts, 'editor-coordinate-failure.json'), JSON.stringify(coordinates, null, 2) + '\n', { flag: 'wx' });
      await page.screenshot({ path: join(artifacts, 'editor-coordinate-failure.png') });
      throw error;
    }
  }
  await expect(boardView('feed')).toBeInViewport();
  await expect(boardView('story')).toBeInViewport();
  const initialFeed = await boardView('feed').boundingBox(), initialStory = await boardView('story').boundingBox();
  assert.ok(initialStory.x > initialFeed.x && Math.abs(initialStory.y - initialFeed.y) < 2);
  const viewport = editor.getByTestId('editor-viewport');
  const viewportRectAtEditorEntry = await viewport.boundingBox();
  const camera = async () => viewport.evaluate((node) => ({ zoom: Number(node.dataset.cameraZoom), panX: Number(node.dataset.cameraPanX), panY: Number(node.dataset.cameraPanY) }));
  const panEvidence = [];
  async function panWithSpace(zoom, delta = { x: 40, y: 30 }) {
    await editor.getByLabel('Zoom da área de trabalho', { exact: true }).selectOption(String(zoom));
    await ready();
    const rect = await viewport.boundingBox();
    const before = await camera(), revisionBefore = Number(await inspector.getAttribute('data-document-revision'));
    const instanceBefore = await inspector.getAttribute('data-document-instance');
    const focusBefore = await page.evaluate(() => ({ tag: document.activeElement?.tagName ?? null,
      role: document.activeElement?.getAttribute('role') ?? null, label: document.activeElement?.getAttribute('aria-label') ?? null }));
    // O atalho é ignorado deliberadamente enquanto um botão/controle mantém foco.
    // O usuário inicia a navegação a partir da área de trabalho, então o smoke limpa o foco de toolbar.
    await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
    const focusAfterBlur = await page.evaluate(() => document.activeElement?.tagName ?? null);
    const start = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    await page.keyboard.down('Space');
    const panReadyAfterSpace = await viewport.evaluate((node) => node.classList.contains('pan-ready'));
    await page.mouse.move(start.x, start.y); await page.mouse.down();
    await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 5 });
    const during = await camera();
    const panningDuringGesture = await viewport.evaluate((node) => node.classList.contains('panning'));
    const revisionDuring = Number(await inspector.getAttribute('data-document-revision'));
    const instanceDuring = await inspector.getAttribute('data-document-instance');
    await page.mouse.up();
    const panningAfterMouseUp = await viewport.evaluate((node) => node.classList.contains('panning'));
    await page.keyboard.up('Space');
    const panReadyAfterSpaceUp = await viewport.evaluate((node) => node.classList.contains('pan-ready'));
    const after = await camera();
    const entry = { zoomRequested: zoom, focusBefore, focusAfterBlur, panReadyAfterSpace, panningDuringGesture,
      pointerStart: start, pointerEnd: { x: start.x + delta.x, y: start.y + delta.y },
      cameraBefore: before, cameraDuring: during, cameraAfter: after,
      cameraDelta: { x: after.panX - before.panX, y: after.panY - before.panY },
      revisionBefore, revisionDuring, instanceBefore: instanceBefore ? JSON.parse(instanceBefore) : null,
      instanceDuring: instanceDuring ? JSON.parse(instanceDuring) : null, panningAfterMouseUp, panReadyAfterSpaceUp };
    panEvidence.push(entry);
    await writeFile(join(artifacts, 'pan-evidence.json'), JSON.stringify(panEvidence, null, 2) + '\n');
    console.log(`Pan medido (${zoom * 100}%): ${JSON.stringify(entry)}`);
    assert.ok(panReadyAfterSpace, `Espaço deve armar pan após remover foco do controle: ${JSON.stringify(entry)}`);
    assert.ok(panningDuringGesture, `Arraste deve manter a viewport em pan: ${JSON.stringify(entry)}`);
    assert.ok(Math.abs(entry.cameraDelta.x - delta.x) < 1, `Delta X de câmera divergiu: ${JSON.stringify(entry)}`);
    assert.ok(Math.abs(entry.cameraDelta.y - delta.y) < 1, `Delta Y de câmera divergiu: ${JSON.stringify(entry)}`);
    assert.equal(after.zoom, before.zoom, `Pan não deve alterar zoom: ${JSON.stringify(entry)}`);
    assert.equal(revisionDuring, revisionBefore, `Pan não deve criar edição no documento: ${JSON.stringify(entry)}`);
    assert.equal(panningAfterMouseUp, false, `Mouse up deve encerrar o gesto: ${JSON.stringify(entry)}`);
    assert.equal(panReadyAfterSpaceUp, false, `Space up deve encerrar o modo de pan: ${JSON.stringify(entry)}`);
    if (instanceBefore) assert.deepEqual(entry.instanceDuring, entry.instanceBefore, `Pan não deve mover elemento: ${JSON.stringify(entry)}`);
  }
  const revisionBeforePan = Number(await inspector.getAttribute('data-document-revision'));
  await panWithSpace(0.25);
  await panWithSpace(1);
  await activate('feed');
  const viewportRectBeforeWheel = await viewport.boundingBox();
  const wheelPoint = { x: Math.round(viewportRectBeforeWheel.x + viewportRectBeforeWheel.width * 0.6),
    y: Math.round(viewportRectBeforeWheel.y + viewportRectBeforeWheel.height * 0.45) };
  const beforeWheel = await camera();
  await viewport.evaluate((node) => {
    node.removeAttribute('data-zoom-wheel-evidence');
    node.addEventListener('wheel', (event) => {
      const wheel = /** @type {WheelEvent} */ (event);
      const rect = node.getBoundingClientRect(), target = event.target instanceof Element ? event.target : null;
      node.dataset.zoomWheelEvidence = JSON.stringify({ clientX: wheel.clientX, clientY: wheel.clientY, ctrlKey: wheel.ctrlKey,
        deltaX: wheel.deltaX, deltaY: wheel.deltaY, defaultPrevented: event.defaultPrevented,
        viewportRect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        viewportPoint: { x: wheel.clientX - rect.left, y: wheel.clientY - rect.top },
        target: target ? { tagName: target.tagName, className: typeof target.className === 'string' ? target.className : '' } : null,
        scroll: { x: window.scrollX, y: window.scrollY } });
    }, { once: true });
  });
  const scrollBeforeWheel = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  await page.keyboard.down('Control'); await page.mouse.move(wheelPoint.x, wheelPoint.y); await page.mouse.wheel(0, -120); await page.keyboard.up('Control');
  const wheelRaw = await viewport.getAttribute('data-zoom-wheel-evidence');
  const wheelEvent = wheelRaw ? JSON.parse(wheelRaw) : null;
  const cameraImmediatelyAfterWheel = await camera();
  const wheelEvidence = { viewportRectAtEditorEntry, viewportRectBeforeWheel, wheelPointRequested: wheelPoint,
    scrollBeforeWheel, cameraBefore: beforeWheel, cameraImmediatelyAfterWheel, wheelEvent };
  await writeFile(join(artifacts, 'zoom-evidence.json'), JSON.stringify(wheelEvidence, null, 2) + '\n');
  assert.ok(wheelEvent, `O WheelEvent deveria atingir a viewport: ${JSON.stringify(wheelEvidence)}`);
  assert.equal(wheelEvent.ctrlKey, true, `Ctrl precisa chegar ao handler de roda: ${JSON.stringify(wheelEvidence)}`);
  assert.equal(wheelEvent.defaultPrevented, true, `O handler deve impedir o zoom nativo da página: ${JSON.stringify(wheelEvidence)}`);
  await expect.poll(async () => (await camera()).zoom, { message: `Ctrl+roda deve atualizar a câmera: ${JSON.stringify(wheelEvidence)}` }).not.toBe(beforeWheel.zoom);
  const afterWheel = await camera();
  const eventPoint = { x: wheelEvent.clientX, y: wheelEvent.clientY };
  const eventViewport = { x: wheelEvent.viewportRect.left, y: wheelEvent.viewportRect.top };
  const worldUnderPointer = { x: (eventPoint.x - eventViewport.x - beforeWheel.panX) / beforeWheel.zoom,
    y: (eventPoint.y - eventViewport.y - beforeWheel.panY) / beforeWheel.zoom };
  const afterWorldUnderPointer = { x: (eventPoint.x - eventViewport.x - afterWheel.panX) / afterWheel.zoom,
    y: (eventPoint.y - eventViewport.y - afterWheel.panY) / afterWheel.zoom };
  // A origem do Feed no espaço compartilhado acompanha ARTBOARD_ORIGIN.feed em camera.ts.
  const feedOrigin = { x: 0, y: 48 };
  const documentPointBefore = { x: worldUnderPointer.x - feedOrigin.x, y: worldUnderPointer.y - feedOrigin.y };
  const documentPointAfter = { x: afterWorldUnderPointer.x - feedOrigin.x, y: afterWorldUnderPointer.y - feedOrigin.y };
  Object.assign(wheelEvidence, { cameraAfter: afterWheel, worldUnderPointerBefore: worldUnderPointer,
    worldUnderPointerAfter: afterWorldUnderPointer,
    activeBoard: 'feed', feedOrigin, documentPointBefore, documentPointAfter,
    viewportRectDeltaSinceEditorEntry: { x: eventViewport.x - viewportRectAtEditorEntry.x, y: eventViewport.y - viewportRectAtEditorEntry.y },
    viewportPointCalculatedFromOldRect: { x: eventPoint.x - viewportRectAtEditorEntry.x, y: eventPoint.y - viewportRectAtEditorEntry.y },
    documentCoordinateDelta: { x: documentPointAfter.x - documentPointBefore.x, y: documentPointAfter.y - documentPointBefore.y } });
  await writeFile(join(artifacts, 'zoom-evidence.json'), JSON.stringify(wheelEvidence, null, 2) + '\n');
  console.log(`Zoom Ctrl+roda medido: ${JSON.stringify(wheelEvidence)}`);
  assert.ok(Math.abs(afterWorldUnderPointer.x - worldUnderPointer.x) < 1e-6, `Zoom Ctrl+roda deve preservar X sob o cursor: ${JSON.stringify(wheelEvidence)}`);
  assert.ok(Math.abs(afterWorldUnderPointer.y - worldUnderPointer.y) < 1e-6, `Zoom Ctrl+roda deve preservar Y sob o cursor: ${JSON.stringify(wheelEvidence)}`);
  assert.equal(Number(await inspector.getAttribute('data-document-revision')), revisionBeforePan, 'Zoom não deve alterar o documento.');
  await editor.getByLabel('Zoom da área de trabalho', { exact: true }).selectOption('0.3');
  await ready();
  const beforeRectangle = new Set(await layerIds(layerList));
  await editor.getByTestId('element-add-rectangle').click();
  await ready();
  const rectangleLayer = await newlyAddedLayer(layerList, beforeRectangle, 'Criar retângulo inicial');
  const rectangleId = await rectangleLayer.getAttribute('data-element-id');
  assert.ok(rectangleId);
  expectedInstance = rectangleId;
  await snapshot('retângulo inicial');
  await expect(inspector.getByLabel('X', { exact: true })).toHaveValue('80');
  const panPngBeforePath = join(artifacts, 'pan-before.png');
  const beforePanExport = await exportPng({ application, editor, format: 'feed', destination: panPngBeforePath, buttonTestId: 'export-active' });
  const panPngBefore = beforePanExport.bytes;
  await panWithSpace(0.3, { x: 24, y: -18 });
  const panPngAfterPath = join(artifacts, 'pan-after.png');
  const afterPanExport = await exportPng({ application, editor, format: 'feed', destination: panPngAfterPath, buttonTestId: 'export-active' });
  const panPngAfter = afterPanExport.bytes;
  assert.ok(panPngBefore.equals(panPngAfter), 'Pan não pode alterar o PNG exportado.');
  assert.equal(panPngAfter.readUInt32BE(16), 1080); assert.equal(panPngAfter.readUInt32BE(20), 1440);
  panEvidence.at(-1).exportComparison = { exactBytesEqual: panPngBefore.equals(panPngAfter), width: panPngAfter.readUInt32BE(16), height: panPngAfter.readUInt32BE(20) };
  await writeFile(join(artifacts, 'pan-evidence.json'), JSON.stringify(panEvidence, null, 2) + '\n');
  await activate('feed');
  await editor.getByLabel('Zoom da área de trabalho', { exact: true }).selectOption('0.3');
  await ready();

  // Seleciona pelo canvas e arrasta em pixels CSS; Konva deve converter para pixels lógicos.
  const canvasHit = await compositionCanvasHitTarget(page, editor, active);
  await writeFile(join(artifacts, 'canvas-hit-evidence.json'), JSON.stringify(canvasHit, null, 2) + '\n', { flag: 'wx' });
  assert.ok(canvasHit.point && canvasHit.visibleRect?.width > 0 && canvasHit.visibleRect?.height > 0,
    `Deve existir uma região visível da composição para interação real: ${JSON.stringify(canvasHit)}`);
  assert.deepEqual(canvasHit.unsupportedClips, [], `A composição não deve estar escondida por clip/visibilidade CSS não mapeados: ${JSON.stringify(canvasHit)}`);
  assert.equal(canvasHit.hit?.insideFrame, true, `O ponto escolhido deve atingir um descendente da composição, sem overlay: ${JSON.stringify(canvasHit)}`);
  await page.mouse.click(canvasHit.point.x, canvasHit.point.y);
  await expect(inspector).not.toHaveAttribute('data-document-instance', /.+/);
  const box = await getFrame().boundingBox();
  const zoom = 0.3;
  const center = { x: box.x + 240 * zoom, y: box.y + 190 * zoom };
  await page.mouse.move(center.x, center.y); await page.mouse.down();
  await page.mouse.move(center.x + 30, center.y + 30, { steps: 8 }); await page.mouse.up();
  await ready();
  assert.ok(Math.abs(Number(await inspector.getByLabel('X', { exact: true }).inputValue()) - 180) < 2);
  assert.ok(Math.abs(Number(await inspector.getByLabel('Y', { exact: true }).inputValue()) - 180) < 2);
  await expect(rectangleLayer).toHaveAttribute('aria-pressed', 'true');

  // Alça inferior direita do Transformer; mantém o ID ao redimensionar.
  // A trajetória cruza o centro da prancheta (guia de snap); desligamos o snap
  // para que este caso meça a conversão geométrica pura do ponteiro.
  const snap = editor.getByLabel('Encaixar em guias', { exact: true });
  if (await snap.isChecked()) await snap.uncheck();
  await expect(snap).not.toBeChecked();
  const x = Number(await inspector.getByLabel('X', { exact: true }).inputValue());
  const y = Number(await inspector.getByLabel('Y', { exact: true }).inputValue());
  const resizeBox = await getFrame().boundingBox();
  assert.ok(Math.abs(resizeBox.width / 1080 - zoom) < 0.001);
  const anchor = { x: resizeBox.x + (x + 320) * zoom, y: resizeBox.y + (y + 220) * zoom };
  const resizeCameraBefore = await camera();
  await page.screenshot({ path: join(artifacts, 'editor-resize-before.png') });
  await snapshot('antes de redimensionar');
  await page.mouse.move(anchor.x, anchor.y); await page.mouse.down();
  await page.mouse.move(anchor.x + 36, anchor.y + 24, { steps: 8 }); await page.mouse.up();
  await ready();
  const resized = await snapshot('após redimensionar');
  const resizeCameraAfter = await camera();
  const pointerEnd = { x: anchor.x + 36, y: anchor.y + 24 };
  resized.gesture = { anchor, pointerEnd, deltaCss: { x: 36, y: 24 }, zoom, snapEnabled: await snap.isChecked(),
    cameraBefore: resizeCameraBefore, cameraAfter: resizeCameraAfter,
    frameRect: resizeBox,
    expectedDocumentDelta: { x: 36 / zoom, y: 24 / zoom },
    expectedOppositeAnchor: { x, y },
    expectedPointerDocumentPoint: { x: (pointerEnd.x - resizeBox.x) / zoom, y: (pointerEnd.y - resizeBox.y) / zoom },
    expectedSize: { width: 440, height: 300 } };
  await page.screenshot({ path: join(artifacts, 'editor-resize.png') });
  await writeFile(join(artifacts, 'editor-resize-evidence.json'), JSON.stringify(coordinates, null, 2) + '\n', { flag: 'wx' });
  assert.equal(resized.documentInstance.id, rectangleId); assert.equal(resized.documentInstance.boardId, 'feed');
  assert.ok(Math.abs(resized.documentInstance.width - 440) < 2, `Largura após deslocamento de 36px a 30%: ${resized.documentInstance.width}`);
  assert.ok(Math.abs(resized.documentInstance.height - 300) < 2, `Altura após deslocamento de 24px a 30%: ${resized.documentInstance.height}`);
  assert.ok(Math.abs(resized.documentInstance.x - x) < 2); assert.ok(Math.abs(resized.documentInstance.y - y) < 2);
  assert.ok(Number(await inspector.getByLabel('Largura', { exact: true }).inputValue()) > 320);
  assert.ok(Number(await inspector.getByLabel('Altura', { exact: true }).inputValue()) > 220);
  await expect(await layerById(editor, rectangleId)).toHaveAttribute('aria-pressed', 'true');

  await property('X', 100); await property('Y', 150); await property('Largura', 320); await property('Altura', 240); await property('Rotação', 0);
  await property('Preenchimento', '#ff0000');
  expectedInstance = null;
  await inspector.getByTestId('element-toggle-lock').click();
  await expect(inspector.getByLabel('X', { exact: true })).toBeDisabled();
  await inspector.getByTestId('element-toggle-lock').click();
  await expect(inspector.getByLabel('X', { exact: true })).toBeEnabled();
  await inspector.getByTestId('element-duplicate').click();
  await expect(layerList.getByTestId('layer-select')).toHaveCount(2);
  await inspector.getByTestId('element-remove').click();
  await expect(layerList.getByTestId('layer-select')).toHaveCount(1);
  await editor.getByTestId('history-undo').click();
  await expect(layerList.getByTestId('layer-select')).toHaveCount(2);
  await editor.getByTestId('history-redo').click();
  await expect(layerList.getByTestId('layer-select')).toHaveCount(1);

  const beforeText = new Set(await layerIds(layerList));
  await editor.getByTestId('element-add-text').click();
  const textLayer = await newlyAddedLayer(layerList, beforeText, 'Adicionar texto no Feed');
  const textId = await textLayer.getAttribute('data-element-id');
  assert.ok(textId);
  await property('Conteúdo do texto', 'Teste de edição');
  await property('Tamanho da fonte', 40);
  await inspector.getByLabel('Alinhamento', { exact: true }).selectOption('center');
  await ready();
  const layerIdsBeforeImage = new Set(await layerIds(layerList));
  await editor.getByTestId('image-import').setInputFiles(resolve('src/assets/demo-landscape.png'));
  await ready();
  const imageLayer = await newlyAddedLayer(layerList, layerIdsBeforeImage, 'Importar imagem PNG');
  const imageId = await imageLayer.getAttribute('data-element-id');
  assert.ok(imageId);
  const imageRow = layerList.locator(`[role="listitem"][data-element-id="${imageId}"]`);
  const rectangleRow = layerList.locator(`[role="listitem"][data-element-id="${rectangleId}"]`);
  const readLayerOrder = () => layerList.locator('[role="listitem"][data-element-id]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-element-id')));
  const orderBeforeDrag = await readLayerOrder();
  assert.deepEqual(orderBeforeDrag, [imageId, textId, rectangleId], 'O painel mostra a frente primeiro antes do arraste.');
  await page.evaluate(({ sourceId, targetId }) => {
    const state = { events: [], listener: null };
    state.listener = (event) => {
      const target = event.target instanceof Element ? event.target.closest('[role="listitem"][data-element-id]') : null;
      state.events.push({ type: event.type, rowId: target?.getAttribute('data-element-id') ?? null,
        transferredId: event.type === 'drop' ? event.dataTransfer?.getData('text/plain') ?? null : null,
        sourceId, targetId });
    };
    for (const type of ['dragstart', 'dragover', 'drop']) document.addEventListener(type, state.listener, true);
    /** @type {any} */ (window).__inloteLayerDragEvidence = state;
  }, { sourceId: imageId, targetId: rectangleId });
  await imageRow.dragTo(rectangleRow);
  const dragEvidence = await page.evaluate(() => {
    const state = /** @type {any} */ (window).__inloteLayerDragEvidence;
    for (const type of ['dragstart', 'dragover', 'drop']) document.removeEventListener(type, state.listener, true);
    delete /** @type {any} */ (window).__inloteLayerDragEvidence;
    return state.events;
  });
  assert.ok(dragEvidence.some((event) => event.type === 'dragstart' && event.rowId === imageId), `A origem deve ser Imagem 3: ${JSON.stringify(dragEvidence)}`);
  assert.ok(dragEvidence.some((event) => event.type === 'dragover' && event.rowId === rectangleId), `A origem deve passar sobre a linha Retângulo 1: ${JSON.stringify(dragEvidence)}`);
  assert.ok(dragEvidence.some((event) => event.type === 'drop' && event.rowId === rectangleId && event.transferredId === imageId), `O destino deve ser Retângulo 1 e receber o ID da imagem: ${JSON.stringify(dragEvidence)}`);
  await expect.poll(readLayerOrder).toEqual([textId, rectangleId, imageId]);
  const orderAfterDrag = await readLayerOrder();
  assert.deepEqual(orderAfterDrag, [textId, rectangleId, imageId], 'Soltar a imagem sobre o retângulo move a imagem para a posição da linha de destino; o painel continua exibindo a frente primeiro.');
  const readOverlapPixel = () => getFrame().evaluate((frame) => {
    const canvas = frame.querySelector('canvas');
    const context = canvas?.getContext('2d');
    return context ? [...context.getImageData(200, 180, 1, 1).data] : null;
  });
  const pixelAfterDrag = await readOverlapPixel();
  assert.deepEqual(pixelAfterDrag, [255, 0, 0, 255], 'Retângulo deve renderizar na frente da imagem após a ordem do painel mudar.');
  await editor.getByTestId('history-undo').click();
  await expect.poll(readLayerOrder).toEqual(orderBeforeDrag);
  const orderAfterUndo = await readLayerOrder();
  assert.deepEqual(orderAfterUndo, orderBeforeDrag, 'Desfazer deve restaurar a ordem anterior das camadas.');
  await expect.poll(readOverlapPixel).not.toEqual([255, 0, 0, 255]);
  const pixelAfterUndo = await readOverlapPixel();
  assert.notDeepEqual(pixelAfterUndo, [255, 0, 0, 255], 'Desfazer deve restaurar a imagem à frente do retângulo.');
  await editor.getByTestId('history-redo').click();
  await expect.poll(readLayerOrder).toEqual(orderAfterDrag);
  const orderAfterRedo = await readLayerOrder();
  assert.deepEqual(orderAfterRedo, orderAfterDrag, 'Refazer deve reaplicar a ordem das camadas.');
  await expect.poll(readOverlapPixel).toEqual(pixelAfterDrag);
  const pixelAfterRedo = await readOverlapPixel();
  assert.deepEqual(pixelAfterRedo, pixelAfterDrag, 'Refazer deve reaplicar também a ordem visual renderizada.');
  const orderEvidencePath = join(artifacts, 'layer-order-evidence.json');
  await writeFile(orderEvidencePath, JSON.stringify({ sourceId: imageId, targetId: rectangleId, orderBeforeDrag,
    dragEvents: dragEvidence, orderAfterDrag, orderAfterUndo, orderAfterRedo,
    overlapPixelAfterDrag: pixelAfterDrag, overlapPixelAfterUndo: pixelAfterUndo, overlapPixelAfterRedo: pixelAfterRedo }, null, 2) + '\n', { flag: 'wx' });
  await imageLayer.click();
  const imageVisibility = imageRow.getByTestId('layer-visibility');
  await expect(imageVisibility).toHaveCount(1);
  await imageVisibility.click();
  await expect(imageVisibility).toHaveAttribute('aria-pressed', 'false');
  await imageVisibility.click();
  await imageLayer.click();
  const imageLock = imageRow.getByTestId('layer-lock');
  await expect(imageLock).toHaveCount(1);
  await imageLock.click();
  await expect(inspector.getByLabel('X', { exact: true })).toBeDisabled();
  await imageLock.click();
  await expect(inspector.getByLabel('X', { exact: true })).toBeEnabled();
  await expect(inspector.getByLabel('Ajuste', { exact: true })).toBeVisible();
  await property('X', 520); await property('Y', 700); await property('Largura', 400); await property('Altura', 240);
  await editor.getByTestId('layer-move-down').click();
  await editor.getByTestId('layer-move-up').click();
  await expect(editor.getByTestId('dirty-indicator')).toHaveAttribute('data-state', 'dirty');
  await ready();
  // Story começa vazio e mantém sua própria geometria e seus próprios IDs.
  await activate('story');
  await expect(layerList.getByTestId('layer-select')).toHaveCount(0);
  const storyLayerIdsBefore = new Set(await layerIds(layerList));
  await editor.getByTestId('element-add-rectangle').click();
  const storyRectangleLayer = await newlyAddedLayer(layerList, storyLayerIdsBefore, 'Adicionar retângulo Story');
  await property('X', 200); await property('Y', 150); await property('Largura', 320); await property('Altura', 240); await property('Preenchimento', '#ff0000');
  const storyRectangleId = await storyRectangleLayer.getAttribute('data-element-id');
  assert.notEqual(storyRectangleId, rectangleId);
  const storyTextIdsBefore = new Set(await layerIds(layerList));
  await editor.getByTestId('element-add-text').click();
  const storyTextLayer = await newlyAddedLayer(layerList, storyTextIdsBefore, 'Adicionar texto Story');
  const storyTextId = await storyTextLayer.getAttribute('data-element-id');
  assert.ok(storyTextId);
  await property('Conteúdo do texto', 'Story independente');
  const fontEvidence = [];
  for (const family of ['Inter', 'Manrope', 'DM Sans', 'Playfair Display', 'Cormorant Garamond', 'Lora']) {
    await inspector.getByLabel('Fonte', { exact: true }).selectOption(family);
    if (family === 'Manrope') await expect(inspector.getByLabel('Estilo da fonte', { exact: true }).locator('option[value="italic"]')).toHaveCount(0);
    for (const style of family === 'Manrope' ? ['normal'] : ['normal', 'italic']) {
      await inspector.getByLabel('Estilo da fonte', { exact: true }).selectOption(style);
      for (const weight of [400, 500, 600, 700]) {
        await inspector.getByLabel('Peso', { exact: true }).selectOption(String(weight));
        await ready();
        await expect(inspector.getByLabel('Prévia da fonte', { exact: true })).toBeVisible();
        const faces = await page.evaluate(async ({ family, style, weight }) => {
          const loaded = await document.fonts.load(`${style} ${weight} 48px "${family} Variable"`, 'InLote ação');
          return loaded.map((face) => ({ family: face.family.replaceAll(/["']/g, ''), status: face.status, style: face.style, weight: face.weight }));
        }, { family, style, weight });
        assert.ok(faces.length > 0);
        assert.ok(faces.every((face) => {
          const range = face.weight.split(/\s+/).map(Number);
          return face.family === `${family} Variable` && face.status === 'loaded' && face.style === style &&
            range.every(Number.isFinite) && weight >= range[0] && weight <= range.at(-1);
        }));
        fontEvidence.push({ family, style, weight, faces });
      }
    }
  }
  await inspector.getByLabel('Peso', { exact: true }).selectOption('600');
  await ready();

  await activate('feed');
  await (await layerById(editor, rectangleId)).click();
  await expect(inspector.getByLabel('X', { exact: true })).toHaveValue('100');
  await expect(await layerById(editor, rectangleId)).toHaveAttribute('data-element-id', rectangleId);
  await (await layerById(editor, textId)).click();
  await inspector.getByLabel('Modo do elemento', { exact: true }).selectOption('dynamic');
  const sharedId = await inspector.getByLabel('Identificador estável', { exact: true }).inputValue();
  await property('Nome do campo', 'Bloco 1 — Título'); await property('Chave do campo', 'titulo_principal'); await property('Limite de caracteres', 80);
  await inspector.getByLabel('Campo obrigatório', { exact: true }).check();
  await activate('story');
  await (await layerById(editor, storyTextId)).click();
  await inspector.getByLabel('Vincular campo existente', { exact: true }).selectOption(sharedId);
  await property('Valor padrão do campo', 'Conteúdo compartilhado');
  await expect(inspector.getByLabel('Fonte', { exact: true })).toHaveValue('Lora');
  await expect(inspector.getByLabel('Peso', { exact: true })).toHaveValue('600');
  await expect(inspector.getByLabel('Estilo da fonte', { exact: true })).toHaveValue('italic');
  const exclusiveTextIdsBefore = new Set(await layerIds(layerList));
  await editor.getByTestId('element-add-text').click();
  const exclusiveTextLayer = await newlyAddedLayer(layerList, exclusiveTextIdsBefore, 'Adicionar campo exclusivo Story');
  await expect(exclusiveTextLayer).toHaveAttribute('aria-pressed', 'true');
  await property('Y', 450);
  await inspector.getByLabel('Modo do elemento', { exact: true }).selectOption('dynamic');
  const exclusiveId = await inspector.getByLabel('Identificador estável', { exact: true }).inputValue();
  await inspector.getByLabel('Escopo do campo', { exact: true }).selectOption('story');
  await property('Valor padrão do campo', 'Só Story');
  await activate('feed');
  await (await layerById(editor, textId)).click();
  await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Conteúdo compartilhado');
  await expect(inspector.getByLabel('Fonte', { exact: true })).toHaveValue('Inter');
  await expect(inspector.getByLabel('Identificador estável', { exact: true })).toHaveValue(sharedId);
  await expect(inspector.getByLabel('Vincular campo existente', { exact: true }).locator(`option[value="${exclusiveId}"]`)).toHaveCount(0);
  await activate('story');
  await (await layerById(editor, storyTextId)).click();
  await expect(inspector.getByLabel('Fonte', { exact: true })).toHaveValue('Lora');
  await expect(inspector.getByLabel('Peso', { exact: true })).toHaveValue('600');
  await expect(inspector.getByLabel('Estilo da fonte', { exact: true })).toHaveValue('italic');
  await activate('feed');
  await (await layerById(editor, textId)).click();
  await fitAllArtboards(editor);
  await ready();
  await expect(boardView('feed')).toBeInViewport(); await expect(boardView('story')).toBeInViewport();
  const screenshot = await page.screenshot({ path: join(artifacts, 'editor-interface.png') });
  await writeFile(join(artifacts, 'editor-artboards.png'), screenshot, { flag: 'wx' });
  await writeFile(join(artifacts, 'font-evidence.json'), JSON.stringify(fontEvidence, null, 2) + '\n', { flag: 'wx' });
  await writeFile(join(artifacts, 'artboard-independence.json'), JSON.stringify({ feed: { rectangleId, x: 100 }, story: { rectangleId: storyRectangleId, x: 200 }, sharedId, exclusiveId }, null, 2) + '\n', { flag: 'wx' });

  const evidence = [];
  /** @type {Array<['feed'|'story', number]>} */
  const exportFormats = [['feed', 1440], ['story', 1920]];
  for (const [format, height] of exportFormats) {
    await activate(format);
    await ready();
    let firstPng;
    for (const scale of [0.25, 1]) {
      await editor.getByLabel('Zoom da área de trabalho', { exact: true }).selectOption(String(scale));
      await ready();
      const filePath = join(artifacts, `editor-${format}-${scale * 100}.png`);
      const { bytes } = await exportPng({ application, editor, format, destination: filePath, buttonTestId: 'export-active' });
      await ready();
      assert.equal(bytes.readUInt32BE(16), 1080); assert.equal(bytes.readUInt32BE(20), height);
      const fidelity = await getFrame().evaluate(async (element, data) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }));
        const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
        const context = canvas.getContext('2d'); context.drawImage(image, 0, 0); image.close();
        const actual = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const content = element.querySelector('canvas');
        const expected = content.getContext('2d').getImageData(0, 0, content.width, content.height).data;
        let differences = Math.abs(actual.length - expected.length);
        for (let i = 0; i < Math.min(actual.length, expected.length); i++) if (actual[i] !== expected[i]) differences++;
        const point = (270 * canvas.width + 260) * 4;
        return { differences, sample: [...actual.slice(point, point + 4)], canvases: element.querySelectorAll('canvas').length };
      }, [...bytes]);
      assert.ok(fidelity.canvases >= 2, 'O editor deve ter camadas distintas de conteúdo e seleção.');
      assert.equal(fidelity.differences, 0, 'O PNG não pode conter alças ou bordas da seleção.');
      assert.deepEqual(fidelity.sample, [255, 0, 0, 255]);
      if (firstPng) assert.ok(firstPng.equals(bytes), 'O zoom não pode alterar o documento exportado.'); else firstPng = bytes;
      await expect(editor.getByTestId('dirty-indicator')).toContainText('Alterações não salvas');
      evidence.push({ format, zoom: scale, width: 1080, height, bytes: bytes.length, filePath, ...fidelity });
    }
  }
  // Seleção múltipla por Shift e alinhamento do grupo geram uma ação atômica.
  await activate('feed');
  const rectangleLayerForSelection = await layerById(editor, rectangleId);
  await rectangleLayerForSelection.click(); await textLayer.click({ modifiers: ['Shift'] });
  await expect(rectangleLayerForSelection).toHaveAttribute('aria-pressed', 'true'); await expect(textLayer).toHaveAttribute('aria-pressed', 'true');
  await editor.getByLabel('Referência do alinhamento', { exact: true }).selectOption('selection');
  await editor.getByTestId('align-centerX').click();
  const readInstance = async (layer) => {
    await layer.click();
    return JSON.parse(await inspector.getAttribute('data-document-instance'));
  };
  const bounds = (item) => {
    const angle = item.rotation * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
    const xs = [0, item.width * c, -item.height * s, item.width * c - item.height * s];
    return { centerX: item.x + (Math.max(...xs) + Math.min(...xs)) / 2 };
  };
  const alignedRectangle = bounds(await readInstance(rectangleLayerForSelection)), alignedText = bounds(await readInstance(textLayer));
  assert.ok(Math.abs(alignedRectangle.centerX - alignedText.centerX) < 0.01, 'O alinhamento de seleção deve coincidir centros visuais.');
  await editor.getByTestId('history-undo').click();
  await editor.getByTestId('history-redo').click();
  await writeFile(join(artifacts, 'alignment-evidence.json'), JSON.stringify({ selected: [rectangleId, await textLayer.getAttribute('data-element-id')], centerX: alignedRectangle.centerX }, null, 2) + '\n', { flag: 'wx' });
  await writeFile(join(artifacts, 'editor-evidence.json'), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  console.log('Editor OK: seleção simples/múltipla, alinhamento atômico, arraste, alças, propriedades, camadas, bloqueio, histórico, importação PNG e exportação Feed/Story sem controles.');
}
