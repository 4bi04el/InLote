import type { Canvas, VisualElement } from './documents';

export type ElementGeometry = Pick<VisualElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>;
export function geometryBounds(element: ElementGeometry) {
  const angle = element.rotation * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const xs = [0, element.width * c, -element.height * s, element.width * c - element.height * s];
  const ys = [0, element.width * s, element.height * c, element.width * s + element.height * c];
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
/** Inclui a caixa rotacionada no documento, sem depender de zoom ou de Konva. */
export function constrainGeometry(input: ElementGeometry, canvas: Pick<Canvas, 'width' | 'height'>): ElementGeometry {
  const { x, y, width, height, rotation } = input;
  if (![x, y, width, height, rotation].every(Number.isFinite) || width <= 0 || height <= 0) throw new Error('Geometria inválida.');
  let element = { x, y, width: Math.max(16, width), height: Math.max(16, height), rotation: ((rotation % 360) + 360) % 360 };
  const bounds = geometryBounds(element);
  const scale = Math.min(1, canvas.width / (bounds.maxX - bounds.minX), canvas.height / (bounds.maxY - bounds.minY));
  element = { ...element, width: element.width * scale, height: element.height * scale };
  const fitted = geometryBounds(element);
  return { ...element,
    x: Math.max(-fitted.minX, Math.min(element.x, canvas.width - fitted.maxX)),
    y: Math.max(-fitted.minY, Math.min(element.y, canvas.height - fitted.maxY)),
  };
}
