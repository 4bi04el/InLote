import { describe, expect, it } from 'vitest';
import { distributeElements, smartSnap, visualBounds } from '../src/domain/alignment';
import { createWorkspaceStore } from '../src/features/editor/workspace-store';
import { createWorkspaceUi } from '../src/features/editor/workspace-ui';
import { canvasFor } from '../src/rendering/formats';
import { parseWorkspace } from '../src/domain/workspace';

describe('Alinhamento e precisão geométrica', () => {
  it.each(['feed', 'story'] as const)('alinha à prancheta %s em coordenadas nativas e considera rotação', (board) => {
    const store = createWorkspaceStore(), a = store.getState().add(board, 'rectangle'), b = store.getState().add(board, 'ellipse');
    store.getState().patch(board, a, { x: 300, y: 400, width: 120, height: 80, rotation: 30 });
    store.getState().patch(board, b, { x: 600, y: 700, width: 100, height: 120 });
    store.getState().align(board, [a, b], 'centerX', 'artboard');
    const doc = store.getState().document, canvas = doc.artboards[board].canvas;
    for (const element of doc.artboards[board].elements) {
      const bounds = visualBounds(element);
      expect((bounds.left + bounds.right) / 2).toBeCloseTo(canvas.width / 2, 6);
    }
    expect(store.getState().past).toHaveLength(5);
  });
  it.each(['feed', 'story'] as const)('suporta as seis referências de alinhamento em %s', (board) => {
    for (const [action, expected] of [['left', 0], ['centerX', 540], ['right', 1080], ['top', 0], ['centerY', canvasFor(board).height / 2], ['bottom', canvasFor(board).height]] as const) {
      const store = createWorkspaceStore(), id = store.getState().add(board, 'rectangle');
      store.getState().patch(board, id, { x: 350, y: 420, width: 200, height: 100, rotation: 0 });
      store.getState().align(board, [id], action, 'artboard');
      const bounds = visualBounds(store.getState().document.artboards[board].elements[0]);
      if (action === 'left') expect(bounds.left).toBeCloseTo(expected);
      if (action === 'centerX') expect((bounds.left + bounds.right) / 2).toBeCloseTo(expected);
      if (action === 'right') expect(bounds.right).toBeCloseTo(expected);
      if (action === 'top') expect(bounds.top).toBeCloseTo(expected);
      if (action === 'centerY') expect((bounds.top + bounds.bottom) / 2).toBeCloseTo(expected);
      if (action === 'bottom') expect(bounds.bottom).toBeCloseTo(expected);
    }
  });
  it('alinha seleção, distribui uniformemente e registra uma única operação', () => {
    const store = createWorkspaceStore(), ids = [0, 1, 2].map(() => store.getState().add('feed', 'rectangle'));
    store.getState().patch('feed', ids[0], { x: 50, width: 100 });
    store.getState().patch('feed', ids[1], { x: 380, width: 100 });
    store.getState().patch('feed', ids[2], { x: 800, width: 100 });
    const pastLength = store.getState().past.length;
    store.getState().distribute('feed', ids, 'horizontal');
    expect(store.getState().past).toHaveLength(pastLength + 1);
    const xs = store.getState().document.artboards.feed.elements.map((e) => e.x);
    expect(xs[1] - (xs[0] + 100)).toBeCloseTo(xs[2] - (xs[1] + 100), 6);
    const after = store.getState().document;
    store.getState().undo(); expect(store.getState().document.artboards.feed.elements.map((e) => e.x)).toEqual([50, 380, 800]);
    store.getState().redo(); expect(store.getState().document).toEqual(after);
  });
  it('recusa distribuição insuficiente ou impossível sem mutar estado', () => {
    const store = createWorkspaceStore(), ids = [0, 1].map(() => store.getState().add('feed', 'rectangle'));
    const before = store.getState(); expect(() => store.getState().distribute('feed', ids, 'horizontal')).toThrow(); expect(store.getState()).toBe(before);
    expect(() => distributeElements([{ id: 'a', x: 0, y: 0, width: 100, height: 100, rotation: 0 }, { id: 'b', x: 50, y: 0, width: 100, height: 100, rotation: 0 }, { id: 'c', x: 70, y: 0, width: 100, height: 100, rotation: 0 }], canvasFor('feed'), 'horizontal')).toThrow();
  });
  it('produz guias e aplica o mesmo snap dentro da tolerância em pixels de tela para vários zooms', () => {
    const element = { id: 'a', x: 1, y: 200, width: 100, height: 50, rotation: 0 }, canvas = canvasFor('feed');
    for (const zoom of [0.25, 0.5, 1]) {
      const result = smartSnap(element, [], canvas, zoom, true);
      expect(result.geometry.x).toBe(0); expect(result.guides.some((guide) => guide.axis === 'x' && guide.position === 0)).toBe(true);
    }
    const previewOnly = smartSnap(element, [], canvas, 1, false); expect(previewOnly.geometry.x).toBe(1); expect(previewOnly.guides.length).toBeGreaterThan(0);
  });
  it('não altera geometria na outra prancheta, mesmo com conteúdo compartilhado', () => {
    const store = createWorkspaceStore(), feed = store.getState().addLinked('feed', 'text'), story = store.getState().document.artboards.story.elements[0].id;
    store.getState().patch('feed', feed, { x: 100, y: 300 }); store.getState().patch('story', story, { x: 200, y: 500 });
    const storyBefore = structuredClone(store.getState().document.artboards.story);
    store.getState().align('feed', [feed], 'left', 'artboard');
    expect(store.getState().document.artboards.story).toEqual(storyBefore);
  });
  it('seleciona com Shift somente dentro da prancheta ativa e persiste posições alinhadas', () => {
    const store = createWorkspaceStore(), ui = createWorkspaceUi(), a = store.getState().add('feed', 'rectangle'), b = store.getState().add('feed', 'ellipse');
    ui.getState().select('feed', a, store.getState().document); ui.getState().toggleSelection('feed', b, store.getState().document);
    expect(ui.getState().selectedIds.feed).toEqual([a, b]); expect(ui.getState().selectedIds.story).toEqual([]);
    store.getState().align('feed', ui.getState().selectedIds.feed, 'right', 'artboard');
    const reopened = parseWorkspace(JSON.parse(JSON.stringify(store.getState().document)));
    expect(reopened.artboards.feed.elements.map((element) => element.x)).toEqual(store.getState().document.artboards.feed.elements.map((element) => element.x));
    expect(reopened.artboards.story.elements).toEqual([]);
  });
});
