import { FORMATS, type Canvas, type Format } from '../domain/documents';

/** Dimensões do documento; zoom e densidade da tela nunca alteram estes valores. */
export function canvasFor(format: Format, background = '#ffffff'): Canvas {
  return { ...FORMATS[format], background };
}
