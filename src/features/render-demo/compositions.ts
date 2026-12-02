import { templateSchema, type Format, type VisualElement } from '../../domain/documents';
import { canvasFor } from '../../rendering/formats';
import type { AssetManifest } from '../../rendering/assets';

export const demoAssets: AssetManifest = Object.freeze({
  'demo-landscape': new URL('../../assets/demo-landscape.png', import.meta.url).href,
});
const base = { x: 0, y: 0, width: 100, height: 100, rotation: 0, opacity: 1, visible: true, locked: false };
export function demoComposition(format: Format) {
  const height = canvasFor(format).height;
  const elements: VisualElement[] = [
    { ...base, id: 'accent', name: 'Faixa', type: 'shape', shape: 'rectangle', width: 1080, height: 24, fill: '#245846', stroke: null, strokeWidth: 0 },
    { ...base, id: 'circle', name: 'Círculo', type: 'shape', shape: 'ellipse', x: 870, y: 65, width: 120, height: 120, fill: '#eebd64', stroke: null, strokeWidth: 0 },
    { ...base, id: 'eyebrow', name: 'Identificação', type: 'text', x: 80, y: 100, width: 720, height: 70, content: 'INLOTE / ESTÚDIO LOCAL', fontFamily: 'sans-serif', fontSize: 24, minFontSize: 16, fontWeight: 'bold', color: '#245846', align: 'left', lineHeight: 1.2, overflow: 'error' },
    { ...base, id: 'title', name: 'Título', type: 'text', x: 80, y: 230, width: 900, height: 250, content: 'Crie uma vez.\nInspire de novo.', fontFamily: 'sans-serif', fontSize: 88, minFontSize: 60, fontWeight: 'bold', color: '#203b30', align: 'left', lineHeight: 1.15, overflow: 'shrink' },
    { ...base, id: 'landscape', name: 'Paisagem local', type: 'image', x: 80, y: 540, width: 920, height: height - 870, assetId: 'demo-landscape', fit: 'cover', focalPoint: { x: 0.5, y: 0.5 } },
    { ...base, id: 'caption', name: 'Legenda', type: 'text', x: 80, y: height - 270, width: 920, height: 95, content: 'Ideias que ganham forma.\nTudo no seu computador.', fontFamily: 'sans-serif', fontSize: 34, minFontSize: 24, fontWeight: 'normal', color: '#466151', align: 'left', lineHeight: 1.3, overflow: 'error' },
    { ...base, id: 'footer', name: 'Rodapé', type: 'text', x: 80, y: height - 100, width: 920, height: 50, content: `${format === 'feed' ? 'FEED' : 'STORY'}  /  1080 × ${height}`, fontFamily: 'sans-serif', fontSize: 20, minFontSize: 16, fontWeight: 'normal', color: '#466151', align: 'right', lineHeight: 1.2, overflow: 'error' },
  ];
  return templateSchema.parse({
    id: `demo-${format}`, schemaVersion: 1, revision: 1, name: `Demonstração ${format}`,
    createdAt: '2026-11-06T12:00:00Z', updatedAt: '2026-11-06T12:00:00Z',
    format, canvas: canvasFor(format, '#f6f3e9'), elements, dynamicFields: [],
  });
}
