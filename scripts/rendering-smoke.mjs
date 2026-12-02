import assert from 'node:assert/strict';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { exportPng, unique } from './smoke-helpers.mjs';

/** Roda no Electron real; não simula Konva, canvas, decoder PNG ou escrita em disco. */
export async function verifyRendering(application, page, artifacts) {
  await page.evaluate(() => window.dispatchEvent(new Event('inlote:diagnostic-render')));
  const rendering = await unique(page.getByTestId('render-demo'), 'Demonstração de renderização');
  await expect(rendering.getByTestId('rendering-heading')).toBeVisible();
  const evidence = [];
  /** @type {Array<[string, 'feed'|'story', number]>} */
  const formats = [['feed', 'feed', 1440], ['story', 'story', 1920], ['feed-return', 'feed', 1440]];
  for (const [run, format, height] of formats) {
    const formatSelect = await unique(rendering.getByTestId('render-format'), 'Formato da composição');
    const exportButton = await unique(rendering.getByTestId('render-export'), 'Exportar composição');
    await formatSelect.selectOption(String(format));
    const frame = await unique(rendering.getByTestId('composition-frame'), 'Canvas de composição');
    async function expectReady() {
      await expect(formatSelect).toHaveValue(String(format));
      await expect(frame).toHaveAttribute('data-render-state', 'ready');
      await expect.poll(() => frame.evaluate((element) => {
        const canvas = element.querySelector('canvas');
        return canvas ? { width: canvas.width, height: canvas.height } : null;
      })).toEqual({ width: 1080, height });
      await expect(exportButton).toBeEnabled();
    }
    await expectReady();
    // Regressão: selecionar o formato já ativo não pode deixar o botão em loading.
    await formatSelect.selectOption(String(format));
    await expectReady();
    let firstPng;
    for (const zoom of [0.25, 1]) {
      await rendering.getByTestId('render-zoom').selectOption(String(zoom));
      await expect(rendering.getByTestId('render-zoom')).toHaveValue(String(zoom));
      await expectReady();
      const destination = join(artifacts, `${run}-${Math.round(zoom * 100)}.png`);
      // O helper valida o estado semântico e o arquivo real; texto visual não é a única evidência.
      const { bytes } = await exportPng({ application, editor: rendering, format, destination, buttonTestId: 'render-export', statusTestId: 'render-export-status' });
      await expectReady();
      const png = bytes;
      const pngWidth = png.readUInt32BE(16);
      const pngHeight = png.readUInt32BE(20);
      assert.equal((await stat(destination)).size, png.length);
      assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
      assert.equal(pngWidth, 1080);
      assert.equal(pngHeight, height);
      const pixels = await frame.evaluate(async (element, { bytes, zoom }) => {
        const preview = element.querySelector('canvas');
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
        const exported = document.createElement('canvas');
        exported.width = bitmap.width; exported.height = bitmap.height;
        const context = exported.getContext('2d');
        context.drawImage(bitmap, 0, 0); bitmap.close();
        const actual = context.getImageData(0, 0, exported.width, exported.height).data;
        const expected = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height).data;
        let differences = Math.abs(expected.length - actual.length);
        for (let i = 0; i < Math.min(actual.length, expected.length); i++) if (actual[i] !== expected[i]) differences++;
        const pixel = (x, y) => [...actual.slice((y * exported.width + x) * 4, (y * exported.width + x) * 4 + 4)];
        let textInk = 0;
        for (let y = 230; y < 480; y++) for (let x = 80; x < 980; x++) {
          const i = (y * exported.width + x) * 4;
          if (actual[i] < 80 && actual[i + 1] < 120 && actual[i + 2] < 100) textInk++;
        }
        return {
          width: preview.width, height: preview.height, differences, textInk,
          displayedWidth: element.getBoundingClientRect().width,
          expectedDisplayedWidth: 1080 * zoom,
          stripe: pixel(10, 10), circle: pixel(930, 125),
          background: pixel(20, exported.height - 20),
          localImage: pixel(540, Math.floor(540 + (exported.height - 870) / 2)),
        };
      }, { bytes: [...png], zoom });
      assert.equal(pixels.width, 1080);
      assert.equal(pixels.height, height);
      assert.equal(pixels.differences, 0, 'O PNG deve conter exatamente os pixels do canvas, sem interface.');
      assert.ok(pixels.textInk > 1000, 'Título deve estar efetivamente desenhado.');
      assert.equal(pixels.displayedWidth, pixels.expectedDisplayedWidth);
      assert.deepEqual(pixels.stripe, [36, 88, 70, 255]);
      assert.deepEqual(pixels.circle, [238, 189, 100, 255]);
      assert.deepEqual(pixels.background, [246, 243, 233, 255]);
      // Procedural demo center: RGB(48,112,144), opaque and centered by cover.
      assert.deepEqual(pixels.localImage, [48, 112, 144, 255]);
      if (firstPng) assert.ok(png.equals(firstPng), 'Alterar zoom não pode mudar o PNG.');
      else firstPng = png;
      evidence.push({ run, format, zoom, file: destination, pngWidth, pngHeight, bytes: png.length, ...pixels });
    }
  }
  const formatSelect = await unique(rendering.getByTestId('render-format'), 'Formato da composição');
  await formatSelect.selectOption('story');
  await expect(rendering.getByTestId('composition-frame')).toHaveAttribute('data-render-state', 'ready');
  await expect(rendering.getByTestId('render-export')).toBeEnabled();
  await application.evaluate(({ dialog }) => { dialog.showSaveDialog = async () => ({ canceled: true, filePath: '' }); });
  await rendering.getByTestId('render-export').click();
  await expect(rendering.getByTestId('render-export-status')).toHaveAttribute('data-state', 'cancelled');
  await rendering.getByTestId('render-zoom').selectOption('0.35');
  await page.screenshot({ path: join(artifacts, 'render-story.png') });
  await writeFile(join(artifacts, 'rendering-evidence.json'), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
  console.log('PNG verificados: Feed 1080 × 1440 e Story 1080 × 1920, em zoom 25% e 100%, sem diferenças de pixels.');
}
