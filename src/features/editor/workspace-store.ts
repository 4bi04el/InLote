import { create } from 'zustand';
import type { Format, VisualElement } from '../../domain/documents';
import { boardTemplate, emptyWorkspace, parseWorkspace, resolveElement, workspaceSchema, contentFor, contentValue, contentUsages, instanceFromVisual, type Workspace, type WorkspaceField, type SharedContent, type VisualInstance } from '../../domain/workspace';
import { constrainGeometry } from '../../domain/element-geometry';
import { alignElements, distributeElements, type AlignAction, type AlignReference } from '../../domain/alignment';
import { createEditorDocument, HISTORY_LIMIT, type ElementPatch, type InsertKind } from './document-store';

export type FieldPatch = Partial<Pick<WorkspaceField, 'key' | 'name' | 'required' | 'scope'>> & { defaultValue?: string | null; maxLength?: number };
interface State {
  document: Workspace; past: Workspace[]; future: Workspace[]; dirty: boolean;
  rename: (name: string) => void;
  load: (document: unknown, clean?: boolean) => void;
  markSaved: (snapshot: Workspace) => void;
  add: (board: Format, kind: InsertKind, assetId?: string) => string;
  addLinked: (board: Format, kind: 'text' | 'image', assetId?: string) => string;
  copyDecoration: (board: Format, id: string) => string;
  createLinkedVersion: (board: Format, id: string) => string;
  linkElements: (board: Format, id: string, sourceBoard: Format, sourceId: string) => void;
  unlinkContent: (board: Format, id: string) => void;
  renameContent: (board: Format, id: string, name: string) => void;
  patch: (board: Format, id: string, patch: ElementPatch) => void;
  transformMany: (board: Format, geometries: Array<{ id: string; x: number; y: number; width: number; height: number; rotation: number }>) => void;
  align: (board: Format, ids: string[], action: AlignAction, reference: AlignReference) => void;
  distribute: (board: Format, ids: string[], axis: 'horizontal' | 'vertical') => void;
  toggleLock: (board: Format, id: string) => void;
  duplicate: (board: Format, id: string) => string;
  remove: (board: Format, id: string) => void;
  reorder: (board: Format, id: string, direction: 'up' | 'down') => void;
  reorderTo: (board: Format, id: string, targetIndex: number) => void;
  setVisibility: (board: Format, id: string, visible: boolean) => void;
  createField: (board: Format, elementId: string) => string;
  link: (board: Format, elementId: string, fieldId: string | null) => void;
  updateField: (fieldId: string, patch: FieldPatch) => void;
  undo: () => void; redo: () => void;
}
export function createWorkspaceStore(initial: unknown = emptyWorkspace()) {
  const origin = parseWorkspace(initial);
  let baseline = JSON.stringify(origin);
  return create<State>((set, get) => {
    function commit(candidate: Workspace) {
      const current = get();
      // Recolher apenas conteúdos sem instâncias. Snapshots e recursos conservam undo.
      const used = new Set(Object.values(candidate.artboards).flatMap((board) => board.elements.flatMap((element) => element.type === 'shape' ? [] : [element.contentId])));
      candidate = { ...candidate, contents: candidate.contents.filter((content) => used.has(content.id)) };
      if (JSON.stringify(candidate) === JSON.stringify(current.document)) return;
      const validated = workspaceSchema.safeParse({ ...candidate, revision: current.document.revision + 1, updatedAt: new Date().toISOString() });
      if (!validated.success) {
        const issue = validated.error.issues[0];
        throw new Error(issue?.code === 'custom' ? issue.message : 'Configuração inválida. Confira nome, chave, tipo e limites informados.');
      }
      set({ document: validated.data, past: [...current.past, current.document].slice(-HISTORY_LIMIT), future: [], dirty: JSON.stringify(validated.data) !== baseline });
    }
    function fixedContent(visual: VisualElement, name = visual.name): SharedContent {
      if (visual.type === 'shape') throw new Error('Formas não possuem conteúdo de dados.');
      return visual.type === 'text' ? { id: crypto.randomUUID(), name, type: 'text', source: { kind: 'fixed', value: visual.content } }
        : { id: crypto.randomUUID(), name, type: 'image', source: { kind: 'fixed', value: visual.assetId } };
    }
    function applyVisuals(current: Workspace, board: Format, visuals: VisualElement[]): Workspace {
      const contents = [...current.contents];
      const elements = visuals.map((visual) => {
        const old = current.artboards[board].elements.find((entry) => entry.id === visual.id);
        if (visual.type === 'shape') return instanceFromVisual(visual, board);
        let contentId = old && old.type !== 'shape' ? old.contentId : undefined;
        if (!contentId) { const content = fixedContent(visual); contents.push(content); contentId = content.id; }
        return instanceFromVisual(visual, board, contentId);
      });
      return { ...current, contents, artboards: { ...current.artboards, [board]: { ...current.artboards[board], elements } } };
    }
    function edited<T>(current: Workspace, board: Format, action: (state: ReturnType<ReturnType<typeof createEditorDocument>['getState']>) => T) {
      const projection = boardTemplate(current, board);
      // Ausência de recurso oculta apenas a renderização, sem perder a intenção de visibilidade.
      projection.elements = projection.elements.map((visual) => ({ ...visual, visible: current.artboards[board].elements.find((entry) => entry.id === visual.id)!.visible }));
      const store = createEditorDocument(projection);
      const result = action(store.getState());
      return { result, candidate: applyVisuals(current, board, store.getState().document.elements) };
    }
    function edit<T>(board: Format, action: (state: ReturnType<ReturnType<typeof createEditorDocument>['getState']>) => T): T {
      const { result, candidate } = edited(get().document, board, action); commit(candidate); return result;
    }
    function find(board: Format, id: string, allowLocked = false): VisualInstance {
      const found = get().document.artboards[board].elements.find((entry) => entry.id === id);
      if (!found) throw new Error('Elemento não encontrado.');
      if (found.locked && !allowLocked) throw new Error('Desbloqueie o elemento para editar.');
      return found;
    }
    function dataElement(board: Format, id: string) {
      const found = find(board, id);
      if (found.type === 'shape') throw new Error('Escolha um texto ou imagem para compartilhar conteúdo.');
      return found;
    }
    function replaceInstance(doc: Workspace, board: Format, updated: VisualInstance): Workspace {
      return { ...doc, artboards: { ...doc.artboards, [board]: { ...doc.artboards[board], elements: doc.artboards[board].elements.map((entry) => entry.id === updated.id ? updated : entry) } } };
    }
    function replaceContent(doc: Workspace, content: SharedContent): Workspace { return { ...doc, contents: doc.contents.map((entry) => entry.id === content.id ? content : entry) }; }
    function copyToOther(doc: Workspace, board: Format, id: string) {
      const other = board === 'feed' ? 'story' : 'feed';
      const source = doc.artboards[board].elements.find((entry) => entry.id === id)!;
      if (source.type === 'shape') throw new Error('Formas são independentes; compartilhe somente texto ou imagem.');
      const content = contentFor(doc, source)!;
      if (content.source.kind === 'field' && doc.dynamicFields.find((field) => content.source.kind === 'field' && field.id === content.source.fieldId)?.scope !== 'shared') throw new Error('Torne o campo disponível em Feed e Story antes de criar uma versão vinculada.');
      const copy = { ...source, id: crypto.randomUUID(), boardId: other, locked: false, ...constrainGeometry(source, doc.artboards[other].canvas) };
      return { copy, candidate: { ...doc, artboards: { ...doc.artboards, [other]: { ...doc.artboards[other], elements: [...doc.artboards[other].elements, copy] } } } as Workspace };
    }
    function bindContent(doc: Workspace, content: SharedContent, fieldId: string | null): Workspace {
      if (fieldId === null) {
        const value = contentValue(content, doc.dynamicFields);
        const fixed = content.type === 'text' ? { ...content, source: { kind: 'fixed' as const, value: value as string } } : { ...content, source: { kind: 'fixed' as const, value } };
        return replaceContent(doc, fixed);
      }
      const field = doc.dynamicFields.find((entry) => entry.id === fieldId);
      if (!field || field.dataType !== content.type) throw new Error('Campo incompatível com o conteúdo.');
      const existing = doc.contents.find((entry) => entry.source.kind === 'field' && entry.source.fieldId === fieldId);
      if (existing && existing.id !== content.id) {
        let next = doc;
        for (const usage of contentUsages(doc, content.id)) {
          const element = doc.artboards[usage.boardId].elements.find((entry) => entry.id === usage.id)!;
          next = replaceInstance(next, usage.boardId, { ...element, contentId: existing.id } as VisualInstance);
        }
        return next;
      }
      return replaceContent(doc, { ...content, source: { kind: 'field', fieldId } });
    }
    return {
      document: origin, past: [], future: [], dirty: false,
      rename(name) { commit({ ...get().document, name }); },
      load(input, clean = true) {
        const document = parseWorkspace(input); baseline = clean ? JSON.stringify(document) : '';
        set({ document, past: [], future: [], dirty: !clean });
      },
      markSaved(snapshot) {
        if (snapshot.id !== get().document.id) throw new Error('O documento ativo mudou durante o salvamento.');
        baseline = JSON.stringify(workspaceSchema.parse(snapshot));
        set({ dirty: JSON.stringify(get().document) !== baseline });
      },
      add(board, kind, assetId) { return edit(board, (state) => {
        const id = state.add(kind, assetId);
        if (kind === 'text') state.patch(id, { fontFamily: 'Inter', fontWeight: 400, fontStyle: 'normal' });
        return id;
      }); },
      addLinked(board, kind, assetId) {
        const added = edited(get().document, board, (state) => {
          const id = state.add(kind, assetId);
          if (kind === 'text') state.patch(id, { fontFamily: 'Inter', fontWeight: 400, fontStyle: 'normal' });
          return id;
        });
        const linked = copyToOther(added.candidate, board, added.result);
        commit(linked.candidate); return added.result;
      },
      copyDecoration(board, id) {
        const source = find(board, id), doc = get().document;
        if (source.type !== 'shape') throw new Error('Use uma versão vinculada para texto ou imagem.');
        const other = board === 'feed' ? 'story' : 'feed';
        const copy = { ...source, id: crypto.randomUUID(), boardId: other as Format, ...constrainGeometry(source, doc.artboards[other].canvas) };
        commit({ ...doc, artboards: { ...doc.artboards, [other]: { ...doc.artboards[other], elements: [...doc.artboards[other].elements, copy] } } });
        return copy.id;
      },
      createLinkedVersion(board, id) { dataElement(board, id); const { copy, candidate } = copyToOther(get().document, board, id); commit(candidate); return copy.id; },
      linkElements(board, id, sourceBoard, sourceId) {
        const target = dataElement(board, id), source = find(sourceBoard, sourceId, true);
        if (source.type === 'shape' || source.type !== target.type) throw new Error('Escolha instâncias do mesmo tipo.');
        // O conteúdo da origem escolhida vence explicitamente; apenas o destino é revinculado.
        commit(replaceInstance(get().document, board, { ...target, contentId: source.contentId }));
      },
      unlinkContent(board, id) {
        const target = dataElement(board, id), doc = get().document;
        const content = fixedContent(resolveElement(target, doc), contentFor(doc, target)!.name);
        commit({ ...replaceInstance(doc, board, { ...target, contentId: content.id }), contents: [...doc.contents, content] });
      },
      renameContent(board, id, name) {
        const target = dataElement(board, id), doc = get().document;
        commit(replaceContent(doc, { ...contentFor(doc, target)!, name }));
      },
      patch(board, id, patch) {
        if (['id', 'type', 'binding', 'contentId', 'boardId', 'locked'].some((key) => Object.hasOwn(patch, key))) throw new Error('Identificadores, vínculos e bloqueio usam ações próprias.');
        const target = find(board, id), key = target.type === 'text' ? 'content' : target.type === 'image' ? 'assetId' : null;
        if (key && Object.hasOwn(patch, key)) {
          if (Object.keys(patch).length !== 1) throw new Error('Edite conteúdo e propriedades visuais em ações separadas.');
          const doc = get().document, content = contentFor(doc, target)!;
          const value = key === 'content' ? patch.content : patch.assetId;
          if (content.source.kind === 'field') get().updateField(content.source.fieldId, { defaultValue: value });
          else commit(replaceContent(doc, { ...content, source: { kind: 'fixed', value } } as SharedContent));
        } else edit(board, (state) => state.patch(id, patch));
      },
      transformMany(board, geometries) {
        if (!geometries.length) return;
        const doc = get().document, current = doc.artboards[board];
        const seen = new Set<string>();
        const replacements = new Map<string, VisualInstance>();
        for (const item of geometries) {
          if (seen.has(item.id)) throw new Error('Seleção geométrica duplicada.'); seen.add(item.id);
          const element = find(board, item.id);
          replacements.set(item.id, { ...element, ...constrainGeometry(item, current.canvas) } as VisualInstance);
        }
        commit({ ...doc, artboards: { ...doc.artboards, [board]: { ...current, elements: current.elements.map((element) => replacements.get(element.id) ?? element) } } });
      },
      align(board, ids, action, reference) {
        const doc = get().document, selected = [...new Set(ids)].map((id) => find(board, id));
        if (!selected.length) return;
        const changes = alignElements(selected, doc.artboards[board].canvas, action, reference);
        get().transformMany(board, changes.map(({ id, geometry }) => ({ id, ...geometry })));
      },
      distribute(board, ids, axis) {
        const doc = get().document, selected = [...new Set(ids)].map((id) => find(board, id));
        const changes = distributeElements(selected, doc.artboards[board].canvas, axis);
        get().transformMany(board, changes.map(({ id, geometry }) => ({ id, ...geometry })));
      },
      toggleLock(board, id) { edit(board, (state) => state.toggleLock(id)); },
      duplicate(board, id) { return edit(board, (state) => state.duplicate(id)); },
      remove(board, id) { edit(board, (state) => state.remove(id)); },
      reorder(board, id, direction) {
        const elements = get().document.artboards[board].elements;
        const index = elements.findIndex((entry) => entry.id === id);
        get().reorderTo(board, id, index + (direction === 'up' ? 1 : -1));
      },
      reorderTo(board, id, targetIndex) {
        const doc = get().document, current = doc.artboards[board], elements = [...current.elements];
        const sourceIndex = elements.findIndex((entry) => entry.id === id);
        if (sourceIndex < 0) throw new Error('Elemento não encontrado.');
        const destination = Math.max(0, Math.min(elements.length - 1, Math.trunc(targetIndex)));
        if (sourceIndex === destination) return;
        const [element] = elements.splice(sourceIndex, 1);
        elements.splice(destination, 0, element);
        commit({ ...doc, artboards: { ...doc.artboards, [board]: { ...current, elements } } });
      },
      setVisibility(board, id, visible) {
        const doc = get().document, current = doc.artboards[board], element = current.elements.find((entry) => entry.id === id);
        if (!element) throw new Error('Elemento não encontrado.');
        if (element.visible === visible) return;
        commit({ ...doc, artboards: { ...doc.artboards, [board]: { ...current, elements: current.elements.map((entry) => entry.id === id ? { ...entry, visible } as VisualInstance : entry) } } });
      },
      createField(board, id) {
        const target = dataElement(board, id), doc = get().document, content = contentFor(doc, target)!;
        if (content.source.kind === 'field') return content.source.fieldId;
        let index = doc.dynamicFields.length + 1;
        while (doc.dynamicFields.some((field) => field.key === `campo_${index}`)) index++;
        const base = { id: crypto.randomUUID(), key: `campo_${index}`, name: `Bloco ${index} — ${target.name}`.slice(0, 200), scope: 'shared' as const, required: false };
        const value = contentValue(content, doc.dynamicFields);
        const field: WorkspaceField = content.type === 'text' ? { ...base, dataType: 'text', defaultValue: value as string } : { ...base, dataType: 'image', defaultValue: value };
        commit(bindContent({ ...doc, dynamicFields: [...doc.dynamicFields, field] }, content, field.id)); return field.id;
      },
      link(board, id, fieldId) {
        const target = dataElement(board, id), doc = get().document;
        commit(bindContent(doc, contentFor(doc, target)!, fieldId));
      },
      updateField(id, patch) {
        if (Object.keys(patch).some((key) => !['key', 'name', 'required', 'scope', 'defaultValue', 'maxLength'].includes(key))) throw new Error('O identificador e o tipo do campo são estáveis.');
        if (!get().document.dynamicFields.some((field) => field.id === id)) throw new Error('Campo não encontrado.');
        commit({ ...get().document, dynamicFields: get().document.dynamicFields.map((field) => field.id === id ? { ...field, ...patch } : field) as WorkspaceField[] });
      },
      undo() { const state = get(), previous = state.past.at(-1); if (previous) set({ document: previous, past: state.past.slice(0, -1), future: [state.document, ...state.future], dirty: JSON.stringify(previous) !== baseline }); },
      redo() { const state = get(), next = state.future[0]; if (next) set({ document: next, past: [...state.past, state.document].slice(-HISTORY_LIMIT), future: state.future.slice(1), dirty: JSON.stringify(next) !== baseline }); },
    };
  });
}
export const useWorkspace = createWorkspaceStore();
