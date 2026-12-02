import { describe, expect, it } from 'vitest';
import { controlledAssetUrl, imagePlacement, previewSize } from '../src/rendering/geometry';
import { demoComposition } from '../src/features/render-demo/compositions';
import { assertPngFormat, MAX_PNG_BYTES, pngDimensions } from '../src/shared/png';
import { validateSavePngRequest } from '../electron/ipc/contracts';
import { pngHeader } from './png-fixture';

describe('Composição e exportação', () => {
  it.each(['feed', 'story'] as const)('demonstração %s preserva modelo e tipos visuais', (format) => {
    const composition = demoComposition(format);
    expect(composition.canvas.width).toBe(1080);
    expect(composition.canvas.height).toBe(format === 'feed' ? 1440 : 1920);
    expect(new Set(composition.elements.map((element) => element.type))).toEqual(new Set(['text', 'shape', 'image']));
    const original = JSON.stringify(composition);
    expect(previewSize(composition.canvas, 0.25)).toEqual({ width: 270, height: composition.canvas.height / 4 });
    expect(previewSize(composition.canvas, 1)).toEqual({ width: 1080, height: composition.canvas.height });
    expect(JSON.stringify(composition)).toBe(original);
    expect(assertPngFormat(pngHeader(1080, composition.canvas.height), format)).toEqual({ width: 1080, height: composition.canvas.height });
  });
  it('contain preserva proporção e centraliza sem distorcer', () => {
    expect(imagePlacement({ width: 800, height: 400 }, { width: 600, height: 600 }, 'contain', { x: 0.5, y: 0.5 })).toEqual({ width: 600, height: 300, x: 0, y: 150 });
  });
  it('cover preserva proporção e respeita o ponto focal', () => {
    expect(imagePlacement({ width: 800, height: 400 }, { width: 600, height: 600 }, 'cover', { x: 1, y: 0.5 })).toEqual({ width: 1200, height: 600, x: -600, y: 0 });
    expect(() => imagePlacement({ width: 0, height: 400 }, { width: 600, height: 600 }, 'cover', { x: 0, y: 0 })).toThrow();
    expect(() => imagePlacement({ width: 800, height: 400 }, { width: 600, height: 600 }, 'cover', { x: 2, y: 0 })).toThrow();
  });
  it('rejeita zoom inválido', () => {
    for (const zoom of [0, -1, NaN, Infinity, 3]) expect(() => previewSize({ width: 1080, height: 1440 }, zoom)).toThrow();
  });
  it('imagens só podem vir dos assets PNG locais controlados', () => {
    expect(controlledAssetUrl('inlote://app/assets/local.png', 'inlote://app/index.html')).toBe('inlote://app/assets/local.png');
    expect(controlledAssetUrl('/src/assets/local.png', 'http://127.0.0.1:5173/')).toBe('http://127.0.0.1:5173/src/assets/local.png');
    for (const source of ['https://example.com/a.png', 'file:///tmp/a.png', 'data:image/png;base64,xxx', 'blob:inlote://app/123', 'inlote://other/assets/a.png', 'inlote://app/package.json', 'inlote://app/assets/a.svg']) {
      expect(() => controlledAssetUrl(source, 'inlote://app/index.html')).toThrow();
    }
  });
  it('valida assinatura, dimensões, limites de bytes e payload IPC fechado', () => {
    const png = pngHeader(1080, 1440);
    expect(pngDimensions(png)).toEqual({ width: 1080, height: 1440 });
    const padded = new Uint8Array(40); padded.set(png, 7);
    expect(pngDimensions(padded.subarray(7))).toEqual({ width: 1080, height: 1440 });
    expect(() => assertPngFormat(png, 'story')).toThrow();
    expect(() => pngDimensions(new Uint8Array(32))).toThrow();
    expect(() => pngDimensions(new Uint8Array(MAX_PNG_BYTES + 1))).toThrow();
    const damaged = png.slice(); damaged[0] = 0;
    expect(() => pngDimensions(damaged)).toThrow();
    damaged.set(png); damaged[12] = 0;
    expect(() => pngDimensions(damaged)).toThrow();
    expect(validateSavePngRequest(true, [{ format: 'feed', png }])).toEqual({ format: 'feed', png });
    expect(() => validateSavePngRequest(false, [{ format: 'feed', png }])).toThrow();
    expect(() => validateSavePngRequest(true, [{ format: 'feed', png, filePath: '/tmp/x.png' }])).toThrow();
    expect(() => validateSavePngRequest(true, [{ format: 'feed', png: [...png] }])).toThrow();
  });
});
