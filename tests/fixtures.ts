import type { Brand, Template, VisualElement } from '../src/domain/documents';
import { canvasFor } from '../src/rendering/formats';

const metadata = {
  id: 'template-1', name: 'Template de teste', schemaVersion: 1 as const,
  createdAt: '2026-11-06T12:00:00Z', updatedAt: '2026-11-06T12:00:00Z',
};
export function templateFixture(): Template {
  return { ...metadata, revision: 1, format: 'feed', canvas: canvasFor('feed'), elements: [], dynamicFields: [] };
}
export function brandFixture(): Brand {
  return { ...metadata, id: 'brand-1', name: 'Marca de teste', palette: { primary: '#245846' }, fonts: [], logos: [] };
}
export function textFixture(): Extract<VisualElement, { type: 'text' }> {
  return {
    id: 'element-1', name: 'Título', type: 'text',
    x: 0, y: 0, width: 600, height: 100, rotation: 0, opacity: 1,
    visible: true, locked: false, content: 'Olá', fontFamily: 'sans-serif',
    fontSize: 40, minFontSize: 16, fontWeight: 'normal', color: '#000000',
    align: 'left', lineHeight: 1.2, overflow: 'wrap',
  };
}
