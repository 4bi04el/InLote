import { describe, expect, it } from 'vitest';
// @ts-expect-error The JavaScript helper is checked by the dedicated checkJs command.
import { inspectPng, intersectRectangles, PNG_SIGNATURE, validateSmokeRect } from '../scripts/smoke-helpers.mjs';

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set(PNG_SIGNATURE);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe('smoke PNG header helper', () => {
  it.each([[1080, 1440], [1080, 1920]])('lê dimensões PNG %i×%i', (width, height) => {
    expect(inspectPng(pngHeader(width, height))).toEqual({ width, height });
  });

  it('rejeita assinatura inválida', () => {
    const bytes = pngHeader(1080, 1440);
    bytes[0] = 0;
    expect(() => inspectPng(bytes)).toThrow('Assinatura PNG inválida.');
  });

  it('rejeita cabeçalho truncado', () => {
    expect(() => inspectPng(new Uint8Array(PNG_SIGNATURE))).toThrow('PNG truncado');
  });
});

describe('geometria de interação do smoke', () => {
  it('calcula a região visível de uma composição parcialmente recortada', () => {
    expect(intersectRectangles([
      { x: 100, y: 80, width: 300, height: 430 },
      { x: 0, y: 120, width: 600, height: 350 },
      { x: 100, y: 100, width: 300, height: 360 },
    ])).toEqual({ x: 100, y: 120, width: 300, height: 340, right: 400, bottom: 460 });
  });

  it('retorna interseção vazia quando não há ponto interativo visível', () => {
    expect(intersectRectangles([
      { x: 0, y: 0, width: 20, height: 20 },
      { x: 30, y: 30, width: 10, height: 10 },
    ])).toEqual({ x: 30, y: 30, width: 0, height: 0, right: 20, bottom: 20 });
  });

  it('valida retângulos serializados e informa o campo geométrico ausente', () => {
    expect(validateSmokeRect({ x: 1, y: 2, width: 10, height: 20, right: 11, bottom: 22 }, 'frame').width).toBe(10);
    expect(() => validateSmokeRect(null, 'composition-frame Feed')).toThrow('composition-frame Feed: getBoundingClientRect não produziu um retângulo.');
    expect(() => validateSmokeRect({ x: 1, y: 2, width: 0, height: 20, right: 1, bottom: 22 }, 'editor-viewport')).toThrow('editor-viewport.width: esperado > 0; recebido 0.');
    expect(() => validateSmokeRect({ x: 1, y: Number.NaN, width: 10, height: 20, right: 11, bottom: 22 }, 'window')).toThrow('window.y: dimensão/posição inválida');
  });
});
