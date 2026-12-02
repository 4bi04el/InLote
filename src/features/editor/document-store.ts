import { create } from 'zustand';
import { templateSchema, type Template, type Format, type VisualElement } from '../../domain/documents';
import { constrainGeometry } from '../../domain/element-geometry';
import { canvasFor } from '../../rendering/formats';

type TextElement = Extract<VisualElement, { type: 'text' }>;
type ImageElement = Extract<VisualElement, { type: 'image' }>;
type ShapeElement = Extract<VisualElement, { type: 'shape' }>;
export type ElementPatch = Partial<Omit<TextElement, 'id' | 'type' | 'binding'> & Omit<ImageElement, 'id' | 'type' | 'binding'> & Omit<ShapeElement, 'id' | 'type'>>;
export type InsertKind = 'text' | 'rectangle' | 'ellipse' | 'image';
export const HISTORY_LIMIT = 100;

export function blankDocument(format: Format = 'feed'): Template {
  const now = new Date().toISOString();
  return templateSchema.parse({ id: crypto.randomUUID(), schemaVersion: 1, revision: 1,
    name: 'Composição sem título', createdAt: now, updatedAt: now, format,
    canvas: canvasFor(format), elements: [], dynamicFields: [],
  });
}

interface DocumentState {
  document: Template; past: Template[]; future: Template[]; dirty: boolean;
  add: (kind: InsertKind, assetId?: string) => string;
  patch: (id: string, patch: ElementPatch) => void;
  toggleLock: (id: string) => void;
  duplicate: (id: string) => string;
  remove: (id: string) => void;
  reorder: (id: string, direction: 'up' | 'down') => void;
  setFormat: (format: Format) => void;
  undo: () => void; redo: () => void;
}

export function createEditorDocument(initial: Template = blankDocument()) {
  const origin = templateSchema.parse(initial);
  const baseline = JSON.stringify(origin);
  return create<DocumentState>((set, get) => {
    function commit(candidate: Template) {
      const state = get();
      if (JSON.stringify(candidate) === JSON.stringify(state.document)) return;
      const result = templateSchema.safeParse({ ...candidate, revision: state.document.revision + 1, updatedAt: new Date().toISOString() });
      if (!result.success) throw new Error('Propriedades inválidas. Confira os valores informados.');
      set({ document: result.data, past: [...state.past, state.document].slice(-HISTORY_LIMIT), future: [], dirty: JSON.stringify(result.data) !== baseline });
    }
    function find(id: string, allowLocked = false) {
      const element = get().document.elements.find((entry) => entry.id === id);
      if (!element) throw new Error('Elemento não encontrado.');
      if (element.locked && !allowLocked) throw new Error('Desbloqueie o elemento para editar.');
      return element;
    }
    function replace(element: VisualElement) {
      commit({ ...get().document, elements: get().document.elements.map((entry) => entry.id === element.id ? element : entry) });
    }
    return {
      document: origin, past: [], future: [], dirty: false,
      add(kind, assetId) {
        const id = crypto.randomUUID();
        const count = get().document.elements.length + 1;
        const base = { id, x: 80, y: 80, width: 320, height: 220, rotation: 0, opacity: 1, visible: true, locked: false };
        let element: VisualElement;
        if (kind === 'text') element = { ...base, type: 'text', name: `Texto ${count}`, width: 620, height: 150,
          content: 'Seu texto aqui', fontFamily: 'sans-serif', fontSize: 48, minFontSize: 12, fontWeight: 'normal', color: '#203b30', align: 'left', lineHeight: 1.2, overflow: 'wrap' };
        else if (kind === 'image') {
          if (!assetId) throw new Error('Escolha uma imagem local.');
          element = { ...base, type: 'image', name: `Imagem ${count}`, width: 500, height: 300, assetId, fit: 'contain', focalPoint: { x: 0.5, y: 0.5 } };
        } else element = { ...base, type: 'shape', name: `${kind === 'ellipse' ? 'Elipse' : 'Retângulo'} ${count}`, shape: kind, fill: '#a8c7b5', stroke: null, strokeWidth: 0 };
        commit({ ...get().document, elements: [...get().document.elements, element] });
        return id;
      },
      patch(id, patch) {
        const current = find(id);
        if (['id', 'type', 'binding'].some((key) => Object.hasOwn(patch, key))) throw new Error('Identificadores e vínculos não podem ser alterados por propriedades.');
        if (Object.hasOwn(patch, 'locked')) throw new Error('Use o controle de bloqueio.');
        const updated = { ...current, ...patch } as VisualElement;
        const validated = templateSchema.safeParse({ ...get().document, elements: get().document.elements.map((entry) => entry.id === id ? updated : entry) });
        if (!validated.success) throw new Error('Propriedades inválidas. Confira os valores informados.');
        replace({ ...updated, ...constrainGeometry(updated, get().document.canvas) });
      },
      toggleLock(id) { const element = find(id, true); replace({ ...element, locked: !element.locked }); },
      duplicate(id) {
        const element = find(id);
        const copy = { ...element, id: crypto.randomUUID(), name: `${element.name.slice(0, 190)} (cópia)`, ...constrainGeometry({ ...element, x: element.x + 24, y: element.y + 24 }, get().document.canvas) };
        commit({ ...get().document, elements: [...get().document.elements, copy] });
        return copy.id;
      },
      remove(id) { find(id); commit({ ...get().document, elements: get().document.elements.filter((entry) => entry.id !== id) }); },
      reorder(id, direction) {
        find(id);
        const elements = [...get().document.elements];
        const index = elements.findIndex((entry) => entry.id === id);
        const target = index + (direction === 'up' ? 1 : -1);
        if (target < 0 || target >= elements.length) return;
        [elements[index], elements[target]] = [elements[target], elements[index]];
        commit({ ...get().document, elements });
      },
      setFormat(format) {
        const state = get();
        if (state.document.format === format) return;
        const canvas = canvasFor(format, state.document.canvas.background);
        commit({ ...state.document, format, canvas, elements: state.document.elements.map((element) => ({ ...element, ...constrainGeometry(element, canvas) })) });
      },
      undo() {
        const state = get(); const previous = state.past.at(-1);
        if (!previous) return;
        set({ document: previous, past: state.past.slice(0, -1), future: [state.document, ...state.future], dirty: JSON.stringify(previous) !== baseline });
      },
      redo() {
        const state = get(); const next = state.future[0];
        if (!next) return;
        set({ document: next, past: [...state.past, state.document].slice(-HISTORY_LIMIT), future: state.future.slice(1), dirty: JSON.stringify(next) !== baseline });
      },
    };
  });
}
export const useEditorDocument = createEditorDocument();
