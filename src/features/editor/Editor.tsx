import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Format } from '../../domain/documents';
import { boardTemplate, defaultIssues, resolveElement, contentUsages } from '../../domain/workspace';
import { CompositionCanvas, type CompositionHandle, type RenderStatus } from '../../rendering/CompositionCanvas';
import { MAX_PNG_BYTES, pngDimensions } from '../../shared/png';
import type { InsertKind } from './document-store';
import { useWorkspace } from './workspace-store';
import { useWorkspaceUi } from './workspace-ui';
import { Properties } from './Properties';
import { DynamicFields } from './DynamicFields';
import { Field } from './Properties';
import { useTemplateSession, saveTemplate, newTemplate } from '../templates/session';
import { useNavigation } from '../../app/navigation';
import { ContentLinks } from './ContentLinks';
import type { AlignAction, AlignReference, Guide } from '../../domain/alignment';
import { ARTBOARD_BOUNDS, WORKSPACE_BOUNDS, type Camera } from './camera';

const boards = ['feed', 'story'] as const;
const title = { feed: 'Feed', story: 'Story' };
export default function Editor() {
  const state = useWorkspace(), ui = useWorkspaceUi(), persistence = useTemplateSession();
  const { document } = state;
  const board = document.artboards[ui.active];
  const camera = ui.camera;
  const selected = board.elements.find((element) => element.id === ui.selections[ui.active]);
  const views = useMemo(() => ({ feed: boardTemplate(document, 'feed'), story: boardTemplate(document, 'story') }), [document]);
  const selectedView = selected ? resolveElement(selected, document) : undefined;
  const [statuses, setStatuses] = useState<Record<Format, RenderStatus>>({ feed: { state: 'loading' }, story: { state: 'loading' } });
  const [activeTool, setActiveTool] = useState<'select'>('select');
  const [spaceHeld, setSpaceHeld] = useState(false), [panning, setPanning] = useState(false);
  const [localBusy, setLocalBusy] = useState(false), [message, setMessage] = useState('');
  const [exportOperation, setExportOperation] = useState<{ state: 'idle' | 'pending' | 'success' | 'cancelled' | 'error'; message: string }>({ state: 'idle', message: '' });
  const exportOperationId = useRef(0);
  const [snapEnabled, setSnapEnabled] = useState(true), [alignReference, setAlignReference] = useState<AlignReference>('artboard'), [guides, setGuides] = useState<Record<Format, Guide[]>>({ feed: [], story: [] });
  const setBusy = (value: boolean) => { setLocalBusy(value); useTemplateSession.setState({ editorBusy: value }); };
  const busy = localBusy || persistence.busy || persistence.editorBusy;
  const canvases = useRef<Record<Format, CompositionHandle | null>>({ feed: null, story: null });
  const viewport = useRef<HTMLDivElement>(null);
  const panGesture = useRef<{ pointerId: number; startX: number; startY: number; camera: Camera } | null>(null);
  const cameraInitialized = useRef(false);
  const report = useMemo(() => Object.fromEntries(boards.map((id) => [id, (status: RenderStatus) => setStatuses((current) =>
    current[id].state === status.state && current[id].message === status.message ? current : { ...current, [id]: status })])) as Record<Format, (status: RenderStatus) => void>, []);
  const perform = useCallback((action: () => void) => {
    try { action(); setMessage(''); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Não foi possível aplicar a alteração.'); }
  }, []);
  const select = useCallback((board: Format, id: string | null, additive = false) => {
    const ui = useWorkspaceUi.getState(), doc = useWorkspace.getState().document;
    if (id && additive) ui.toggleSelection(board, id, doc); else ui.select(board, id, doc);
  }, []);
  const add = useCallback((kind: InsertKind, assetId?: string) => perform(() => {
    const active = useWorkspaceUi.getState().active;
    select(active, useWorkspace.getState().add(active, kind, assetId));
  }), [perform, select]);
  const duplicate = useCallback(() => perform(() => {
    const { active, selections } = useWorkspaceUi.getState(), id = selections[active];
    if (id) select(active, useWorkspace.getState().duplicate(active, id));
  }), [perform, select]);
  const remove = useCallback(() => perform(() => {
    const { active, selections } = useWorkspaceUi.getState(), id = selections[active];
    if (id) { const ids = useWorkspaceUi.getState().selectedIds[active].filter((selectedId) => !useWorkspace.getState().document.artboards[active].elements.find((element) => element.id === selectedId)?.locked); for (const selectedId of ids) useWorkspace.getState().remove(active, selectedId); select(active, null); }
  }), [perform, select]);
  useEffect(() => useWorkspaceUi.getState().clearInvalid(document), [document]);
  useEffect(() => setMessage(''), [ui.active]);
  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      if (cameraInitialized.current || node.clientWidth <= 0 || node.clientHeight <= 0) return;
      useWorkspaceUi.getState().fitCamera({ width: node.clientWidth, height: node.clientHeight }, WORKSPACE_BOUNDS);
      cameraInitialized.current = true;
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    function endPan() {
      const node = viewport.current, gesture = panGesture.current;
      if (gesture && node?.hasPointerCapture(gesture.pointerId)) node.releasePointerCapture(gesture.pointerId);
      panGesture.current = null; setPanning(false);
    }
    function keyboard(event: KeyboardEvent) {
      const target = event.target;
      if (event.code === 'Space' && !event.repeat && target instanceof HTMLElement && !target.closest('input, textarea, select, button, [contenteditable="true"]')) {
        event.preventDefault(); setSpaceHeld(true); return;
      }
      if (busy || !(target instanceof HTMLElement) || target.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? state.redo() : state.undo(); }
      else if (modifier && event.key.toLowerCase() === 'y') { event.preventDefault(); state.redo(); }
      else if (modifier && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicate(); }
      else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove(); }
    }
    function keyup(event: KeyboardEvent) { if (event.code === 'Space') { setSpaceHeld(false); endPan(); } }
    function blur() { setSpaceHeld(false); endPan(); }
    window.addEventListener('keydown', keyboard);
    window.addEventListener('keyup', keyup); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', keyboard); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur); endPan(); };
  }, [busy, state.undo, state.redo, duplicate, remove]);
  useEffect(() => {
    const node = viewport.current; if (!node) return;
    function wheel(event: WheelEvent) {
      if (!event.ctrlKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      const rect = node!.getBoundingClientRect(), current = useWorkspaceUi.getState().camera;
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      useWorkspaceUi.getState().zoomAt(point, current.zoom * Math.exp(-event.deltaY * 0.002));
    }
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, []);

  function beginPan(event: React.PointerEvent<HTMLDivElement>) {
    const target = event.target;
    if (!spaceHeld || event.button !== 0 || (target instanceof HTMLElement && target.closest('button, input, textarea, select, [contenteditable="true"]'))) return;
    event.preventDefault(); event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    panGesture.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, camera: useWorkspaceUi.getState().camera };
    setPanning(true);
  }
  function movePan(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = panGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    useWorkspaceUi.getState().setCamera({ ...gesture.camera, panX: gesture.camera.panX + event.clientX - gesture.startX, panY: gesture.camera.panY + event.clientY - gesture.startY });
  }
  function endPanPointer(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = panGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    panGesture.current = null; setPanning(false);
  }
  function zoomAtCenter(zoom: number) {
    const node = viewport.current; if (!node) return;
    useWorkspaceUi.getState().zoomAt({ x: node.clientWidth / 2, y: node.clientHeight / 2 }, zoom);
  }
  function fitBounds(bounds: typeof WORKSPACE_BOUNDS) {
    const node = viewport.current; if (!node || !node.clientWidth || !node.clientHeight) return;
    useWorkspaceUi.getState().fitCamera({ width: node.clientWidth, height: node.clientHeight }, bounds);
  }
  function centerBoard(format: Format) {
    const node = viewport.current; if (!node || !node.clientWidth || !node.clientHeight) return;
    useWorkspaceUi.getState().activate(format);
    useWorkspaceUi.getState().centerCamera({ width: node.clientWidth, height: node.clientHeight }, ARTBOARD_BOUNDS[format]);
  }

  async function importImage(file?: File, replaceId?: string) {
    if (!file) return;
    const target = useWorkspaceUi.getState().active;
    setBusy(true); setMessage(''); setExportOperation({ state: 'idle', message: '' });
    let bitmap: ImageBitmap | undefined;
    try {
      if (file.size > MAX_PNG_BYTES) throw new Error('Escolha um PNG de até 20 MiB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const size = pngDimensions(bytes);
      if (!size.width || !size.height || size.width > 8192 || size.height > 8192 || size.width * size.height * 4 > 128 * 1024 * 1024) throw new Error('A imagem excede o limite de resolução.');
      bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const id = crypto.randomUUID();
      if (!window.inlote) throw new Error('Integração desktop indisponível.');
      await window.inlote.putAsset({ id, png: bytes });
      useWorkspaceUi.getState().addImage(id, bitmap); bitmap = undefined;
      if (replaceId) useWorkspace.getState().patch(target, replaceId, { assetId: id });
      else select(target, useWorkspace.getState().add(target, 'image', id));
    } catch (error) { bitmap?.close(); setMessage(error instanceof Error ? error.message : 'Não foi possível ler a imagem PNG.'); }
    finally { setBusy(false); }
  }
  async function exportImage(format: Format) {
    const canvas = canvases.current[format];
    if (!canvas || !window.inlote || busy) return;
    const issues = defaultIssues(useWorkspace.getState().document, format);
    if (issues.length) { setMessage(issues[0]); return; }
    // A mensagem da última ação de template não deve esconder o resultado da exportação.
    useTemplateSession.setState({ message: '' });
    exportOperationId.current += 1;
    setBusy(true); setMessage(''); setExportOperation({ state: 'pending', message: 'Exportando PNG…' });
    try {
      const png = await canvas.exportPng();
      const result = await window.inlote.savePng({ format, png });
      setExportOperation(result.status === 'saved'
        ? { state: 'success', message: 'PNG exportado. O PNG não salva as alterações do template.' }
        : { state: 'cancelled', message: 'Exportação cancelada.' });
    } catch { setExportOperation({ state: 'error', message: 'Não foi possível exportar. Confira a composição, as fontes e escolha um nome de arquivo novo.' }); }
    finally { setBusy(false); }
  }
  const issues = defaultIssues(document, ui.active);
  return <section className="editor-shell" aria-label="Editor visual" data-testid="editor-root">
    <h1 className="sr-only">Editor visual</h1>
    <header className="editor-topbar" data-testid="editor-topbar">
      <fieldset disabled={busy} className="toolbar-group toolbar-document" aria-label="Documento">
        <span className="toolbar-group-title">Documento</span>
        <Field label="Nome do template" value={document.name} commit={(name) => perform(() => state.rename(name))} />
        <button data-testid="document-new" onClick={newTemplate}>Novo</button><button data-testid="document-save" onClick={() => void saveTemplate()}>Salvar</button>
        <button data-testid="document-save-copy" onClick={() => void saveTemplate(true)}>Salvar como cópia</button><button data-testid="document-templates" onClick={() => useNavigation.getState().navigate('templates')}>Meus templates</button>
      </fieldset>
      <fieldset disabled={busy} className="toolbar-group toolbar-history" aria-label="Histórico">
        <span className="toolbar-group-title">Histórico</span>
        <button data-testid="history-undo" aria-label="Desfazer" disabled={!state.past.length} onClick={state.undo}>↶ Desfazer</button>
        <button data-testid="history-redo" aria-label="Refazer" disabled={!state.future.length} onClick={state.redo}>↷ Refazer</button>
      </fieldset>
      <fieldset disabled={busy} className="toolbar-group toolbar-export" aria-label="Exportação">
        <span className="toolbar-group-title">Exportar · {title[ui.active]}</span>
        <button data-testid="export-active" className="primary-button" aria-label="Exportar PNG do editor" disabled={busy || statuses[ui.active].state !== 'ready' || !!issues.length} onClick={() => void exportImage(ui.active)}>Exportar PNG</button>
        <button data-testid="export-feed" disabled={busy || statuses.feed.state !== 'ready' || !!defaultIssues(document, 'feed').length} onClick={() => void exportImage('feed')}>Exportar Feed</button>
        <button data-testid="export-story" disabled={busy || statuses.story.state !== 'ready' || !!defaultIssues(document, 'story').length} onClick={() => void exportImage('story')}>Exportar Story</button>
        <span data-testid="dirty-indicator" data-state={state.dirty ? 'dirty' : persistence.version ? 'clean' : 'new'} aria-live="polite">{state.dirty ? 'Alterações não salvas' : persistence.version ? 'Todas as alterações salvas' : 'Template novo'}</span>
      </fieldset>
    </header>
    <div className="camera-toolbar" role="group" aria-label="Navegação do canvas">
      <div className="camera-board-picker" role="group" aria-label="Prancheta ativa">
        {boards.map((format) => <button key={format} aria-pressed={ui.active === format} onClick={() => centerBoard(format)}>{title[format]}</button>)}
      </div>
      <div className="camera-zoom-controls" role="group" aria-label="Controles de zoom">
        <button aria-label="Diminuir zoom" onClick={() => zoomAtCenter(camera.zoom / 1.2)}>−</button>
        <label>Zoom<select aria-label="Zoom da área de trabalho" value={camera.zoom} onChange={(event) => zoomAtCenter(Number(event.target.value))}>
          {![0.1, 0.25, 0.3, 0.5, 0.75, 1, 1.5, 2].some((zoom) => Math.abs(zoom - camera.zoom) < 0.00001) && <option value={camera.zoom}>{Math.round(camera.zoom * 100)}%</option>}
          {[0.1, 0.25, 0.3, 0.5, 0.75, 1, 1.5, 2].map((zoom) => <option key={zoom} value={zoom}>{Math.round(zoom * 100)}%</option>)}
        </select></label>
        <button aria-label="Aumentar zoom" onClick={() => zoomAtCenter(camera.zoom * 1.2)}>+</button>
        <button aria-label="Zoom 100%" onClick={() => zoomAtCenter(1)}>100%</button>
      </div>
      <button data-testid="camera-fit-all" onClick={() => fitBounds(WORKSPACE_BOUNDS)}>Enquadrar ambas</button>
      <button data-testid="camera-fit-active" onClick={() => fitBounds(ARTBOARD_BOUNDS[ui.active])}>Enquadrar prancheta ativa</button>
      <span className="camera-shortcut-hint">Ctrl + roda: zoom · Espaço + arrastar: mover</span>
    </div>
    {(persistence.message || message) && <p className="editor-feedback" role="status">{persistence.message || message}</p>}
    <p className="editor-feedback" data-testid="export-status" data-state={exportOperation.state} data-operation-id={exportOperationId.current} role="status" aria-live="polite" hidden={exportOperation.state === 'idle'}>{exportOperation.message}</p>
    <div className="editor-grid multi-editor-grid" data-testid="editor-layout">
      <aside className="editor-tools" data-testid="editor-tools" aria-label="Barra de ferramentas">
        <h2>Ferramentas</h2>
        <fieldset disabled={busy} className="tool-group" aria-label="Seleção">
          <legend>Seleção</legend><button data-testid="tool-select" aria-pressed={activeTool === 'select'} onClick={() => setActiveTool('select')}>↖ Selecionar elemento</button>
        </fieldset>
        <h3>Adicionar ao {title[ui.active]}</h3><fieldset disabled={busy} className="tool-group" aria-label="Adicionar elementos">
          <button data-testid="element-add-text" onClick={() => add('text')}>Adicionar texto</button><button data-testid="element-add-rectangle" onClick={() => add('rectangle')}>Retângulo</button><button data-testid="element-add-ellipse" onClick={() => add('ellipse')}>Elipse</button>
          <button data-testid="element-add-demo-image" onClick={() => add('image', 'demo-landscape')}>Imagem de exemplo</button>
          <label className="file-picker">Importar PNG<input data-testid="image-import" aria-label="Importar PNG" type="file" accept="image/png,.png" onChange={(event) => {
            const file = event.target.files?.[0]; event.target.value = ''; void importImage(file);
          }} /></label>
        </fieldset>
        <fieldset disabled={busy} className="tool-group linked-tools" aria-label="Conteúdo nas duas pranchetas">
          <legend>Conteúdo nas duas</legend>
          <button data-testid="element-add-linked-text" onClick={() => perform(() => select(ui.active, state.addLinked(ui.active, 'text')))}>Texto vinculado nas duas</button>
          <button data-testid="element-add-linked-image" onClick={() => perform(() => select(ui.active, state.addLinked(ui.active, 'image', 'demo-landscape')))}>Imagem vinculada nas duas</button>
        </fieldset>
        <details className="organization-tools" open>
          <summary>Organização e encaixe</summary>
          <fieldset disabled={busy || ui.selectedIds[ui.active].length === 0 || ui.selectedIds[ui.active].some((id) => board.elements.find((element) => element.id === id)?.locked)} className="alignment-tools" aria-label="Ferramentas de alinhamento">
          <label>Referência<select aria-label="Referência do alinhamento" value={alignReference} onChange={(event) => setAlignReference(event.target.value as AlignReference)}><option value="artboard">Prancheta</option><option value="selection">Conjunto selecionado</option></select></label>
          <div className="alignment-buttons">
            {([['left','Esquerda'],['centerX','Centro horizontal'],['right','Direita'],['top','Topo'],['centerY','Centro vertical'],['bottom','Base']] as [AlignAction,string][]).map(([action,label]) => <button key={action} data-testid={`align-${action}`} aria-label={`Alinhar: ${label}`} onClick={() => perform(() => state.align(ui.active, ui.selectedIds[ui.active], action, alignReference))}>{label}</button>)}
          </div>
          <button disabled={ui.selectedIds[ui.active].length < 3} onClick={() => perform(() => state.distribute(ui.active, ui.selectedIds[ui.active], 'horizontal'))}>Distribuir horizontalmente</button>
          <button disabled={ui.selectedIds[ui.active].length < 3} onClick={() => perform(() => state.distribute(ui.active, ui.selectedIds[ui.active], 'vertical'))}>Distribuir verticalmente</button>
          <label><input aria-label="Encaixar em guias" type="checkbox" checked={snapEnabled} onChange={(event) => setSnapEnabled(event.target.checked)} /> Encaixar em guias</label>
          </fieldset>
        </details>
      </aside>
      <div className="editor-workspace" data-testid="editor-workspace">
        <div className="editor-notice" role="status">{persistence.message || message ? '' : issues[0] || (statuses[ui.active].state === 'error' ? statuses[ui.active].message : statuses[ui.active].state === 'loading' ? 'Preparando composição…' : 'Clique em qualquer prancheta para editar. As posições são independentes.')}</div>
        <div className={`artboard-viewport ${spaceHeld ? 'pan-ready' : ''} ${panning ? 'panning' : ''}`} data-testid="editor-viewport" ref={viewport}
          data-camera-zoom={camera.zoom} data-camera-pan-x={camera.panX} data-camera-pan-y={camera.panY}
          onPointerDownCapture={beginPan} onPointerMoveCapture={movePan} onPointerUpCapture={endPanPointer} onPointerCancelCapture={endPanPointer}>
          <div className="artboard-world" style={{ width: WORKSPACE_BOUNDS.width, height: WORKSPACE_BOUNDS.height, transform: `translate3d(${camera.panX}px, ${camera.panY}px, 0) scale(${camera.zoom})` }}>
            {boards.map((format) => <article key={format} data-testid="artboard" data-format={format} className={`artboard-card ${ui.active === format ? 'active' : ''}`} aria-label={`Prancheta ${title[format]}`}
              style={{ left: ARTBOARD_BOUNDS[format].x, top: 0 }}
              data-active={ui.active === format} onPointerDownCapture={() => {
                if (busy) return;
                const focused = window.document.activeElement;
                if (focused instanceof HTMLElement && focused.closest('.editor-properties')) focused.blur();
                ui.activate(format);
              }}>
              <header><span className="artboard-title" aria-hidden="true">{title[format]}</span><small>1080 × {views[format].canvas.height} px</small></header>
              <CompositionCanvas ref={(handle) => { canvases.current[format] = handle; }} template={views[format]} assets={ui.assets} zoom={1} screenZoom={camera.zoom} onStatus={report[format]}
                interaction={{ selectedIds: ui.selectedIds[format], zoom: camera.zoom, disabled: busy, snapEnabled, guides: guides[format], onGuides: (value) => setGuides((current) => JSON.stringify(current[format]) === JSON.stringify(value) ? current : { ...current, [format]: value }), onSelect: (id, additive) => select(format, id, additive), onChangeMany: (geometries) => perform(() => state.transformMany(format, geometries)) }} />
            </article>)}
          </div>
        </div>
      </div>
      <aside className="editor-dock" data-testid="editor-dock">
      <section className="layers-panel" aria-label={`Painel de camadas ${title[ui.active]}`}>
        <div className="panel-heading"><div><h2>Camadas</h2><p className="editor-hint">{title[ui.active]} · a primeira camada fica à frente</p></div></div>
        <div className="layer-list" data-testid="layers-panel" aria-label="Camadas" role="list">
          {[...board.elements].reverse().map((element, rowIndex) => <div key={element.id} className={`layer-row ${ui.selectedIds[ui.active].includes(element.id) ? 'selected' : ''}`} role="listitem"
            draggable={!busy} data-element-id={element.id}
            onDragStart={(event) => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', element.id); }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => { event.preventDefault(); const id = event.dataTransfer.getData('text/plain'); if (id && id !== element.id) perform(() => state.reorderTo(ui.active, id, board.elements.length - 1 - rowIndex)); }}>
            <button data-testid="layer-select" disabled={busy} aria-pressed={ui.selectedIds[ui.active].includes(element.id)}
              aria-label={element.name} data-content-id={element.type !== 'shape' ? element.contentId : undefined} data-element-id={element.id} onClick={(event) => select(ui.active, element.id, event.shiftKey)}>{element.name}{element.type !== 'shape' && contentUsages(document, element.contentId).length > 1 && <small>Vinculado</small>}</button>
            <button data-testid="layer-visibility" data-element-id={element.id} type="button" disabled={busy} aria-label={`${element.visible ? 'Ocultar' : 'Mostrar'} ${element.name}`} aria-pressed={element.visible}
              onClick={(event) => { event.stopPropagation(); perform(() => state.setVisibility(ui.active, element.id, !element.visible)); if (element.visible && ui.selectedIds[ui.active].includes(element.id)) select(ui.active, null); }}>{element.visible ? '◉' : '○'}</button>
            <button data-testid="layer-lock" data-element-id={element.id} type="button" disabled={busy} aria-label={`${element.locked ? 'Desbloquear' : 'Bloquear'} ${element.name}`} aria-pressed={element.locked}
              onClick={(event) => { event.stopPropagation(); perform(() => state.toggleLock(ui.active, element.id)); }}>{element.locked ? '🔒' : '🔓'}</button>
          </div>)}
          {!board.elements.length && <p className="editor-hint">Adicione seu primeiro elemento.</p>}
        </div>
        {selected && <fieldset disabled={busy || selected.locked} className="layer-actions" aria-label="Ordem da camada">
          <button data-testid="layer-move-up" onClick={() => perform(() => state.reorder(ui.active, selected.id, 'up'))}>Subir camada</button>
          <button data-testid="layer-move-down" onClick={() => perform(() => state.reorder(ui.active, selected.id, 'down'))}>Descer camada</button>
        </fieldset>}
      </section>
      <aside className="editor-properties" aria-label="Propriedades do elemento" data-active-board={ui.active} data-document-revision={document.revision}
        data-document-instance={selected ? JSON.stringify({ id: selected.id, boardId: selected.boardId, contentId: selected.type === 'shape' ? null : selected.contentId,
          x: selected.x, y: selected.y, width: selected.width, height: selected.height, rotation: selected.rotation }) : undefined}>
        <p className="editor-hint">Editando {title[ui.active]}</p>
        <fieldset disabled={busy} className="inspector-wrapper">
          {selected && selectedView ? <>
            <Properties key={`${ui.active}:${selected.id}`} element={selectedView} patch={(patch) => perform(() => state.patch(ui.active, selected.id, patch))}
              toggleLock={() => perform(() => state.toggleLock(ui.active, selected.id))} duplicate={duplicate} remove={remove} />
            <ContentLinks key={`content:${selected.id}`} workspace={document} board={ui.active} element={selected} assets={ui.assets} perform={perform}
              replaceImage={(file) => void importImage(file, selected.id)} />
            <DynamicFields key={`fields:${selected.id}`} workspace={document} board={ui.active} element={selectedView} assets={ui.assets} perform={perform} />
          </> : <><h2>Propriedades</h2><p className="editor-hint">Selecione um elemento no canvas ou na lista de camadas.</p></>}
        </fieldset>
      </aside></aside>
    </div>
  </section>;
}
