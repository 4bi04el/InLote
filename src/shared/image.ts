import { z } from 'zod';
import { pngDimensions } from './png';

export const IMAGE_MEDIA_TYPES = ['image/png', 'image/jpeg'] as const;
export const imageMediaTypeSchema = z.enum(IMAGE_MEDIA_TYPES);
export type ImageMediaType = z.infer<typeof imageMediaTypeSchema>;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 8192;
export const MAX_DECODED_IMAGE_BYTES = 128 * 1024 * 1024;

export function jpegDimensions(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new Error('JPEG inválido.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const standalone = new Set([0x01, 0xd8, 0xd9, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7]);
  const frames = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) throw new Error('Estrutura JPEG inválida.');
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) break;
    if (standalone.has(marker)) continue;
    if (offset + 2 > bytes.length) throw new Error('Segmento JPEG incompleto.');
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length) throw new Error('Segmento JPEG inválido.');
    if (frames.has(marker)) {
      if (length < 7) throw new Error('Quadro JPEG incompleto.');
      return { height: view.getUint16(offset + 3), width: view.getUint16(offset + 5) };
    }
    offset += length;
  }
  throw new Error('JPEG sem quadro de imagem válido.');
}

export function imageDimensions(bytes: Uint8Array, mediaType: ImageMediaType): { width: number; height: number } {
  return mediaType === 'image/png' ? pngDimensions(bytes) : jpegDimensions(bytes);
}

export function sniffImageMediaType(bytes: Uint8Array): ImageMediaType {
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (pngSignature.every((value, index) => bytes[index] === value)) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  throw new Error('Formato não suportado; importe somente PNG ou JPEG.');
}

export function validateImageBytes(bytes: Uint8Array, expectedType?: ImageMediaType) {
  if (bytes.length < 4 || bytes.length > MAX_IMAGE_BYTES) throw new Error('Imagem vazia ou acima de 20 MiB.');
  const mediaType = sniffImageMediaType(bytes);
  if (expectedType && expectedType !== mediaType) throw new Error('O formato declarado não corresponde ao arquivo.');
  const { width, height } = imageDimensions(bytes, mediaType);
  if (!width || !height || width > MAX_IMAGE_SIDE || height > MAX_IMAGE_SIDE || width * height * 4 > MAX_DECODED_IMAGE_BYTES) {
    throw new Error('Imagem acima dos limites de resolução.');
  }
  return { mediaType, width, height };
}
