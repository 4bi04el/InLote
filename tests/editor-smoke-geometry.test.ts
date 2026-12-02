import { expect, it } from 'vitest';
import { createWorkspaceStore } from '../src/features/editor/workspace-store';
import { createWorkspaceUi } from '../src/features/editor/workspace-ui';
import { boardTemplate } from '../src/domain/workspace';

it('reproduz a sequência do smoke: mover, redimensionar e editar X da mesma instância Feed', () => {
  const store = createWorkspaceStore(), ui = createWorkspaceUi();
  const id = store.getState().add('feed', 'rectangle'); ui.getState().select('feed', id, store.getState().document);
  const updates: Array<{ x: number; width: number }> = [];
  const unsubscribe = store.subscribe((state) => { const instance = state.document.artboards.feed.elements.find((entry) => entry.id === id)!; updates.push({ x: instance.x, width: instance.width }); });
  store.getState().patch('feed', id, { x: 180, y: 180, width: 320, height: 220, rotation: 0 });
  store.getState().patch('feed', id, { x: 180, y: 180, width: 440, height: 300, rotation: 0 });
  store.getState().patch('feed', id, { x: 100 });
  unsubscribe();
  expect(updates).toEqual([{ x: 180, width: 320 }, { x: 180, width: 440 }, { x: 100, width: 440 }]);
  expect(ui.getState().active).toBe('feed'); expect(ui.getState().selections.feed).toBe(id);
  expect(store.getState().document.artboards.feed.elements[0]).toMatchObject({ id, boardId: 'feed', x: 100, width: 440, height: 300 });
  expect(boardTemplate(store.getState().document, 'feed').elements[0]).toMatchObject({ id, x: 100 });
  expect(store.getState().document.artboards.story.elements).toEqual([]);
});

it('X=100 é limitado a zero quando a caixa ocupa a largura inteira; restaura tamanho antes da posição', () => {
  const store = createWorkspaceStore(), id = store.getState().add('feed', 'rectangle');
  store.getState().patch('feed', id, { width: 1080 }); store.getState().patch('feed', id, { x: 100 });
  expect(store.getState().document.artboards.feed.elements[0]).toMatchObject({ width: 1080, x: 0 });
  store.getState().patch('feed', id, { width: 320, height: 240 }); store.getState().patch('feed', id, { x: 100, y: 150 });
  expect(store.getState().document.artboards.feed.elements[0]).toMatchObject({ id, width: 320, height: 240, x: 100, y: 150 });
});

it('a sequência geométrica em Feed não muda Story nem a identidade do conteúdo compartilhado', () => {
  const store = createWorkspaceStore(), feed = store.getState().addLinked('feed', 'text');
  const doc = store.getState().document, story = structuredClone(doc.artboards.story), contentId = doc.contents[0].id;
  store.getState().patch('feed', feed, { x: 180, y: 180, width: 440, height: 300, rotation: 0 });
  store.getState().patch('feed', feed, { x: 100 });
  expect(store.getState().document.artboards.story).toEqual(story);
  expect(store.getState().document.contents[0].id).toBe(contentId);
  const geometry = structuredClone(store.getState().document.artboards);
  store.getState().patch('feed', feed, { content: 'Título sincronizado' });
  expect(boardTemplate(store.getState().document, 'feed').elements[0]).toMatchObject({ id: feed, content: 'Título sincronizado', x: 100 });
  expect(boardTemplate(store.getState().document, 'story').elements[0]).toMatchObject({ id: story.elements[0].id, content: 'Título sincronizado', x: 80 });
  expect(store.getState().document.artboards).toEqual(geometry);
});
