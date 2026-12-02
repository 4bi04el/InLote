import type { Format } from '../../domain/documents';

export const MIN_CAMERA_ZOOM = 0.1;
export const MAX_CAMERA_ZOOM = 2;
export interface Camera { panX: number; panY: number; zoom: number }
export interface Point { x: number; y: number }
export interface Bounds { x: number; y: number; width: number; height: number }
export interface ViewportSize { width: number; height: number }

export const INITIAL_CAMERA: Camera = { panX: 24, panY: 24, zoom: 0.25 };
export const ARTBOARD_ORIGIN: Record<Format, Point> = { feed: { x: 0, y: 48 }, story: { x: 1200, y: 48 } };
export const ARTBOARD_BOUNDS: Record<Format, Bounds> = {
  feed: { ...ARTBOARD_ORIGIN.feed, width: 1080, height: 1440 },
  story: { ...ARTBOARD_ORIGIN.story, width: 1080, height: 1920 },
};
export const WORKSPACE_BOUNDS: Bounds = { x: 0, y: 0, width: 2280, height: 1968 };

export function clampCameraZoom(zoom: number) {
  if (!Number.isFinite(zoom)) throw new Error('Zoom de visualização inválido.');
  return Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, zoom));
}

export function zoomCameraAt(camera: Camera, screenPoint: Point, requestedZoom: number): Camera {
  const zoom = clampCameraZoom(requestedZoom);
  const worldX = (screenPoint.x - camera.panX) / camera.zoom;
  const worldY = (screenPoint.y - camera.panY) / camera.zoom;
  return { zoom, panX: screenPoint.x - worldX * zoom, panY: screenPoint.y - worldY * zoom };
}

export function panCamera(camera: Camera, delta: Point): Camera {
  if (![delta.x, delta.y].every(Number.isFinite)) throw new Error('Deslocamento de câmera inválido.');
  return { ...camera, panX: camera.panX + delta.x, panY: camera.panY + delta.y };
}

export function screenToWorld(point: Point, camera: Camera): Point {
  return { x: (point.x - camera.panX) / camera.zoom, y: (point.y - camera.panY) / camera.zoom };
}

export function worldToScreen(point: Point, camera: Camera): Point {
  return { x: camera.panX + point.x * camera.zoom, y: camera.panY + point.y * camera.zoom };
}

export function fitCamera(viewport: ViewportSize, bounds: Bounds, padding = 48): Camera {
  if (![viewport.width, viewport.height, bounds.width, bounds.height, padding].every(Number.isFinite) || viewport.width <= 0 || viewport.height <= 0 || bounds.width <= 0 || bounds.height <= 0 || padding < 0) {
    throw new Error('Dimensões inválidas para enquadramento.');
  }
  const availableWidth = Math.max(1, viewport.width - padding * 2);
  const availableHeight = Math.max(1, viewport.height - padding * 2);
  const zoom = clampCameraZoom(Math.min(availableWidth / bounds.width, availableHeight / bounds.height));
  return { zoom, panX: (viewport.width - bounds.width * zoom) / 2 - bounds.x * zoom,
    panY: (viewport.height - bounds.height * zoom) / 2 - bounds.y * zoom };
}

export function centerCameraOnBounds(viewport: ViewportSize, bounds: Bounds, zoom: number): Camera {
  const scale = clampCameraZoom(zoom);
  if (![viewport.width, viewport.height, bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) || viewport.width <= 0 || viewport.height <= 0 || bounds.width <= 0 || bounds.height <= 0) throw new Error('Dimensões inválidas para centralização.');
  return { zoom: scale, panX: viewport.width / 2 - (bounds.x + bounds.width / 2) * scale,
    panY: viewport.height / 2 - (bounds.y + bounds.height / 2) * scale };
}
