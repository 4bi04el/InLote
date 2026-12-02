import { afterEach, describe, expect, it, vi } from 'vitest';
import { FONT_CATALOG, canvasFontStyle, cssFontFamily, requireFont } from '../src/fonts/catalog';
import { textFixture } from './fixtures';

afterEach(() => vi.unstubAllGlobals());
describe('Biblioteca offline de fontes', () => {
  it('declara as seis famílias e suas variações reais', () => {
    expect(FONT_CATALOG.map((font) => font.family)).toEqual(['Inter', 'Manrope', 'DM Sans', 'Playfair Display', 'Cormorant Garamond', 'Lora']);
    expect(FONT_CATALOG.filter((font) => font.category === 'Elegante').every((font) => font.italic)).toBe(true);
    expect(FONT_CATALOG.find((font) => font.family === 'Manrope')!.italic).toBe(false);
    expect(canvasFontStyle({ fontWeight: 600, fontStyle: 'italic' })).toBe('italic 600');
    expect(cssFontFamily('Lora')).toBe('Lora Variable');
  });
  it.each(FONT_CATALOG)('aguarda a família incorporada $family sem aceitar fallback', async (font) => {
    const load = vi.fn().mockResolvedValue([{ family: `${font.family} Variable`, status: 'loaded', style: 'normal', weight: `${font.weights[0]} ${font.weights.at(-1)}` }]);
    vi.stubGlobal('document', { fonts: { load } });
    await requireFont({ ...textFixture(), fontFamily: font.family, fontWeight: 400, fontStyle: 'normal' });
    expect(load).toHaveBeenCalledWith(`normal 400 40px "${font.family} Variable"`, 'Olá');
  });
  it('não substitui família ausente, face não carregada ou itálico sintético', async () => {
    const load = vi.fn().mockResolvedValue([]);
    vi.stubGlobal('document', { fonts: { load } });
    await expect(requireFont({ ...textFixture(), fontFamily: 'Fonte ausente' })).rejects.toThrow('Fonte não incorporada');
    await expect(requireFont({ ...textFixture(), fontFamily: 'Inter' })).rejects.toThrow('Fonte local indisponível');
    await expect(requireFont({ ...textFixture(), fontFamily: 'Manrope', fontStyle: 'italic' })).rejects.toThrow('Variação de fonte indisponível');
    load.mockResolvedValue([{ family: 'Lora Variable', status: 'loaded', style: 'normal', weight: '400 700' }]);
    await expect(requireFont({ ...textFixture(), fontFamily: 'Lora', fontStyle: 'italic' })).rejects.toThrow('Fonte local indisponível');
    load.mockResolvedValue([{ family: 'Outra família', status: 'loaded', style: 'normal', weight: '400 900' }]);
    await expect(requireFont({ ...textFixture(), fontFamily: 'Lora' })).rejects.toThrow('Fonte local indisponível');
  });
  it.each(['inválido', '700 400'])('rejeita intervalo de peso inválido: %s', async (weight) => {
    vi.stubGlobal('document', { fonts: { load: vi.fn().mockResolvedValue([{ family: 'Lora Variable', status: 'loaded', style: 'normal', weight }]) } });
    await expect(requireFont({ ...textFixture(), fontFamily: 'Lora' })).rejects.toThrow('Fonte local indisponível');
  });
});
