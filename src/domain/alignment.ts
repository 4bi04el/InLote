import type { Canvas } from './documents';
import { constrainGeometry, geometryBounds, type ElementGeometry } from './element-geometry';

export type AlignAction = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
export type AlignReference = 'artboard' | 'selection';
export interface PositionedElement extends ElementGeometry { id: string; locked?: boolean }
export interface Guide { axis: 'x' | 'y'; position: number }

export function visualBounds(element: ElementGeometry) {
  const bounds = geometryBounds(element);
  return { left: element.x + bounds.minX, right: element.x + bounds.maxX,
    top: element.y + bounds.minY, bottom: element.y + bounds.maxY };
}

function translateTo(element: PositionedElement, left: number, top: number, canvas: Canvas): ElementGeometry {
  const box = visualBounds(element);
  return constrainGeometry({ ...element, x: element.x + left - box.left, y: element.y + top - box.top }, canvas);
}

export function alignElements(elements: PositionedElement[], canvas: Canvas, action: AlignAction, reference: AlignReference): Array<{ id: string; geometry: ElementGeometry }> {
  if (!elements.length) return [];
  const boxes = elements.map((element) => ({ element, bounds: visualBounds(element) }));
  const selected = { left: Math.min(...boxes.map(({ bounds }) => bounds.left)), right: Math.max(...boxes.map(({ bounds }) => bounds.right)),
    top: Math.min(...boxes.map(({ bounds }) => bounds.top)), bottom: Math.max(...boxes.map(({ bounds }) => bounds.bottom)) };
  const target = reference === 'artboard' ? { left: 0, right: canvas.width, top: 0, bottom: canvas.height } : selected;
  const centerX = reference === 'artboard' ? canvas.width / 2 : (target.left + target.right) / 2;
  const centerY = reference === 'artboard' ? canvas.height / 2 : (target.top + target.bottom) / 2;
  return boxes.map(({ element, bounds }) => {
    const left = action === 'left' ? target.left : action === 'centerX' ? centerX - (bounds.right - bounds.left) / 2 : action === 'right' ? target.right - (bounds.right - bounds.left) : bounds.left;
    const top = action === 'top' ? target.top : action === 'centerY' ? centerY - (bounds.bottom - bounds.top) / 2 : action === 'bottom' ? target.bottom - (bounds.bottom - bounds.top) : bounds.top;
    return { id: element.id, geometry: translateTo(element, left, top, canvas) };
  });
}

export function distributeElements(elements: PositionedElement[], canvas: Canvas, axis: 'horizontal' | 'vertical') {
  if (elements.length < 3) throw new Error('Selecione pelo menos três elementos para distribuir.');
  const key = axis === 'horizontal' ? 'left' : 'top';
  const endKey = axis === 'horizontal' ? 'right' : 'bottom';
  const start = axis === 'horizontal' ? 'left' : 'top';
  const ordered = elements.map((element) => ({ element, bounds: visualBounds(element) })).sort((a, b) => a.bounds[key] - b.bounds[key]);
  const span = ordered[ordered.length - 1].bounds[endKey] - ordered[0].bounds[key];
  const total = ordered.reduce((sum, item) => sum + item.bounds[endKey] - item.bounds[key], 0);
  const gap = (span - total) / (ordered.length - 1);
  if (!Number.isFinite(gap) || gap < -1e-7) throw new Error('Os elementos não cabem em uma distribuição uniforme.');
  let cursor = ordered[0].bounds[endKey];
  return ordered.slice(1, -1).map(({ element, bounds }) => {
    cursor += gap;
    const next = translateTo(element, axis === 'horizontal' ? cursor : bounds[start], axis === 'vertical' ? cursor : bounds.top, canvas);
    cursor += bounds[endKey] - bounds[key];
    return { id: element.id, geometry: next };
  });
}

/** Guias com tolerância em pixels de tela; posição de saída permanece em pixels do documento. */
export function smartSnap(element: PositionedElement, others: PositionedElement[], canvas: Canvas, zoom: number, enabled: boolean) {
  const box = visualBounds(element), tolerance = 6 / zoom;
  const targetsX = [0, canvas.width / 2, canvas.width, ...others.flatMap((other) => { const b = visualBounds(other); return [b.left, (b.left + b.right) / 2, b.right]; })];
  const targetsY = [0, canvas.height / 2, canvas.height, ...others.flatMap((other) => { const b = visualBounds(other); return [b.top, (b.top + b.bottom) / 2, b.bottom]; })];
  function closest(edges: number[], targets: number[]) { let result: { delta: number; position: number } | undefined;
    for (const edge of edges) for (const position of targets) { const delta = position - edge; if (Math.abs(delta) <= tolerance && (!result || Math.abs(delta) < Math.abs(result.delta))) result = { delta, position }; }
    return result;
  }
  const matchX = closest([box.left, (box.left + box.right) / 2, box.right], targetsX);
  const matchY = closest([box.top, (box.top + box.bottom) / 2, box.bottom], targetsY);
  const dx = enabled ? matchX?.delta ?? 0 : 0, dy = enabled ? matchY?.delta ?? 0 : 0;
  return { geometry: constrainGeometry({ ...element, x: element.x + dx, y: element.y + dy }, canvas),
    guides: [...(matchX ? [{ axis: 'x' as const, position: matchX.position }] : []), ...(matchY ? [{ axis: 'y' as const, position: matchY.position }] : [])] };
}
