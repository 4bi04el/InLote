import { describe, expect, it } from 'vitest';
import { createWorkspaceStore } from '../src/features/editor/workspace-store';
import { boardTemplate, contentFor, contentUsages, migrateWorkspaceV2, parseWorkspace, workspaceSchema } from '../src/domain/workspace';
import { emptyWorkspace as emptyV2, boardTemplate as templateV2 } from '../src/domain/workspace-v2';
import { textFixture, templateFixture } from './fixtures';
import { parseWorkspaceJson, serializeDocument } from '../src/infrastructure/json-document';

const views = (store: ReturnType<typeof createWorkspaceStore>) => ({ feed: boardTemplate(store.getState().document, 'feed'), story: boardTemplate(store.getState().document, 'story') });
const setup = () => { const store = createWorkspaceStore(); const feed = store.getState().addLinked('feed', 'text'); const story = store.getState().document.artboards.story.elements[0].id; return { store, feed, story }; };

describe('Conteúdos e instâncias V3', () => {
  it('adiciona duas instâncias em uma única ação com conteúdo e IDs estáveis distintos', () => {
    const { store, feed, story } = setup(), doc = store.getState().document;
    expect(feed).not.toBe(story); expect(doc.contents).toHaveLength(1); expect(store.getState().past).toHaveLength(1);
    expect(doc.artboards.feed.elements[0]).toMatchObject({ id: feed, boardId: 'feed', contentId: doc.contents[0].id });
    expect(doc.artboards.story.elements[0]).toMatchObject({ id: story, boardId: 'story', contentId: doc.contents[0].id });
    expect(doc.artboards.feed.elements[0]).not.toHaveProperty('content');
    expect(doc.artboards.feed.elements[0]).not.toHaveProperty('binding');
    expect(contentUsages(doc, doc.contents[0].id)).toHaveLength(2);
    expect(parseWorkspaceJson(serializeDocument(doc))).toEqual(doc);
  });
  it.each(['feed', 'story'] as const)('editar conteúdo no %s atualiza a outra prancheta sem alterar instâncias', (board) => {
    const { store, feed, story } = setup(); const before = structuredClone(store.getState().document.artboards);
    const contentId = store.getState().document.contents[0].id;
    store.getState().patch(board, board === 'feed' ? feed : story, { content: 'Promoção especial' });
    expect(views(store).feed.elements[0]).toMatchObject({ content: 'Promoção especial' });
    expect(views(store).story.elements[0]).toMatchObject({ content: 'Promoção especial' });
    expect(store.getState().document.artboards).toEqual(before);
    expect(store.getState().document.contents[0].id).toBe(contentId);
  });
  it('mantém coordenadas, tipografia, visibilidade e camadas independentes', () => {
    const { store, feed, story } = setup();
    store.getState().patch('feed', feed, { x: 80, y: 300, fontFamily: 'Inter', fontSize: 72 });
    store.getState().patch('story', story, { x: 100, y: 180, fontFamily: 'Playfair Display', fontSize: 94, rotation: 12 });
    const other = structuredClone(store.getState().document.artboards.story);
    store.getState().patch('feed', feed, { visible: false, width: 450 });
    store.getState().add('feed', 'rectangle'); store.getState().reorder('feed', feed, 'up');
    expect(store.getState().document.artboards.story).toEqual(other);
    store.getState().patch('story', story, { content: 'Novo lançamento' });
    expect(views(store).feed.elements.find((entry) => entry.id === feed)).toMatchObject({ x: 80, y: 300, fontSize: 72, fontFamily: 'Inter', content: 'Novo lançamento', visible: false });
    expect(views(store).story.elements[0]).toMatchObject({ x: 100, y: 180, fontSize: 94, fontFamily: 'Playfair Display', content: 'Novo lançamento' });
  });
  it('substitui imagem ou logo compartilhado preservando ajuste, recorte e rotação', () => {
    const store = createWorkspaceStore(); const feed = store.getState().addLinked('feed', 'image', 'recurso-a');
    const story = store.getState().document.artboards.story.elements[0].id;
    store.getState().patch('story', story, { fit: 'cover', focalPoint: { x: 0.2, y: 0.8 }, rotation: 30, brandSlot: 'logo' });
    const before = structuredClone(store.getState().document.artboards);
    store.getState().patch('story', story, { assetId: 'recurso-b' });
    expect(views(store).feed.elements[0]).toMatchObject({ assetId: 'recurso-b', fit: 'contain' });
    expect(views(store).story.elements[0]).toMatchObject({ assetId: 'recurso-b', fit: 'cover', focalPoint: { x: 0.2, y: 0.8 }, brandSlot: 'logo' });
    expect(store.getState().document.artboards).toEqual(before);
    store.getState().patch('feed', feed, { assetId: null });
    expect(views(store).feed.elements[0].visible).toBe(false); expect(views(store).story.elements[0].visible).toBe(false);
  });
  it('vincula dois elementos existentes usando o valor da origem sem criar instâncias', () => {
    const store = createWorkspaceStore(); const a = store.getState().add('feed', 'text'), b = store.getState().add('story', 'text');
    store.getState().patch('feed', a, { content: 'Origem' }); store.getState().patch('story', b, { content: 'Destino' });
    store.getState().linkElements('story', b, 'feed', a);
    expect(views(store).story.elements[0]).toMatchObject({ id: b, content: 'Origem' });
    expect(store.getState().document.contents).toHaveLength(1); expect(store.getState().document.artboards.story.elements).toHaveLength(1);
    const before = store.getState();
    const image = store.getState().add('feed', 'image', 'local'); const added = store.getState();
    expect(() => store.getState().linkElements('story', b, 'feed', image)).toThrow(); expect(store.getState()).toBe(added);
    store.getState().undo(); expect(store.getState().document).toEqual(before.document);
  });
  it('cria versão vinculada explicitamente; duplicação comum conserva valor mas é independente', () => {
    const store = createWorkspaceStore(), id = store.getState().add('story', 'text');
    store.getState().patch('story', id, { content: 'Título' }); store.getState().patch('story', id, { y: 1700 });
    const copy = store.getState().createLinkedVersion('story', id);
    expect(contentFor(store.getState().document, store.getState().document.artboards.feed.elements[0])!.id).toBe(store.getState().document.contents[0].id);
    const duplicate = store.getState().duplicate('feed', copy);
    store.getState().patch('feed', copy, { content: 'Compartilhado' });
    expect(views(store).feed.elements.find((entry) => entry.id === duplicate)).toMatchObject({ content: 'Título' });
    expect(views(store).story.elements[0]).toMatchObject({ content: 'Compartilhado' });
    expect(views(store).feed.elements[0].y).toBeLessThan(1440);
  });
  it('desvincula somente uma instância congelando o valor inclusive de campo dinâmico', () => {
    const { store, feed, story } = setup(); const field = store.getState().createField('feed', feed);
    store.getState().updateField(field, { defaultValue: 'Atual' }); const originalContent = store.getState().document.contents[0].id;
    store.getState().unlinkContent('story', story);
    expect(views(store).story.elements[0]).toMatchObject({ content: 'Atual' }); expect(views(store).story.elements[0]).not.toHaveProperty('binding');
    store.getState().updateField(field, { defaultValue: 'Próximo' });
    expect(views(store).feed.elements[0]).toMatchObject({ content: 'Próximo' }); expect(views(store).story.elements[0]).toMatchObject({ content: 'Atual' });
    expect(store.getState().document.contents.some((content) => content.id === originalContent)).toBe(true);
  });
  it('excluir uma instância conserva o conteúdo em uso e undo/redo restaura IDs', () => {
    const { store, feed, story } = setup(), original = store.getState().document;
    store.getState().remove('feed', feed); expect(store.getState().document.contents).toEqual(original.contents);
    expect(views(store).story.elements[0].id).toBe(story);
    store.getState().remove('story', story); expect(store.getState().document.contents).toEqual([]);
    store.getState().undo(); store.getState().undo(); expect(store.getState().document).toEqual(original);
    store.getState().redo(); expect(store.getState().document.artboards.feed.elements).toEqual([]);
  });
  it('desfaz/refaz inclusão, vínculo, desvínculo e edição compartilhada atomicamente', () => {
    const { store, feed, story } = setup(), initial = store.getState().document, origin = store.getState().past[0];
    store.getState().patch('feed', feed, { content: 'A' }); const edited = store.getState().document;
    store.getState().unlinkContent('story', story); const detached = store.getState().document;
    store.getState().linkElements('story', story, 'feed', feed); const linked = store.getState().document;
    for (const expected of [detached, edited, initial, origin]) { store.getState().undo(); expect(store.getState().document).toEqual(expected); }
    for (const expected of [initial, edited, detached, linked]) { store.getState().redo(); expect(store.getState().document).toEqual(expected); }
  });
  it('integra campo como fonte única, mantém IDs e impede escopo exclusivo entre pranchetas', () => {
    const { store, feed, story } = setup(); const field = store.getState().createField('feed', feed), doc = store.getState().document;
    expect(doc.contents[0].source).toEqual({ kind: 'field', fieldId: field }); expect(doc.contents[0].source).not.toHaveProperty('value');
    const before = store.getState(); expect(() => store.getState().updateField(field, { scope: 'feed' })).toThrow(); expect(store.getState()).toBe(before);
    store.getState().patch('story', story, { content: 'Campo atualizado' }); expect(store.getState().document.dynamicFields[0]).toMatchObject({ id: field, defaultValue: 'Campo atualizado' });
    store.getState().link('feed', feed, null); expect(views(store).story.elements[0]).toMatchObject({ content: 'Campo atualizado' }); expect(views(store).story.elements[0]).not.toHaveProperty('binding');
    expect(store.getState().document.dynamicFields[0].id).toBe(field);
  });
  it('impede IDs trocados, referências órfãs, tipos incompatíveis e valores concorrentes', () => {
    const { store, feed } = setup(), original = store.getState();
    for (const patch of [{ contentId: 'outro' }, { boardId: 'story' }, { content: 'A', x: 200 }]) expect(() => store.getState().patch('feed', feed, patch as never)).toThrow();
    expect(store.getState()).toBe(original);
    const doc = original.document;
    expect(() => workspaceSchema.parse({ ...doc, contents: [] })).toThrow();
    expect(() => workspaceSchema.parse({ ...doc, contents: [{ ...doc.contents[0], source: { kind: 'field', fieldId: 'ausente', value: 'A' } }] })).toThrow();
    expect(() => workspaceSchema.parse({ ...doc, contents: [{ ...doc.contents[0], type: 'image' }] })).toThrow();
    expect(() => workspaceSchema.parse({ ...doc, contents: [...doc.contents, { ...doc.contents[0], id: 'sem-uso' }] })).toThrow();
  });
  it('bloqueio protege edição local; receber conteúdo compartilhado não modifica bloqueio', () => {
    const { store, feed, story } = setup(); store.getState().toggleLock('story', story);
    expect(() => store.getState().unlinkContent('story', story)).toThrow(); expect(() => store.getState().patch('story', story, { content: 'X' })).toThrow();
    store.getState().patch('feed', feed, { content: 'Y' }); expect(views(store).story.elements[0]).toMatchObject({ content: 'Y', locked: true });
  });
  it('migra V2 determinísticamente sem tocar entrada: valores fixos e campos compartilhados/exclusivos', () => {
    const legacy = emptyV2(); const text = textFixture();
    legacy.artboards.feed.elements = [{ ...text, id: 'feed-shared', binding: { fieldId: 'shared', target: 'content' } }, { ...text, id: 'fixed', content: 'Fixo' }];
    legacy.artboards.story.elements = [{ ...text, id: 'story-shared', y: 500, fontFamily: 'Lora', binding: { fieldId: 'shared', target: 'content' } }, { ...text, id: 'story-only', binding: { fieldId: 'exclusive', target: 'content' } }];
    legacy.dynamicFields = [{ id: 'shared', key: 'titulo', name: 'Título', dataType: 'text', defaultValue: 'Atual', required: true, scope: 'shared' }, { id: 'exclusive', key: 'exclusivo', name: 'Exclusivo', dataType: 'text', defaultValue: 'Story', required: false, scope: 'story' }];
    const before = structuredClone(legacy), migrated = migrateWorkspaceV2(legacy);
    expect(legacy).toEqual(before); expect(migrated).toEqual(migrateWorkspaceV2(legacy)); expect(parseWorkspace(legacy)).toEqual(migrated);
    expect(migrated.dynamicFields).toEqual(legacy.dynamicFields); expect(migrated.contents).toHaveLength(3);
    for (const board of ['feed', 'story'] as const) expect(boardTemplate(migrated, board)).toEqual(templateV2(legacy, board));
    expect(parseWorkspaceJson(serializeDocument(migrated))).toEqual(migrated);
    expect(() => parseWorkspace({ ...migrated, schemaVersion: 4 })).toThrow();
  });
  it('revincular destino não altera outras instâncias do conteúdo anterior', () => {
    const { store, feed, story } = setup();
    store.getState().patch('feed', feed, { content: 'Anterior' });
    const originalId = store.getState().document.contents[0].id;
    const source = store.getState().add('feed', 'text'); store.getState().patch('feed', source, { content: 'Origem escolhida' });
    store.getState().linkElements('story', story, 'feed', source);
    expect(views(store).feed.elements.find((entry) => entry.id === feed)).toMatchObject({ content: 'Anterior' });
    expect(views(store).story.elements[0]).toMatchObject({ content: 'Origem escolhida' });
    expect(store.getState().document.contents.some((content) => content.id === originalId)).toBe(true);
    store.getState().undo(); expect(views(store).story.elements[0]).toMatchObject({ content: 'Anterior' });
  });
  it('reutiliza forma por cópia explícita independente e rejeita conteúdo compartilhado em formas', () => {
    const store = createWorkspaceStore(), feed = store.getState().add('feed', 'rectangle');
    const story = store.getState().copyDecoration('feed', feed);
    const before = structuredClone(store.getState().document.artboards.story);
    store.getState().patch('feed', feed, { fill: '#ff0000', x: 200 });
    expect(store.getState().document.artboards.story).toEqual(before);
    expect(store.getState().document.artboards.story.elements[0].id).toBe(story);
    expect(store.getState().document.contents).toEqual([]);
    expect(() => store.getState().createLinkedVersion('feed', feed)).toThrow();
  });
  it('rejeita compartilhamento de campo exclusivo atomicamente e permite após escopo explícito', () => {
    const store = createWorkspaceStore(), feed = store.getState().add('feed', 'text'), story = store.getState().add('story', 'text');
    const field = store.getState().createField('feed', feed); store.getState().updateField(field, { scope: 'feed' });
    const before = store.getState();
    expect(() => store.getState().createLinkedVersion('feed', feed)).toThrow();
    expect(() => store.getState().linkElements('story', story, 'feed', feed)).toThrow();
    expect(store.getState()).toBe(before);
    store.getState().updateField(field, { scope: 'shared' }); store.getState().linkElements('story', story, 'feed', feed);
    expect(views(store).story.elements[0]).toMatchObject({ binding: { fieldId: field } });
  });
  it('fundir conteúdos via campo mantém uma única fonte e duplicar congela o valor atual', () => {
    const { store, feed, story } = setup(); const independent = store.getState().add('story', 'text');
    const field = store.getState().createField('story', independent);
    store.getState().updateField(field, { defaultValue: 'Canônico' });
    store.getState().link('feed', feed, field);
    expect(store.getState().document.contents).toHaveLength(1);
    expect(views(store).story.elements.find((entry) => entry.id === story)).toMatchObject({ content: 'Canônico' });
    const duplicate = store.getState().duplicate('feed', feed);
    store.getState().updateField(field, { defaultValue: 'Novo' });
    expect(views(store).feed.elements.find((entry) => entry.id === duplicate)).toMatchObject({ content: 'Canônico' });
    expect(views(store).feed.elements.find((entry) => entry.id === duplicate)).not.toHaveProperty('binding');
  });
  it('editar layout enquanto imagem está vazia não altera sua intenção de visibilidade', () => {
    const store = createWorkspaceStore(), id = store.getState().addLinked('feed', 'image', 'recurso');
    store.getState().patch('feed', id, { assetId: null }); store.getState().patch('feed', id, { x: 120 });
    expect(store.getState().document.artboards.feed.elements[0].visible).toBe(true);
    store.getState().patch('feed', id, { assetId: 'novo' });
    expect(views(store).feed.elements[0].visible).toBe(true); expect(views(store).story.elements[0].visible).toBe(true);
  });
  it('serializa V2 sem reinterpretar e só converte ao chamar o leitor de workspace', () => {
    const legacy = emptyV2(); const json = serializeDocument(legacy);
    expect(JSON.parse(json).schemaVersion).toBe(2); expect(parseWorkspaceJson(json).schemaVersion).toBe(3);
  });
  it('converte V1 preservando imagem/logo e IDs de campo e elemento', () => {
    const v1 = templateFixture(); v1.elements = [{ id: 'logo', type: 'image', name: 'Logo', x: 20, y: 30, width: 100, height: 100, rotation: 0, opacity: 1, locked: false, visible: true, assetId: 'local', brandSlot: 'logo', fit: 'cover', focalPoint: { x: 0.5, y: 0.5 } }];
    const migrated = parseWorkspace(v1); expect(boardTemplate(migrated, 'feed').elements).toEqual(v1.elements);
    expect(migrated.artboards.feed.elements[0]).toMatchObject({ id: 'logo', boardId: 'feed' });
  });
});
