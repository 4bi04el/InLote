import { describe, expect, it } from 'vitest';
import { ARTBOARD_BOUNDS, MAX_CAMERA_ZOOM, MIN_CAMERA_ZOOM, centerCameraOnBounds, fitCamera, panCamera, screenToWorld, worldToScreen, zoomCameraAt } from '../src/features/editor/camera';

describe('Câmera do editor', () => {
  it('mantém o ponto do mundo sob o cursor ao aproximar e afastar', () => {
    const camera = { panX: 145, panY: -32, zoom: 0.4 }, pointer = { x: 550, y: 280 };
    const worldBefore = screenToWorld(pointer, camera);
    for (const zoom of [0.1, 0.25, 0.75, 1, 1.5, 2]) {
      const next = zoomCameraAt(camera, pointer, zoom);
      expect(worldToScreen(worldBefore, next).x).toBeCloseTo(pointer.x, 10);
      expect(worldToScreen(worldBefore, next).y).toBeCloseTo(pointer.y, 10);
    }
  });
  it('preserva X e Y em vários pontos do cursor e níveis de zoom de origem e destino', () => {
    const zooms = [0.1, 0.25, 0.3, 0.5, 0.75, 1, 1.5, 2];
    const pointers = [{ x: 0, y: 0 }, { x: 73.25, y: 191.5 }, { x: 540, y: 720 }, { x: 1079, y: 1439 }];
    for (const startZoom of zooms) for (const pointer of pointers) {
      const camera = { panX: -137.5, panY: 82.25, zoom: startZoom };
      const worldBefore = screenToWorld(pointer, camera);
      for (const targetZoom of zooms) {
        const after = zoomCameraAt(camera, pointer, targetZoom), worldAfter = screenToWorld(pointer, after);
        expect(worldAfter.x).toBeCloseTo(worldBefore.x, 10);
        expect(worldAfter.y).toBeCloseTo(worldBefore.y, 10);
        expect(worldToScreen(worldBefore, after).x).toBeCloseTo(pointer.x, 10);
        expect(worldToScreen(worldBefore, after).y).toBeCloseTo(pointer.y, 10);
      }
    }
  });
  it('converte client coordinates ao espaço local da viewport antes de ancorar o zoom', () => {
    const viewport = { left: 417.5, top: 203.25 }, client = { x: 889.25, y: 517.75 };
    const local = { x: client.x - viewport.left, y: client.y - viewport.top };
    const camera = { panX: -78, panY: 31, zoom: 0.3 };
    const world = screenToWorld(local, camera);
    const after = zoomCameraAt(camera, local, 1.25);
    const actualClientAfter = { x: viewport.left + worldToScreen(world, after).x, y: viewport.top + worldToScreen(world, after).y };
    expect(actualClientAfter.x).toBeCloseTo(client.x, 10);
    expect(actualClientAfter.y).toBeCloseTo(client.y, 10);
  });
  it('limita o zoom sem alterar as coordenadas do mundo', () => {
    const camera = { panX: 0, panY: 0, zoom: 1 }, point = { x: 200, y: 300 };
    expect(zoomCameraAt(camera, point, 50).zoom).toBe(MAX_CAMERA_ZOOM);
    expect(zoomCameraAt(camera, point, 0.001).zoom).toBe(MIN_CAMERA_ZOOM);
    expect(() => zoomCameraAt(camera, point, NaN)).toThrow();
  });
  it('pan traduz a câmera, não o ponto nem os elementos do documento', () => {
    const camera = { panX: 10, panY: 20, zoom: 0.5 }, before = screenToWorld({ x: 210, y: 220 }, camera);
    const after = panCamera(camera, { x: 35, y: -15 });
    expect(after).toEqual({ panX: 45, panY: 5, zoom: 0.5 });
    expect(screenToWorld({ x: 245, y: 205 }, after)).toEqual(before);
  });
  it('mantém o mesmo deslocamento visual em pixels de tela em todos os níveis de zoom', () => {
    const worldPoint = { x: 320, y: 410 }, delta = { x: 40, y: -30 };
    for (const zoom of [0.1, 0.25, 0.3, 0.75, 1, 2]) {
      const camera = { panX: 125, panY: -44, zoom }, before = worldToScreen(worldPoint, camera);
      const after = worldToScreen(worldPoint, panCamera(camera, delta));
      expect(after.x - before.x).toBe(delta.x);
      expect(after.y - before.y).toBe(delta.y);
    }
  });
  it('enquadra Feed, Story ou a área conjunta e mantém os limites dentro da viewport quando possível', () => {
    for (const bounds of Object.values(ARTBOARD_BOUNDS).concat([{ x: 0, y: 0, width: 2280, height: 1968 }])) {
      const viewport = { width: 1200, height: 800 }, camera = fitCamera(viewport, bounds, 40);
      const topLeft = worldToScreen({ x: bounds.x, y: bounds.y }, camera);
      const bottomRight = worldToScreen({ x: bounds.x + bounds.width, y: bounds.y + bounds.height }, camera);
      expect(topLeft.x).toBeGreaterThanOrEqual(39.999); expect(topLeft.y).toBeGreaterThanOrEqual(39.999);
      expect(bottomRight.x).toBeLessThanOrEqual(viewport.width - 39.999); expect(bottomRight.y).toBeLessThanOrEqual(viewport.height - 39.999);
    }
  });
  it('centraliza a prancheta ativa mantendo o zoom atual', () => {
    const viewport = { width: 1000, height: 700 }, bounds = ARTBOARD_BOUNDS.story, camera = centerCameraOnBounds(viewport, bounds, 0.75);
    const center = worldToScreen({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }, camera);
    expect(center).toEqual({ x: viewport.width / 2, y: viewport.height / 2 }); expect(camera.zoom).toBe(0.75);
  });
});
