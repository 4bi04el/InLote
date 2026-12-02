import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { activateArtboard, captureEvidence, editorRoot, exportPng, layerById, layerList, startNewDocumentThroughUi, unique } from './smoke-helpers.mjs';

/** Executado depois dos cenários anteriores, sem substituir suas verificações. */
export async function verifyLinkedContents(application, page, artifacts) {
  const editor = await editorRoot(page);
  await startNewDocumentThroughUi(page, editor);
  const inspector = editor.getByRole('complementary', { name: 'Propriedades do elemento' });
  const layers = await layerList(editor);
  let active = 'feed';
  const board = (format) => editor.locator(`[data-testid="artboard"][data-format="${format}"]`);
  async function activate(format) {
    await activateArtboard(editor, format);
    active = format;
  }
  async function ready() { await expect(board(active).getByTestId('composition-frame')).toHaveAttribute('data-render-state', 'ready'); await expect(editor.getByTestId(`export-${active}`)).toBeEnabled(); }
  async function property(label, value) { const field = inspector.getByLabel(label, { exact: true }); await field.fill(String(value)); await field.press('Tab'); await expect(field).toHaveValue(String(value)); await ready(); }
  async function selectId(format, id) {
    await activate(format);
    const target = await layerById(editor, id);
    await expect(target).toHaveCount(1);
    await target.click();
    await expect(target).toHaveAttribute('aria-pressed', 'true');
  }
  async function selectedId() {
    const selected = layers.locator('button[data-testid="layer-select"][aria-pressed="true"]');
    await expect(selected).toHaveCount(1);
    const id = await selected.getAttribute('data-element-id');
    assert.ok(id, 'A camada selecionada deve possuir ID estável.');
    return id;
  }
  await activate('feed');
  await editor.getByTestId('element-add-linked-text').click();
  const feed = await selectedId();
  const contentId = await inspector.getByLabel('ID do conteúdo', { exact: true }).inputValue();
  await property('Conteúdo do texto', 'Novo lançamento'); await property('X', 80); await property('Y', 1050); await property('Tamanho da fonte', 72);
  await activate('story');
  const storyContentButton = await unique(layers.locator(`button[data-testid="layer-select"][data-content-id="${contentId}"]`), 'Instância Story do conteúdo vinculado');
  await storyContentButton.click(); const story = await selectedId();
  assert.notEqual(feed, story);
  await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Novo lançamento');
  await property('X', 100); await property('Y', 1200); await property('Tamanho da fonte', 94);
  await inspector.getByLabel('Fonte', { exact: true }).selectOption('Playfair Display'); await ready();
  await property('Conteúdo do texto', 'Promoção especial');
  await selectId('feed', feed);
  await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Promoção especial');
  await expect(inspector.getByLabel('X', { exact: true })).toHaveValue('80');
  await expect(inspector.getByLabel('Fonte', { exact: true })).toHaveValue('Inter');
  await expect(inspector.getByLabel('Tamanho da fonte', { exact: true })).toHaveValue('72');
  await inspector.getByLabel('Modo do elemento', { exact: true }).selectOption('dynamic');
  const fieldId = await inspector.getByLabel('Identificador estável', { exact: true }).inputValue();
  await property('Valor padrão do campo', 'Conteúdo sincronizado');
  await selectId('story', story);
  await expect(inspector.getByLabel('Identificador estável', { exact: true })).toHaveValue(fieldId);
  await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Conteúdo sincronizado');
  await expect(inspector.getByLabel('Fonte', { exact: true })).toHaveValue('Playfair Display');
  await inspector.getByTestId('content-unlink-instance').click();
  const detachedId = await inspector.getByLabel('ID do conteúdo', { exact: true }).inputValue(); assert.notEqual(detachedId, contentId);
  await selectId('feed', feed); await property('Conteúdo do texto', 'Sincronizado após revincular');
  await selectId('story', story);
  await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Conteúdo sincronizado');
  await inspector.getByLabel('Origem do conteúdo', { exact: true }).selectOption(feed);
  await inspector.getByTestId('content-link-selected').click();
  await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Sincronizado após revincular');
  await editor.getByTestId('history-undo').click();
  await expect(inspector.getByLabel('ID do conteúdo', { exact: true })).toHaveValue(detachedId);
  await editor.getByTestId('history-redo').click();
  await expect(inspector.getByLabel('ID do conteúdo', { exact: true })).toHaveValue(contentId);

  // Substituição real por um PNG azul local em memória, sem URL remota.
  await activate('feed'); await editor.getByTestId('element-add-linked-image').click();
  const imageFeed = await selectedId(), imageContent = await inspector.getByLabel('ID do conteúdo', { exact: true }).inputValue();
  await property('Largura', 200); await property('Altura', 200); await property('X', 700); await property('Y', 1100);
  const png = await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 20; canvas.height = 20; const ctx = canvas.getContext('2d'); ctx.fillStyle = '#0000ff'; ctx.fillRect(0, 0, 20, 20); return canvas.toDataURL('image/png').split(',')[1]; });
  await inspector.getByLabel('Substituir PNG do conteúdo', { exact: true }).setInputFiles({ name: 'azul.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await ready();
  const assetId = await inspector.getByLabel('Imagem do conteúdo', { exact: true }).inputValue();
  await activate('story');
  const storyImageButton = await unique(layers.locator(`button[data-testid="layer-select"][data-content-id="${imageContent}"]`), 'Instância Story da imagem vinculada');
  await storyImageButton.click(); const imageStory = await selectedId();
  await expect(inspector.getByLabel('Imagem do conteúdo', { exact: true })).toHaveValue(assetId);
  await property('Largura', 200); await property('Altura', 200); await property('X', 750); await property('Y', 1500);
  await inspector.getByLabel('Ajuste', { exact: true }).selectOption('cover'); await ready();
  await selectId('feed', imageFeed); await expect(inspector.getByLabel('X', { exact: true })).toHaveValue('700');
  await expect(inspector.getByLabel('Ajuste', { exact: true })).toHaveValue('contain');

  const exports = [];
  /** @type {Array<['feed'|'story', number, number, number]>} */
  const exportFormats = [['feed', 1440, 800, 1200], ['story', 1920, 850, 1600]];
  for (const [format, height, blueX, blueY] of exportFormats) {
    await selectId(format, format === 'feed' ? feed : story); await ready();
    await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Sincronizado após revincular');
    const filePath = join(artifacts, `linked-${format}.png`);
    const { bytes, dimensions } = await exportPng({ application, editor, format, destination: filePath, buttonTestId: 'export-active' });
    assert.deepEqual(dimensions, { width: 1080, height });
    await ready();
    const pixels = await board(format).getByTestId('composition-frame').evaluate(async (element, { data, x, y }) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }));
      const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(bitmap, 0, 0); bitmap.close();
      const actual = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const preview = element.querySelector('canvas'), expected = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
      let differences = Math.abs(actual.length - expected.length);
      for (let i = 0; i < Math.min(actual.length, expected.length); i++) if (actual[i] !== expected[i]) differences++;
      const offset = (y * canvas.width + x) * 4;
      return { differences, blue: [...actual.slice(offset, offset + 4)] };
    }, { data: [...bytes], x: blueX, y: blueY });
    assert.equal(pixels.differences, 0); assert.deepEqual(pixels.blue, [0, 0, 255, 255]);
    exports.push({ format, width: 1080, height, bytes: bytes.length, ...pixels });
  }
  // Excluir somente a instância Feed não apaga o conteúdo Story; undo restaura o vínculo.
    await selectId('feed', feed); await inspector.getByTestId('element-remove').click();
  await selectId('story', story); await expect(inspector.getByLabel('Conteúdo do texto', { exact: true })).toHaveValue('Sincronizado após revincular');
  await editor.getByTestId('history-undo').click();
  await selectId('feed', feed); await expect(inspector.getByLabel('ID do conteúdo', { exact: true })).toHaveValue(contentId);
  await editor.getByTestId('camera-fit-all').click(); await ready();
  await captureEvidence(page, artifacts, 'linked-contents', { feed, story, contentId, fieldId, imageFeed, imageStory, imageContent, assetId, exports });
  console.log('Conteúdos vinculados OK: sincronização, propriedades independentes, campos, desvínculo, histórico, imagens e PNG Feed/Story.');
}
