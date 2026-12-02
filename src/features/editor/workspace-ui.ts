import { create } from 'zustand';
import type { Format } from '../../domain/documents';
import type { Workspace } from '../../domain/workspace';
import type { AssetManifest } from '../../rendering/assets';
import { demoAssets } from '../render-demo/compositions';
import { centerCameraOnBounds, clampCameraZoom, fitCamera, INITIAL_CAMERA, panCamera, zoomCameraAt, type Bounds, type Camera, type Point, type ViewportSize } from './camera';

export function createWorkspaceUi() {
  return create<{
    active: Format; selections: Record<Format, string | null>; selectedIds: Record<Format, string[]>; camera: Camera;
    assets: AssetManifest; imageBytes: number;
    reset: (assets?: AssetManifest, imageBytes?: number) => void;
    activate: (board: Format) => void;
    select: (board: Format, id: string | null, workspace: Workspace) => void;
    toggleSelection: (board: Format, id: string, workspace: Workspace) => void;
    clearInvalid: (workspace: Workspace) => void;
    setCamera: (camera: Camera) => void;
    zoomAt: (point: Point, zoom: number) => void;
    panBy: (delta: Point) => void;
    fitCamera: (viewport: ViewportSize, bounds: Bounds) => void;
    centerCamera: (viewport: ViewportSize, bounds: Bounds) => void;
    addImage: (id: string, bitmap: ImageBitmap) => void;
  }>((set, get) => ({
    active: 'feed', selections: { feed: null, story: null }, selectedIds: { feed: [], story: [] }, camera: INITIAL_CAMERA, assets: demoAssets, imageBytes: 0,
    reset(assets = demoAssets, imageBytes = 0) {
      const previous = new Set(Object.values(get().assets));
      set({ active: 'feed', selections: { feed: null, story: null }, selectedIds: { feed: [], story: [] }, camera: INITIAL_CAMERA, assets, imageBytes });
      const retained = new Set(Object.values(assets));
      for (const bitmap of previous) if (typeof bitmap !== 'string' && !retained.has(bitmap)) bitmap.close();
    },
    activate(active) { set({ active }); },
    select(board, id, workspace) {
      if (id && !workspace.artboards[board].elements.some((element) => element.id === id)) throw new Error('Seleção inválida para a prancheta.');
      set({ active: board, selections: { ...get().selections, [board]: id }, selectedIds: { ...get().selectedIds, [board]: id ? [id] : [] } });
    },
    toggleSelection(board, id, workspace) {
      if (!workspace.artboards[board].elements.some((element) => element.id === id)) throw new Error('Seleção inválida para a prancheta.');
      const ids = get().selectedIds[board], next = ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
      set({ active: board, selectedIds: { ...get().selectedIds, [board]: next }, selections: { ...get().selections, [board]: next.at(-1) ?? null } });
    },
    clearInvalid(workspace) {
      const current = get().selections;
      const selections = { ...current };
      for (const board of ['feed', 'story'] as const) if (current[board] && !workspace.artboards[board].elements.some((element) => element.id === current[board])) selections[board] = null;
      const selectedIds = { ...get().selectedIds };
      for (const board of ['feed', 'story'] as const) selectedIds[board] = selectedIds[board].filter((id) => workspace.artboards[board].elements.some((element) => element.id === id));
      for (const board of ['feed', 'story'] as const) selections[board] = selectedIds[board].at(-1) ?? null;
      if (JSON.stringify(selections) !== JSON.stringify(current) || JSON.stringify(selectedIds) !== JSON.stringify(get().selectedIds)) set({ selections, selectedIds });
    },
    setCamera(camera) {
      if (![camera.panX, camera.panY].every(Number.isFinite)) throw new Error('Posição da câmera inválida.');
      set({ camera: { ...camera, zoom: clampCameraZoom(camera.zoom) } });
    },
    zoomAt(point, zoom) { set({ camera: zoomCameraAt(get().camera, point, zoom) }); },
    panBy(delta) { set({ camera: panCamera(get().camera, delta) }); },
    fitCamera(viewport, bounds) { set({ camera: fitCamera(viewport, bounds) }); },
    centerCamera(viewport, bounds) { set({ camera: centerCameraOnBounds(viewport, bounds, get().camera.zoom) }); },
    addImage(id, bitmap) {
      if (Object.hasOwn(get().assets, id)) throw new Error('Identificador de imagem já utilizado.');
      const bytes = bitmap.width * bitmap.height * 4;
      if (get().imageBytes + bytes > 128 * 1024 * 1024) throw new Error('Limite de imagens em memória atingido (128 MiB).');
      set({ assets: { ...get().assets, [id]: bitmap }, imageBytes: get().imageBytes + bytes });
    },
  }));
}
export const useWorkspaceUi = createWorkspaceUi();
