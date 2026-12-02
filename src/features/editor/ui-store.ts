import { create } from 'zustand';
import type { Template } from '../../domain/documents';
import { previewSize } from '../../rendering/geometry';
import type { AssetManifest } from '../../rendering/assets';
import { demoAssets } from '../render-demo/compositions';

export function createEditorUi() {
  return create<{
    selectedId: string | null; zoom: number; assets: AssetManifest; imageBytes: number;
    select: (id: string | null, document: Template) => void;
    setZoom: (zoom: number) => void;
    addImage: (id: string, bitmap: ImageBitmap) => void;
  }>((set, get) => ({
    selectedId: null, zoom: 0.3, assets: demoAssets, imageBytes: 0,
    select(id, document) {
      if (id && !document.elements.some((element) => element.id === id)) throw new Error('Seleção inválida.');
      set({ selectedId: id });
    },
    setZoom(zoom) { previewSize({ width: 1080, height: 1440 }, zoom); set({ zoom }); },
    addImage(id, bitmap) {
      if (Object.hasOwn(get().assets, id)) throw new Error('Identificador de imagem já utilizado.');
      const bytes = bitmap.width * bitmap.height * 4;
      if (get().imageBytes + bytes > 128 * 1024 * 1024) throw new Error('Limite de imagens em memória atingido (128 MiB).');
      set({ assets: { ...get().assets, [id]: bitmap }, imageBytes: get().imageBytes + bytes });
    },
  }));
}
export const useEditorUi = createEditorUi();
