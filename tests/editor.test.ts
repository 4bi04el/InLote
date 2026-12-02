import { describe, expect, it } from 'vitest';
import { templateSchema } from '../src/domain/documents';
import { constrainGeometry, geometryBounds } from '../src/domain/element-geometry';
import { blankDocument, createEditorDocument, HISTORY_LIMIT } from '../src/features/editor/document-store';
import { createEditorUi } from '../src/features/editor/ui-store';

function editor() { return createEditorDocument(blankDocument()); }

describe('Editor em memória', () => {
  it.each(['feed', 'story'] as const)('inicia %s com dimensões exatas e sem alterações', (format) => {
    const store = createEditorDocument(blankDocument(format));
    expect(templateSchema.safeParse(store.getState().document).success).toBe(true);
    expect(store.getState().document.canvas).toMatchObject({ width: 1080, height: format === 'feed' ? 1440 : 1920 });
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().document.elements).toEqual([]);
  });
  it('inclui textos, imagens e formas com IDs únicos e schema válido', () => {
    const store = editor(); const ids = [store.getState().add('text'), store.getState().add('rectangle'), store.getState().add('ellipse'), store.getState().add('image', 'demo-landscape')];
    expect(new Set(ids).size).toBe(4);
    expect(store.getState().document.elements.map((element) => element.id)).toEqual(ids);
    expect(templateSchema.safeParse(store.getState().document).success).toBe(true);
    expect(store.getState().dirty).toBe(true);
    expect(() => store.getState().add('image')).toThrow();
  });
  it('seleção e zoom são independentes do documento e do histórico', () => {
    const store = editor(); const ui = createEditorUi(); const id = store.getState().add('text');
    const original = JSON.stringify(store.getState());
    ui.getState().select(id, store.getState().document); ui.getState().setZoom(1);
    expect(ui.getState().selectedId).toBe(id);
    expect(ui.getState().zoom).toBe(1);
    expect(JSON.stringify(store.getState())).toBe(original);
    expect(() => ui.getState().select('missing', store.getState().document)).toThrow();
    expect(() => ui.getState().setZoom(0)).toThrow();
    ui.getState().select(null, store.getState().document);
    expect(ui.getState().selectedId).toBeNull();
  });
  it('move e redimensiona sem alterar ID ou mutar snapshots anteriores', () => {
    const store = editor(); const id = store.getState().add('rectangle');
    const original = store.getState().document;
    store.getState().patch(id, { x: 200, y: 300, width: 400, height: 240, rotation: 15 });
    expect(store.getState().document.elements[0]).toMatchObject({ id, x: 200, y: 300, width: 400, height: 240, rotation: 15 });
    expect(original.elements[0]).toMatchObject({ x: 80, y: 80, width: 320, height: 220, rotation: 0 });
    store.getState().undo(); expect(store.getState().document).toEqual(original);
    store.getState().redo(); expect(store.getState().document.elements[0].id).toBe(id);
  });
  it('contém posições e caixas rotacionadas nas dimensões conhecidas', () => {
    for (const rotation of [0, 45, 90, 180, 270, -30]) {
      const geometry = constrainGeometry({ x: -999, y: 99999, width: 2000, height: 3000, rotation }, { width: 1080, height: 1440 });
      const bounds = geometryBounds(geometry);
      expect(geometry.x + bounds.minX).toBeGreaterThanOrEqual(-1e-8);
      expect(geometry.y + bounds.minY).toBeGreaterThanOrEqual(-1e-8);
      expect(geometry.x + bounds.maxX).toBeLessThanOrEqual(1080 + 1e-8);
      expect(geometry.y + bounds.maxY).toBeLessThanOrEqual(1440 + 1e-8);
    }
  });
  it('valida geometria e limita o tamanho mínimo de uma caixa', () => {
    expect(constrainGeometry({ x: 0, y: 0, width: 1, height: 1, rotation: 0 }, { width: 1080, height: 1440 })).toMatchObject({ width: 16, height: 16 });
    expect(() => constrainGeometry({ x: NaN, y: 0, width: 1, height: 1, rotation: 0 }, { width: 1080, height: 1440 })).toThrow();
  });
  it('edita propriedades de texto e preserva dados dinâmicos', () => {
    const initial = blankDocument(); const store = createEditorDocument(initial); const id = store.getState().add('text');
    const withBinding = structuredClone(store.getState().document);
    withBinding.dynamicFields = [{ id: 'title-field', key: 'titulo', name: 'Título', dataType: 'text', defaultValue: '', required: false }];
    const element = withBinding.elements[0];
    if (element.type !== 'text') throw new Error('fixture');
    element.binding = { fieldId: 'title-field', target: 'content' };
    const linked = createEditorDocument(withBinding);
    linked.getState().patch(id, { content: 'Novo texto', fontFamily: 'serif', fontSize: 56, color: '#ff0000', align: 'center', fontWeight: 'bold' });
    expect(linked.getState().document.elements[0]).toMatchObject({ id, content: 'Novo texto', fontFamily: 'serif', fontSize: 56, color: '#ff0000', align: 'center', fontWeight: 'bold', binding: { fieldId: 'title-field' } });
    expect(linked.getState().document.dynamicFields).toEqual(withBinding.dynamicFields);
    const copy = linked.getState().duplicate(id);
    expect(linked.getState().document.elements.find((entry) => entry.id === copy)).toMatchObject({ binding: { fieldId: 'title-field', target: 'content' } });
  });
  it('rejeita propriedades inválidas sem criar histórico ou alterar o documento', () => {
    const store = editor(); const id = store.getState().add('text'); const before = store.getState();
    for (const patch of [{ opacity: 2 }, { width: -1 }, { fontSize: NaN }, { fill: '#ffffff' }, { id: 'changed' }, { type: 'image' }, { binding: undefined }, { locked: true }]) {
      expect(() => store.getState().patch(id, patch as never)).toThrow();
      expect(store.getState()).toBe(before);
    }
  });
  it('operações sem mudança não criam histórico', () => {
    const store = editor(); const id = store.getState().add('rectangle'); const before = store.getState();
    store.getState().patch(id, { x: 80 }); store.getState().setFormat('feed'); store.getState().reorder(id, 'up');
    expect(store.getState()).toBe(before);
  });
  it('bloqueia edição, exclusão, duplicação e mudança de ordem até desbloquear', () => {
    const store = editor(); const id = store.getState().add('rectangle');
    store.getState().toggleLock(id);
    for (const action of [() => store.getState().patch(id, { x: 300 }), () => store.getState().remove(id), () => store.getState().duplicate(id), () => store.getState().reorder(id, 'up')]) expect(action).toThrow('Desbloqueie');
    store.getState().toggleLock(id); store.getState().patch(id, { x: 300 });
    expect(store.getState().document.elements[0].x).toBe(300);
    store.getState().undo(); expect(store.getState().document.elements[0].x).toBe(80);
    store.getState().undo(); expect(store.getState().document.elements[0].locked).toBe(true);
  });
  it('duplica com novo ID, preserva o original e desfaz/refaz o mesmo ID da cópia', () => {
    const store = editor(); const id = store.getState().add('rectangle');
    const copy = store.getState().duplicate(id);
    expect(copy).not.toBe(id);
    expect(store.getState().document.elements[1]).toMatchObject({ id: copy, x: 104, y: 104 });
    store.getState().undo(); expect(store.getState().document.elements.map((element) => element.id)).toEqual([id]);
    store.getState().redo(); expect(store.getState().document.elements.map((element) => element.id)).toEqual([id, copy]);
  });
  it('remove e restaura o elemento com seu identificador original', () => {
    const store = editor(); const id = store.getState().add('text'); const before = store.getState().document;
    store.getState().remove(id); expect(store.getState().document.elements).toEqual([]);
    store.getState().undo(); expect(store.getState().document).toEqual(before);
    store.getState().redo(); expect(store.getState().document.elements).toEqual([]);
  });
  it('altera ordem das camadas sem alterar os elementos ou IDs', () => {
    const store = editor(); const a = store.getState().add('text'), b = store.getState().add('ellipse'), c = store.getState().add('rectangle');
    store.getState().reorder(a, 'up'); expect(store.getState().document.elements.map((element) => element.id)).toEqual([b, a, c]);
    store.getState().reorder(c, 'down'); expect(store.getState().document.elements.map((element) => element.id)).toEqual([b, c, a]);
    store.getState().undo(); expect(store.getState().document.elements.map((element) => element.id)).toEqual([b, a, c]);
  });
  it('desfazer até a origem limpa dirty e refazer restaura as alterações', () => {
    const store = editor(); const initial = store.getState().document;
    store.getState().add('text'); store.getState().undo();
    expect(store.getState().dirty).toBe(false); expect(store.getState().document).toEqual(initial);
    store.getState().redo(); expect(store.getState().dirty).toBe(true);
    store.getState().undo(); store.getState().add('ellipse');
    expect(store.getState().future).toEqual([]);
  });
  it('limita histórico sem limitar o documento e descarta redo após nova edição', () => {
    const store = editor(); const id = store.getState().add('text');
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) store.getState().patch(id, { name: `Título ${i}` });
    expect(store.getState().past).toHaveLength(HISTORY_LIMIT);
    expect(store.getState().document.elements[0].id).toBe(id);
    store.getState().undo(); store.getState().patch(id, { name: 'Outra edição' });
    expect(store.getState().future).toEqual([]);
  });
  it('troca Feed/Story sem trocar IDs e permite desfazer a troca', () => {
    const store = createEditorDocument(blankDocument('story')); const id = store.getState().add('rectangle');
    store.getState().patch(id, { y: 1600 });
    const before = store.getState().document;
    store.getState().setFormat('feed');
    expect(store.getState().document.canvas.height).toBe(1440);
    expect(store.getState().document.elements[0].y + store.getState().document.elements[0].height).toBeLessThanOrEqual(1440);
    expect(store.getState().document.elements[0].id).toBe(id);
    store.getState().undo(); expect(store.getState().document).toEqual(before);
  });
  it('mantém recursos fora do documento e limita a memória sem substituir IDs existentes', () => {
    const ui = createEditorUi();
    const bitmap = { width: 4096, height: 4096 } as ImageBitmap;
    ui.getState().addImage('local-one', bitmap);
    ui.getState().addImage('local-two', bitmap);
    expect(ui.getState().imageBytes).toBe(128 * 1024 * 1024);
    expect(() => ui.getState().addImage('local-three', bitmap)).toThrow('Limite de imagens');
    expect(() => ui.getState().addImage('local-one', bitmap)).toThrow('já utilizado');
    expect(ui.getState().assets['local-one']).toBe(bitmap);
    expect(ui.getState().assets['local-three']).toBeUndefined();
  });
});
