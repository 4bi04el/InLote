import { describe, expect, it } from 'vitest';
import { brandSchema, dynamicFieldSchema, formatSchema, templateSchema, visualElementSchema } from '../src/domain/documents';
import { canvasFor } from '../src/rendering/formats';
import { parseBrandJson, parseTemplateJson, serializeDocument } from '../src/infrastructure/json-document';
import { brandFixture, templateFixture, textFixture } from './fixtures';

describe('Formatos e documentos', () => {
  it.each([['feed', 1440], ['story', 1920]] as const)('%s preserva dimensões exatas', (format, height) => {
    const template = { ...templateFixture(), format, canvas: canvasFor(format) };
    expect(templateSchema.parse(template).canvas).toEqual({ width: 1080, height, background: '#ffffff' });
  });
  it('rejeita formatos desconhecidos e dimensão incompatível', () => {
    expect(formatSchema.safeParse('square').success).toBe(false);
    expect(templateSchema.safeParse({ ...templateFixture(), canvas: canvasFor('story') }).success).toBe(false);
    expect(templateSchema.safeParse({ ...templateFixture(), canvas: { ...canvasFor('feed'), width: 720 } }).success).toBe(false);
  });
  it('rejeita versões futuras, propriedades desconhecidas e JSON inválido', () => {
    expect(templateSchema.safeParse({ ...templateFixture(), schemaVersion: 2 }).success).toBe(false);
    expect(templateSchema.safeParse({ ...templateFixture(), surprise: true }).success).toBe(false);
    expect(() => parseTemplateJson('{')).toThrow();
  });
  it('preserva templates e marcas no round-trip JSON', () => {
    expect(parseTemplateJson(serializeDocument(templateFixture()))).toEqual(templateFixture());
    expect(parseBrandJson(serializeDocument(brandFixture()))).toEqual(brandFixture());
    expect(brandSchema.safeParse(templateFixture()).success).toBe(false);
  });
  it('valida integridade dos vínculos e aceita reutilizar um campo', () => {
    const template = templateFixture();
    template.dynamicFields = [{ id: 'title', key: 'titulo', name: 'Título', dataType: 'text', defaultValue: 'Padrão', required: true }];
    template.elements = [{ ...textFixture(), binding: { fieldId: 'title', target: 'content' } }];
    expect(templateSchema.safeParse(template).success).toBe(true);
    template.elements.push({ ...template.elements[0], id: 'element-2' });
    expect(templateSchema.safeParse(template).success).toBe(true);
    template.dynamicFields[0] = { ...template.dynamicFields[0], dataType: 'image', defaultValue: null };
    expect(templateSchema.safeParse(template).success).toBe(false);
    template.dynamicFields = [];
    expect(templateSchema.safeParse(template).success).toBe(false);
  });
  it('rejeita identificadores e chaves duplicados', () => {
    const template = templateFixture();
    template.elements = [textFixture(), textFixture()];
    expect(templateSchema.safeParse(template).success).toBe(false);
    template.elements = [];
    const field = { id: 'title', key: 'titulo', name: 'Título', dataType: 'text' as const, defaultValue: '', required: false };
    template.dynamicFields = [field, { ...field, id: 'other' }];
    expect(templateSchema.safeParse(template).success).toBe(false);
    template.dynamicFields = [field, { ...field, key: 'outro' }];
    expect(templateSchema.safeParse(template).success).toBe(false);
  });
  it('valida tipos e geometria dos elementos', () => {
    expect(visualElementSchema.safeParse(textFixture()).success).toBe(true);
    for (const patch of [{ width: -1 }, { opacity: 2 }, { x: Infinity }, { type: 'script' }, { color: 'url(x)' }]) {
      expect(visualElementSchema.safeParse({ ...textFixture(), ...patch }).success).toBe(false);
    }
    const template = { ...templateFixture(), elements: [{ ...textFixture(), minFontSize: 100 }] };
    expect(templateSchema.safeParse(template).success).toBe(false);
  });
  it('não aceita número como valor padrão textual nem URL como campo extra', () => {
    expect(dynamicFieldSchema.safeParse({ id: 'a', key: 'a', name: 'A', dataType: 'text', defaultValue: 30, required: false }).success).toBe(false);
    expect(brandSchema.safeParse({ ...brandFixture(), remoteUrl: 'https://example.com' }).success).toBe(false);
  });
});
