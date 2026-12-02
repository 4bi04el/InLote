import { describe, expect, it } from 'vitest';
import { templateFixture, textFixture } from './fixtures';
import { boardTemplate, defaultIssues, emptyWorkspace, migrateTemplateV1, parseWorkspace, workspaceSchema } from '../src/domain/workspace';
import { createWorkspaceStore } from '../src/features/editor/workspace-store';
import { createWorkspaceUi } from '../src/features/editor/workspace-ui';
import { parseWorkspaceJson, serializeDocument } from '../src/infrastructure/json-document';

describe('Template V3 com pranchetas independentes', () => {
  it('contém sempre Feed e Story nas dimensões exatas', () => {
    const document = emptyWorkspace();
    expect(document.artboards.feed.canvas).toMatchObject({ width: 1080, height: 1440 });
    expect(document.artboards.story.canvas).toMatchObject({ width: 1080, height: 1920 });
    expect(() => workspaceSchema.parse({ ...document, artboards: { ...document.artboards, feed: { ...document.artboards.feed, canvas: document.artboards.story.canvas } } })).toThrow();
    expect(() => parseWorkspace({ ...document, schemaVersion: 4 })).toThrow();
  });
  it('adiciona, move, gira, redimensiona e exclui sem tocar a outra prancheta', () => {
    const store = createWorkspaceStore();
    const storyId = store.getState().add('story', 'text');
    store.getState().patch('story', storyId, { x: 250, y: 1600, width: 400, height: 200 });
    const story = structuredClone(store.getState().document.artboards.story);
    const feedId = store.getState().add('feed', 'rectangle');
    store.getState().patch('feed', feedId, { x: 300, y: 400, width: 500, height: 300, rotation: 25 });
    store.getState().add('feed', 'ellipse'); store.getState().reorder('feed', feedId, 'up');
    store.getState().toggleLock('feed', feedId);
    expect(() => store.getState().patch('feed', feedId, { x: 100 })).toThrow();
    store.getState().toggleLock('feed', feedId); store.getState().remove('feed', feedId);
    expect(store.getState().document.artboards.story).toEqual(story);
    expect(() => store.getState().patch('feed', storyId, { x: 100 })).toThrow();
    expect(boardTemplate(store.getState().document, 'feed').canvas.height).toBe(1440);
    expect(boardTemplate(store.getState().document, 'story').canvas.height).toBe(1920);
  });
  it('seleção e câmera compartilhada não alteram o documento nem as seleções de cada prancheta', () => {
    const store = createWorkspaceStore(), ui = createWorkspaceUi();
    const feed = store.getState().add('feed', 'text'), story = store.getState().add('story', 'text');
    const document = store.getState().document, before = JSON.stringify(store.getState());
    const historyBefore = { past: store.getState().past, future: store.getState().future };
    ui.getState().select('feed', feed, document); ui.getState().select('story', story, document);
    ui.getState().zoomAt({ x: 600, y: 400 }, 1);
    ui.getState().panBy({ x: 40, y: 30 });
    expect(ui.getState().selections).toEqual({ feed, story });
    expect(ui.getState().camera.zoom).toBe(1);
    expect(() => ui.getState().select('feed', story, document)).toThrow();
    expect(JSON.stringify(store.getState())).toBe(before);
    expect(store.getState().past).toEqual(historyBefore.past);
    expect(store.getState().future).toEqual(historyBefore.future);
    store.getState().remove('feed', feed); ui.getState().clearInvalid(store.getState().document);
    expect(ui.getState().selections).toEqual({ feed: null, story });
    expect(ui.getState().active).toBe('story');
  });
  it('enquadra a área de trabalho explicitamente sem alterar o documento', () => {
    const ui = createWorkspaceUi();
    ui.getState().fitCamera({ width: 1200, height: 700 }, { x: 0, y: 0, width: 2280, height: 1968 });
    expect(ui.getState().camera.zoom).toBeGreaterThanOrEqual(0.1);
    expect(ui.getState().camera.zoom).toBeLessThanOrEqual(2);
    const fitted = ui.getState().camera;
    ui.getState().zoomAt({ x: 400, y: 350 }, 0.75);
    expect(ui.getState().camera.zoom).toBe(0.75);
    ui.getState().setCamera(fitted);
    expect(ui.getState().camera).toEqual(fitted);
  });
  it('reordena camadas por índice, persiste visibilidade e mantém histórico e pranchetas isolados', () => {
    const store = createWorkspaceStore();
    const feedBack = store.getState().add('feed', 'rectangle');
    const feedFront = store.getState().add('feed', 'ellipse');
    const story = store.getState().add('story', 'text');
    store.getState().toggleLock('feed', feedBack);
    const historyBeforeOrder = store.getState().past.length;
    store.getState().reorderTo('feed', feedBack, 1);
    expect(store.getState().document.artboards.feed.elements.map((element) => element.id)).toEqual([feedFront, feedBack]);
    expect(store.getState().past).toHaveLength(historyBeforeOrder + 1);
    const revisionAfterOrder = store.getState().document.revision, historyAfterOrder = store.getState().past.length;
    store.getState().reorderTo('feed', feedBack, 1);
    expect(store.getState().document.revision).toBe(revisionAfterOrder);
    expect(store.getState().past).toHaveLength(historyAfterOrder);
    expect(store.getState().document.artboards.story.elements.map((element) => element.id)).toEqual([story]);
    store.getState().setVisibility('feed', feedBack, false);
    expect(boardTemplate(store.getState().document, 'feed').elements.find((element) => element.id === feedBack)?.visible).toBe(false);
    expect(store.getState().dirty).toBe(true);
    store.getState().undo();
    expect(store.getState().document.artboards.feed.elements.find((element) => element.id === feedBack)?.visible).toBe(true);
    store.getState().redo();
    expect(store.getState().document.artboards.feed.elements.find((element) => element.id === feedBack)?.visible).toBe(false);
    const reopened = createWorkspaceStore(parseWorkspaceJson(serializeDocument(store.getState().document)));
    expect(reopened.getState().document.artboards.feed.elements.map((element) => element.id)).toEqual([feedFront, feedBack]);
    expect(reopened.getState().document.artboards.feed.elements.find((element) => element.id === feedBack)).toMatchObject({ visible: false, locked: true });
    expect(reopened.getState().document.artboards.story.elements[0].id).toBe(story);
  });
  it('histórico global desfaz ações em ordem, sem replicar elementos entre pranchetas', () => {
    const store = createWorkspaceStore();
    const feed = store.getState().add('feed', 'text'), story = store.getState().add('story', 'text');
    const before = structuredClone(store.getState().document);
    store.getState().patch('feed', feed, { x: 200 });
    store.getState().patch('story', story, { x: 400 });
    store.getState().undo(); expect(store.getState().document.artboards.story).toEqual(before.artboards.story);
    expect(store.getState().document.artboards.feed.elements[0].x).toBe(200);
    store.getState().undo(); expect(store.getState().document.artboards.feed).toEqual(before.artboards.feed);
    store.getState().redo(); store.getState().redo();
    expect(store.getState().document.artboards.story.elements[0]).toMatchObject({ id: story, x: 400 });
  });
  it('converte V1 explicitamente preservando IDs, layout e fonte, sem espelhar conteúdo', () => {
    const legacy = templateFixture(), legacyText = textFixture();
    legacyText.binding = { fieldId: 'title', target: 'content' };
    legacy.elements = [legacyText];
    legacy.dynamicFields = [{ id: 'title', key: 'titulo', name: 'Título', dataType: 'text', defaultValue: 'Anterior', required: false }];
    const migrated = migrateTemplateV1(legacy);
    expect(migrated.schemaVersion).toBe(3); expect(migrated.id).toBe(legacy.id);
    expect(migrated.artboards.feed.elements[0]).toMatchObject({ id: 'element-1', x: 0, y: 0, fontFamily: 'sans-serif', fontWeight: 400, fontStyle: 'normal' });
    expect(migrated.artboards.story.elements).toEqual([]);
    expect(migrated.dynamicFields[0]).toMatchObject({ id: 'title', scope: 'feed' });
    expect(parseWorkspaceJson(JSON.stringify(legacy))).toEqual(migrated);
    expect(parseWorkspaceJson(serializeDocument(migrated))).toEqual(migrated);
  });
});

