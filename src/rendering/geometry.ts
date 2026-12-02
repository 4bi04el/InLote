export interface Size { width: number; height: number }
export interface ImagePlacement extends Size { x: number; y: number }

/** Ajuste proporcional; cover é recortado pelo grupo na caixa do elemento. */
export function imagePlacement(source: Size, box: Size, fit: 'contain' | 'cover', focal: { x: number; y: number }): ImagePlacement {
  if (![source.width, source.height, box.width, box.height].every((n) => Number.isFinite(n) && n > 0)) throw new Error('Dimensões de imagem inválidas.');
  if (![focal.x, focal.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) throw new Error('Ponto focal inválido.');
  const ratios = [box.width / source.width, box.height / source.height];
  const scale = fit === 'contain' ? Math.min(...ratios) : Math.max(...ratios);
  const width = source.width * scale;
  const height = source.height * scale;
  return { width, height, x: (box.width - width) * focal.x, y: (box.height - height) * focal.y };
}
export function previewSize(size: Size, zoom: number): Size {
  if (!Number.isFinite(zoom) || zoom < 0.1 || zoom > 2) throw new Error('Zoom deve estar entre 10% e 200%.');
  return { width: size.width * zoom, height: size.height * zoom };
}

/** Impede fontes remotas mesmo se um futuro chamador fornecer um manifesto incorreto. */
export function controlledAssetUrl(source: string, pageUrl: string): string {
  const page = new URL(pageUrl);
  const url = new URL(source, page);
  const localPage = (page.protocol === 'inlote:' && page.hostname === 'app') ||
    (page.protocol === 'http:' && page.hostname === '127.0.0.1' && page.port === '5173');
  if (!localPage || url.protocol !== page.protocol || url.host !== page.host || url.username || url.password ||
      !/^(\/assets\/|\/src\/assets\/)/.test(url.pathname) || !url.pathname.endsWith('.png')) {
    throw new Error('A imagem deve pertencer à biblioteca local controlada.');
  }
  return url.href;
}
