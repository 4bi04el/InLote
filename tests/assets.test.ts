import { afterEach, expect, it, vi } from 'vitest';
import { loadCompositionAssets } from '../src/rendering/assets';
import { demoComposition } from '../src/features/render-demo/compositions';

const decode = vi.fn();
function environment() {
  const instances: { src: string }[] = [];
  class LocalImage {
    src = '';
    naturalWidth = 800;
    naturalHeight = 480;
    decode = decode;
    constructor() { instances.push(this); }
  }
  const loadFont = vi.fn().mockResolvedValue([]);
  vi.stubGlobal('Image', LocalImage);
  vi.stubGlobal('window', { location: { href: 'inlote://app/index.html' } });
  vi.stubGlobal('document', { fonts: { load: loadFont, ready: Promise.resolve() } });
  decode.mockResolvedValue(undefined);
  return { instances, loadFont };
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

it('aguarda decode e fontes antes de disponibilizar recursos locais', async () => {
  const { instances, loadFont } = environment();
  let complete!: () => void;
  decode.mockReturnValue(new Promise<void>((resolve) => { complete = resolve; }));
  let loaded = false;
  const pending = loadCompositionAssets(demoComposition('feed'), { 'demo-landscape': 'inlote://app/assets/demo.png' })
    .then((images) => { loaded = true; return images; });
  await Promise.resolve();
  expect(loaded).toBe(false);
  complete();
  const images = await pending;
  expect(images.get('demo-landscape')).toBe(instances[0]);
  expect(instances[0].src).toBe('inlote://app/assets/demo.png');
  expect(loadFont).toHaveBeenCalledTimes(4);
});

it('rejeita arquivo ausente, URL remota e falha de decodificação', async () => {
  const { instances } = environment();
  const template = demoComposition('feed');
  await expect(loadCompositionAssets(template, {})).rejects.toThrow('Imagem local ausente');
  await expect(loadCompositionAssets(template, { 'demo-landscape': 'https://example.com/image.png' })).rejects.toThrow('biblioteca local');
  expect(instances.every((image) => image.src === '')).toBe(true);
  decode.mockRejectedValue(new Error('bad PNG'));
  await expect(loadCompositionAssets(template, { 'demo-landscape': 'inlote://app/assets/demo.png' })).rejects.toThrow('Não foi possível carregar');
});

it('elementos invisíveis não exigem carregar a imagem e referências repetidas são deduplicadas', async () => {
  environment();
  const template = demoComposition('feed');
  const image = template.elements.find((element) => element.type === 'image')!;
  template.elements.push({ ...image, id: 'second-image' });
  await loadCompositionAssets(template, { 'demo-landscape': 'inlote://app/assets/demo.png' });
  expect(decode).toHaveBeenCalledTimes(1);
  template.elements = template.elements.map((element) => ({ ...element, visible: false }));
  const result = await loadCompositionAssets(template, {});
  expect(result.size).toBe(0);
  expect(decode).toHaveBeenCalledTimes(1);
});

it('aceita bitmap da sessão sem URL e rejeita objetos que imitam uma imagem', async () => {
  const { instances } = environment();
  class Bitmap { width = 800; height = 480; }
  vi.stubGlobal('ImageBitmap', Bitmap);
  const image = new Bitmap();
  const template = demoComposition('feed');
  const loaded = await loadCompositionAssets(template, { 'demo-landscape': image as ImageBitmap });
  expect(loaded.get('demo-landscape')).toBe(image);
  expect(instances).toHaveLength(0);
  expect(decode).not.toHaveBeenCalled();
  await expect(loadCompositionAssets(template, { 'demo-landscape': { width: 800, height: 480 } as ImageBitmap })).rejects.toThrow('Imagem em memória inválida');
});