describe('Definições de campos separadas da representação', () => {
  it('um campo fornece o mesmo conteúdo preservando estilos/geometrias independentes', () => {
    const store = createWorkspaceStore();
    const feed = store.getState().add('feed', 'text'), story = store.getState().add('story', 'text');
    store.getState().patch('story', story, { x: 300, y: 700, fontFamily: 'Lora', fontSize: 70, fontWeight: 600, fontStyle: 'italic' });
    const field = store.getState().createField('feed', feed);
    store.getState().link('story', story, field);
    const geometry = structuredClone(store.getState().document.artboards);
    store.getState().updateField(field, { name: 'Bloco 1 — Título', key: 'titulo_principal', defaultValue: 'Mesmo conteúdo', required: true, maxLength: 30 });
    const document = store.getState().document;
    const feedView = boardTemplate(document, 'feed').elements[0], storyView = boardTemplate(document, 'story').elements[0];
    expect(feedView).toMatchObject({ id: feed, content: 'Mesmo conteúdo', x: 80, fontFamily: 'Inter', fontWeight: 400 });
    expect(storyView).toMatchObject({ id: story, content: 'Mesmo conteúdo', x: 300, y: 700, fontFamily: 'Lora', fontSize: 70, fontWeight: 600, fontStyle: 'italic' });
    expect(document.artboards).toEqual(geometry);
    expect(parseWorkspaceJson(serializeDocument(document))).toEqual(document);
    expect(document.dynamicFields[0].id).toBe(field);
    store.getState().patch('story', story, { content: 'Outro título' });
    expect(boardTemplate(store.getState().document, 'feed').elements[0]).toMatchObject({ content: 'Outro título' });
    store.getState().undo(); expect(store.getState().document.dynamicFields[0].defaultValue).toBe('Mesmo conteúdo');
  });
  it('campos exclusivos não podem ser vinculados à outra prancheta', () => {
    const store = createWorkspaceStore();
    const feed = store.getState().add('feed', 'text'), story = store.getState().add('story', 'text');
    const field = store.getState().createField('feed', feed);
    store.getState().updateField(field, { scope: 'feed' });
    expect(() => store.getState().link('story', story, field)).toThrow();
    expect(boardTemplate(store.getState().document, 'story').dynamicFields).toEqual([]);
    expect(store.getState().document.artboards.story.elements[0].type).toBe('text');
    store.getState().updateField(field, { required: true, defaultValue: '' });
    expect(defaultIssues(store.getState().document, 'feed')).toHaveLength(1);
    expect(defaultIssues(store.getState().document, 'story')).toEqual([]);
  });
  it('rejeita IDs/tipos trocados, chaves duplicadas e limites inválidos atomicamente', () => {
    const store = createWorkspaceStore();
    const id = store.getState().add('feed', 'text'), other = store.getState().add('story', 'text');
    const field = store.getState().createField('feed', id), second = store.getState().createField('story', other);
    const before = store.getState();
    for (const patch of [{ id: 'changed' }, { dataType: 'image' }, { maxLength: 0 }, { maxLength: 2 }, { key: before.document.dynamicFields.find((entry) => entry.id === second)!.key }]) {
      expect(() => store.getState().updateField(field, patch as never)).toThrow();
      expect(store.getState()).toBe(before);
    }
  });
  it('conta caracteres Unicode e mantém o ID ao mudar nome/chave, fixar e revincular', () => {
    const store = createWorkspaceStore(); const element = store.getState().add('feed', 'text');
    store.getState().patch('feed', element, { content: '😀á' });
    const field = store.getState().createField('feed', element);
    store.getState().updateField(field, { maxLength: 2, key: 'titulo', name: 'Título' });
    store.getState().link('feed', element, null);
    expect(boardTemplate(store.getState().document, 'feed').elements[0]).toMatchObject({ id: element, content: '😀á' });
    expect(store.getState().document.artboards.feed.elements[0]).not.toHaveProperty('binding');
    store.getState().link('feed', element, field);
    expect(store.getState().document.dynamicFields[0].id).toBe(field);
    store.getState().undo(); store.getState().redo();
    expect(store.getState().document.dynamicFields[0].id).toBe(field);
    expect(boardTemplate(store.getState().document, 'feed').elements[0]).toMatchObject({ binding: { fieldId: field } });
  });
  it('resolve imagem compartilhada e detecta campo obrigatório sem valor padrão', () => {
    const store = createWorkspaceStore();
    const feed = store.getState().add('feed', 'image', 'demo-landscape'), story = store.getState().add('story', 'image', 'demo-landscape');
    const field = store.getState().createField('feed', feed);
    store.getState().link('story', story, field);
    store.getState().updateField(field, { defaultValue: null, required: true });
    expect(defaultIssues(store.getState().document, 'feed')).toHaveLength(1);
    expect(defaultIssues(store.getState().document, 'story')).toHaveLength(1);
    expect(boardTemplate(store.getState().document, 'feed').elements[0].visible).toBe(false);
    store.getState().updateField(field, { defaultValue: 'demo-landscape' });
    expect(defaultIssues(store.getState().document, 'feed')).toEqual([]);
    expect(boardTemplate(store.getState().document, 'story').elements[0]).toMatchObject({ assetId: 'demo-landscape', visible: true });
  });
});
