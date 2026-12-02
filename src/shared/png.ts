import { FORMATS, type Format } from '../domain/documents';

export const MAX_PNG_BYTES = 20 * 1024 * 1024;
export function pngDimensions(bytes: Uint8Array): { width: number; height: number } {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.byteLength < 33 || bytes.byteLength > MAX_PNG_BYTES ||
      !signature.every((value, index) => bytes[index] === value)) throw new Error('PNG inválido ou maior que 20 MB.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') throw new Error('Cabeçalho PNG inválido.');
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
export function assertPngFormat(bytes: Uint8Array, format: Format) {
  const size = pngDimensions(bytes);
  if (size.width !== FORMATS[format].width || size.height !== FORMATS[format].height) {
    throw new Error('As dimensões do PNG não correspondem ao formato.');
  }
  return size;
}
