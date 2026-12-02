import type { Template, VisualElement } from '../domain/documents';
import { controlledAssetUrl } from './geometry';
import { requireFont } from '../fonts/catalog';

export type AssetManifest = Readonly<Record<string, string | ImageBitmap>>;
export type LoadedAssets = ReadonlyMap<string, HTMLImageElement | ImageBitmap>;

export async function loadCompositionAssets(template: Template, manifest: AssetManifest): Promise<LoadedAssets> {
  const ids = [...new Set(template.elements.flatMap((element) => element.type === 'image' && element.visible ? [element.assetId] : []))];
  const pairs = await Promise.all(ids.map(async (id) => {
    if (!id || !Object.hasOwn(manifest, id)) throw new Error('Imagem local ausente na composição.');
    const source = manifest[id];
    if (typeof source !== 'string') {
      if (typeof ImageBitmap === 'undefined' || !(source instanceof ImageBitmap) || !source.width || !source.height) throw new Error('Imagem em memória inválida.');
      return [id, source] as const;
    }
    const image = new Image();
    image.src = controlledAssetUrl(source, window.location.href);
    try { await image.decode(); } catch { throw new Error('Não foi possível carregar a imagem local.'); }
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Imagem local sem dimensões.');
    return [id, image] as const;
  }));
  const texts = template.elements.filter((element): element is Extract<VisualElement, { type: 'text' }> => element.type === 'text' && element.visible);
  await Promise.all(texts.map(requireFont));
  await document.fonts.ready;
  return new Map<string, HTMLImageElement | ImageBitmap>(pairs);
}
