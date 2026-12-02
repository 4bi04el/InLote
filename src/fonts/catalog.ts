import type { VisualElement } from '../domain/documents';

type TextElement = Extract<VisualElement, { type: 'text' }>;
export const FONT_CATALOG = [
  { family: 'Inter', id: 'inter', category: 'Moderna', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Manrope', id: 'manrope', category: 'Moderna', weights: [200, 300, 400, 500, 600, 700, 800], italic: false },
  { family: 'DM Sans', id: 'dm-sans', category: 'Moderna', weights: [100, 200, 300, 400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Playfair Display', id: 'playfair-display', category: 'Elegante', weights: [400, 500, 600, 700, 800, 900], italic: true },
  { family: 'Cormorant Garamond', id: 'cormorant-garamond', category: 'Elegante', weights: [300, 400, 500, 600, 700], italic: true },
  { family: 'Lora', id: 'lora', category: 'Elegante', weights: [400, 500, 600, 700], italic: true },
] as const;
export function fontDefinition(family: string) { return FONT_CATALOG.find((font) => font.family === family); }
export function fontWeightNumber(weight: TextElement['fontWeight']) { return weight === 'normal' ? 400 : weight === 'bold' ? 700 : weight; }
export function fontWeightLabel(weight: number) {
  const names: Record<number, string> = { 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold' };
  return names[weight] ? `${weight} · ${names[weight]}` : String(weight);
}
export function cssFontFamily(family: string) { return fontDefinition(family) ? `${family} Variable` : family; }
export function canvasFontStyle(element: Pick<TextElement, 'fontWeight' | 'fontStyle'>) { return `${element.fontStyle ?? 'normal'} ${fontWeightNumber(element.fontWeight)}`; }
export function fontDescriptor(element: Pick<TextElement, 'fontWeight' | 'fontStyle' | 'fontSize' | 'fontFamily'>) {
  return `${canvasFontStyle(element)} ${element.fontSize}px ${JSON.stringify(cssFontFamily(element.fontFamily))}`;
}
export async function requireFont(element: TextElement) {
  const font = fontDefinition(element.fontFamily);
  const generic = ['sans-serif', 'serif', 'monospace'].includes(element.fontFamily);
  if (!font && !generic) throw new Error(`Fonte não incorporada: ${element.fontFamily}. Escolha uma família da biblioteca.`);
  if (font && (!(font.weights as readonly number[]).includes(fontWeightNumber(element.fontWeight)) || (element.fontStyle === 'italic' && !font.italic))) throw new Error(`Variação de fonte indisponível: ${element.fontFamily}.`);
  let faces: FontFace[];
  try { faces = await document.fonts.load(fontDescriptor(element), element.content || 'InLote'); }
  catch { throw new Error(`Fonte local indisponível: ${element.fontFamily}. A exportação foi bloqueada.`); }
  if (font && (!faces.length || faces.some((face) => {
    const weights = face.weight === 'normal' ? [400] : face.weight === 'bold' ? [700] : face.weight.split(/\s+/).map(Number);
    const weight = fontWeightNumber(element.fontWeight);
    return face.status !== 'loaded' || face.family.replaceAll(/["']/g, '') !== cssFontFamily(element.fontFamily) ||
      face.style !== (element.fontStyle ?? 'normal') || !weights.length || !weights.every(Number.isFinite) ||
      weights[0] > weights.at(-1)! || weight < weights[0] || weight > weights.at(-1)!;
  }))) throw new Error(`Fonte local indisponível: ${element.fontFamily}. A exportação foi bloqueada.`);
}
