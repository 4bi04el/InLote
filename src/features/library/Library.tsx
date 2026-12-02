import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { LibraryFolder, LibraryItem } from '../../domain/library';
import { folderBreadcrumb, folderMoveTargets, thumbnailDataUrl } from './library-model';

const PAGE_SIZE = 100;

function friendlyError(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível concluir a operação. Tente novamente.';
}

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Thumbnail({ item }: { item: LibraryItem }) {
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    let active = true;
    const load = async () => {
      try {
        const result = await window.inlote?.getLibraryThumbnail({ id: item.id });
        if (!result) throw new Error('Integração desktop indisponível.');
        const url = thumbnailDataUrl(result.png);
        if (active) setSrc(url);
      } catch { if (active) setError(true); }
    };
    if (!('IntersectionObserver' in window)) { void load(); return () => { active = false; }; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); void load(); }
    }, { rootMargin: '120px' });
    observer.observe(node);
    return () => { active = false; observer.disconnect(); };
  }, [item.id]);
  return <div className="library-thumbnail" ref={container} aria-hidden="true">
    {src && <img src={src} alt="" loading="lazy" />}
    {!src && <span>{error ? 'Prévia indisponível' : 'Carregando prévia…'}</span>}
  </div>;
}

function FolderBranch({ folders, parentId, activeId, onSelect }: {
  folders: LibraryFolder[]; parentId: string | null; activeId: string | null; onSelect: (id: string | null) => void;
}) {
  const children = folders.filter((folder) => folder.parentId === parentId).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (!children.length) return null;
  return <>{children.map((folder) => <li key={folder.id}>
      <button type="button" className="library-folder-button" data-testid="library-folder-select" data-folder-id={folder.id}
        aria-current={activeId === folder.id ? 'page' : undefined} onClick={() => onSelect(folder.id)} title={folder.name}>
        <span aria-hidden="true">▸</span><span className="library-truncated">{folder.name}</span>
      </button>
      {folders.some((candidate) => candidate.parentId === folder.id) && <ul><FolderBranch folders={folders} parentId={folder.id} activeId={activeId} onSelect={onSelect} /></ul>}
    </li>)}</>;
}

export default function Library() {
  const api = window.inlote;
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [folderForm, setFolderForm] = useState<'create' | 'rename' | 'move' | ''>('');
  const [folderName, setFolderName] = useState('');
  const [folderParent, setFolderParent] = useState<string>('root');
  const [itemForm, setItemForm] = useState<'rename' | 'move' | ''>('');
  const [itemName, setItemName] = useState('');
  const [itemFolder, setItemFolder] = useState<string>('root');
  const [confirmItem, setConfirmItem] = useState<{ item: LibraryItem; templateCount: number } | null>(null);
  const [confirmFolder, setConfirmFolder] = useState<LibraryFolder | null>(null);
  const [pageOffset, setPageOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const requestSequence = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    if (!api) { setError('Integração desktop indisponível. Abra o InLote pelo Electron.'); setLoading(false); return; }
    const sequence = ++requestSequence.current;
    setLoading(true); setError('');
    try {
      const [folderResult, itemResult] = await Promise.all([
        api.listLibraryFolders(),
        api.listLibraryItems({ ...(query.trim() ? {} : { folderId: currentFolderId }), query: query.trim() || undefined, offset: 0, limit: PAGE_SIZE }),
      ]);
      if (sequence !== requestSequence.current) return;
      setFolders(folderResult.folders);
      setItems(itemResult.items);
      setTotal(itemResult.total);
      setPageOffset(itemResult.items.length);
      if (folderResult.recovered || itemResult.recovered) setNotice('A biblioteca foi recuperada da última versão válida. Confirme a recuperação antes de alterar os dados.');
      setSelectedItemId((selected) => itemResult.items.some((item) => item.id === selected) ? selected : null);
    } catch (cause) {
      if (sequence === requestSequence.current) setError(friendlyError(cause));
    } finally { if (sequence === requestSequence.current) setLoading(false); }
  }, [api, currentFolderId, query]);

  useEffect(() => { void refresh(); }, [refresh, revision]);

  const breadcrumbs = useMemo(() => folderBreadcrumb(folders, currentFolderId), [folders, currentFolderId]);
  const selectedItem = items.find((item) => item.id === selectedItemId) ?? null;
  const activeFolder = folders.find((folder) => folder.id === currentFolderId) ?? null;
  const moveTargets = activeFolder ? folderMoveTargets(folders, activeFolder.id) : [];
  const folderLabel = (id: string | null) => id === null ? 'Raiz' : folders.find((folder) => folder.id === id)?.name ?? 'Pasta indisponível';

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(message); setRevision((value) => value + 1); return true; }
    catch (cause) { setError(friendlyError(cause)); return false; }
    finally { setBusy(false); }
  };

  const submitFolder = async (event: FormEvent) => {
    event.preventDefault();
    if (!api || busy) return;
    if (folderForm === 'create') {
      await run(() => api.createLibraryFolder({ name: folderName, parentId: currentFolderId }), 'Pasta criada.');
    } else if (folderForm === 'rename' && activeFolder) {
      await run(() => api.renameLibraryFolder({ id: activeFolder.id, name: folderName }), 'Pasta renomeada.');
    } else if (folderForm === 'move' && activeFolder) {
      await run(() => api.moveLibraryFolder({ id: activeFolder.id, parentId: folderParent === 'root' ? null : folderParent }), 'Pasta movida.');
    }
    setFolderForm(''); setFolderName('');
  };

  const submitItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!api || !selectedItem || busy) return;
    if (itemForm === 'rename') await run(() => api.renameLibraryItem({ id: selectedItem.id, name: itemName }), 'Recurso renomeado.');
    else if (itemForm === 'move') await run(() => api.moveLibraryItem({ id: selectedItem.id, folderId: itemFolder === 'root' ? null : itemFolder }), 'Recurso movido.');
    setItemForm('');
  };

  const importFiles = async (files: FileList | null) => {
    if (!api || !files?.length || busy) return;
    const selected = Array.from(files);
    setBusy(true); setError(''); setNotice(`Importando 0 de ${selected.length} imagens…`);
    let imported = 0, duplicates = 0, failed = 0;
    try {
      for (let index = 0; index < selected.length; index++) {
        const file = selected[index]!;
        const extension = file.name.toLowerCase().split('.').pop();
        const mediaType = file.type === 'image/png' || extension === 'png' ? 'image/png'
          : file.type === 'image/jpeg' || extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : null;
        if (!mediaType) { failed++; setError(`${file.name}: somente arquivos PNG e JPEG são aceitos.`); continue; }
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const result = await api.importLibraryImage({ name: file.name, folderId: currentFolderId, mediaType, bytes });
          if (result.status === 'created') imported++; else duplicates++;
          setNotice(`Importando ${index + 1} de ${selected.length} imagens…`);
        } catch (cause) { failed++; setError(`${file.name}: ${friendlyError(cause)}`); }
      }
      const summary = `${imported} imagem(ns) importada(s)${duplicates ? `; ${duplicates} já existia(m) e permaneceu(ram) na pasta original` : ''}`;
      setNotice(failed ? `${summary}; ${failed} arquivo(s) não puderam ser importados.` : `${summary}.`);
      setRevision((value) => value + 1);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const requestRemove = async (item: LibraryItem) => {
    if (!api || busy) return;
    setBusy(true); setError('');
    try {
      const usage = await api.getLibraryItemUsage({ id: item.id });
      setConfirmItem({ item, templateCount: usage.templateCount });
    } catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };

  const requestDeleteFolder = async () => {
    if (!api || !activeFolder || busy) return;
    setBusy(true); setError('');
    try {
      const [children, contents] = await Promise.all([
        api.listLibraryFolders(), api.listLibraryItems({ folderId: activeFolder.id, offset: 0, limit: 1 }),
      ]);
      if (children.folders.some((folder) => folder.parentId === activeFolder.id) || contents.total > 0) {
        setError('Esta pasta contém subpastas ou recursos. Mova ou remova o conteúdo antes de excluir a pasta.');
        return;
      }
      setConfirmFolder(activeFolder);
    } catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };

  const confirmDeleteFolder = async () => {
    if (!api || !confirmFolder || busy) return;
    const folder = confirmFolder;
    setConfirmFolder(null);
    if (await run(() => api.deleteLibraryFolder({ id: folder.id }), 'Pasta excluída.')) setCurrentFolderId(folder.parentId);
  };

  const confirmRemove = async () => {
    if (!api || !confirmItem || busy) return;
    const item = confirmItem.item;
    setConfirmItem(null);
    if (await run(() => api.removeLibraryItem({ id: item.id }), 'Recurso removido da biblioteca. O arquivo armazenado foi preservado.')) setSelectedItemId(null);
  };

  const confirmRecovery = async () => {
    if (!api) return;
    await run(() => api.confirmLibraryRecovery(), 'Recuperação confirmada; a biblioteca está pronta para edição.');
  };

  return <section className="library-page" data-testid="library-panel" aria-labelledby="library-heading">
    <header className="library-header">
      <div><span className="eyebrow">RECURSOS LOCAIS</span><h1 id="library-heading">Biblioteca</h1>
        <p>Organize imagens e reutilize seus arquivos em diferentes projetos. Tudo permanece neste computador.</p></div>
      <div className="library-header-actions">
        <label className="library-search">Buscar em toda a biblioteca
          <input data-testid="library-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nome do recurso" />
        </label>
        <button type="button" className="primary-button" data-testid="library-import" disabled={busy} onClick={() => fileInput.current?.click()}>Importar imagens</button>
        <input ref={fileInput} data-testid="library-file-input" className="sr-only" type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" multiple disabled={busy}
          aria-label="Selecionar imagens PNG ou JPEG" onChange={(event) => void importFiles(event.currentTarget.files)} />
      </div>
    </header>
    <div className="library-breadcrumb" aria-label="Localização da biblioteca">
      <button type="button" data-testid="library-breadcrumb-root" aria-current={currentFolderId === null ? 'page' : undefined} onClick={() => setCurrentFolderId(null)}>Raiz</button>
      {breadcrumbs.map((folder) => <span key={folder.id} className="library-crumb"><span aria-hidden="true">/</span><button type="button" data-testid="library-breadcrumb-folder" data-folder-id={folder.id}
        aria-current={currentFolderId === folder.id ? 'page' : undefined} onClick={() => setCurrentFolderId(folder.id)}>{folder.name}</button></span>)}
      {query.trim() && <span className="library-search-scope">Resultados em toda a biblioteca</span>}
    </div>
    {(error || notice) && <div className={`library-feedback ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'} data-testid="library-feedback">
      <span>{error && <span>{error} </span>}{notice && <span>{notice}</span>}</span>
      {error && <button type="button" data-testid="library-retry" disabled={busy} onClick={() => void refresh()}>Tentar novamente</button>}
      {notice.includes('recuperada') && <button type="button" disabled={busy} onClick={() => void confirmRecovery()}>Confirmar recuperação</button>}
    </div>}
    <div className="library-content">
      <aside className="library-folders" aria-label="Pastas da biblioteca">
        <div className="library-panel-heading"><h2>Pastas</h2><button type="button" data-testid="library-folder-create" disabled={busy} onClick={() => { setFolderForm('create'); setFolderName(''); }}>Nova pasta</button></div>
        <ul className="library-folder-tree">
          <li><button type="button" className="library-folder-button" data-testid="library-folder-root" aria-current={currentFolderId === null ? 'page' : undefined} onClick={() => setCurrentFolderId(null)}><span aria-hidden="true">⌂</span>Raiz</button></li>
          <FolderBranch folders={folders} parentId={null} activeId={currentFolderId} onSelect={setCurrentFolderId} />
        </ul>
        {activeFolder && <div className="library-folder-actions" aria-label={`Ações da pasta ${activeFolder.name}`}>
          <p title={activeFolder.name}>Pasta atual: <strong className="library-truncated">{activeFolder.name}</strong></p>
          <button type="button" data-testid="library-folder-rename" disabled={busy} onClick={() => { setFolderForm('rename'); setFolderName(activeFolder.name); }}>Renomear</button>
          <button type="button" data-testid="library-folder-move" disabled={busy} onClick={() => { setFolderForm('move'); setFolderParent(activeFolder.parentId ?? 'root'); }}>Mover pasta</button>
          <button type="button" className="library-danger" data-testid="library-folder-delete" disabled={busy} onClick={() => void requestDeleteFolder()}>Excluir pasta vazia</button>
        </div>}
        <p className="library-folder-note">Pastas só podem ser excluídas quando estiverem vazias. A raiz não pode ser removida.</p>
      </aside>
      <section className="library-results" aria-label="Recursos da biblioteca">
        <div className="library-results-heading"><div><h2>{query.trim() ? 'Resultados' : currentFolderId ? folderLabel(currentFolderId) : 'Todos os recursos'}</h2>
          <p>{loading ? 'Carregando recursos…' : `${total} ${total === 1 ? 'imagem' : 'imagens'}`}</p></div>
          <label className="library-create-subfolder"><span>Nova pasta nesta localização</span><button type="button" data-testid="library-subfolder-create" disabled={busy} onClick={() => { setFolderForm('create'); setFolderName(''); }}>Criar subpasta</button></label>
        </div>
        {folderForm && <form className="library-inline-form" onSubmit={(event) => void submitFolder(event)}>
          {folderForm === 'create' ? <label>Nome da {currentFolderId ? 'subpasta' : 'pasta'}<input autoFocus data-testid="library-folder-name" value={folderName} maxLength={200} required onChange={(event) => setFolderName(event.target.value)} /></label>
            : folderForm === 'rename' ? <label>Novo nome da pasta<input autoFocus data-testid="library-folder-name" value={folderName} maxLength={200} required onChange={(event) => setFolderName(event.target.value)} /></label>
              : <label>Mover para<select data-testid="library-folder-parent" value={folderParent} onChange={(event) => setFolderParent(event.target.value)}><option value="root">Raiz</option>{moveTargets.filter((folder) => folder.id !== activeFolder?.id).map((folder) => <option key={folder.id} value={folder.id}>{folderBreadcrumb(folders, folder.id).map((part) => part.name).join(' / ')}</option>)}</select></label>}
          <button type="submit" className="primary-button" disabled={busy}>Salvar</button><button type="button" disabled={busy} onClick={() => setFolderForm('')}>Cancelar</button>
        </form>}
        {loading ? <div className="library-empty" role="status">Carregando biblioteca…</div> : items.length === 0 ? <div className="library-empty" data-testid="library-empty">
          <span aria-hidden="true">▧</span><h3>{query.trim() ? 'Nenhum recurso encontrado' : currentFolderId ? 'Esta pasta está vazia' : 'Sua biblioteca está vazia'}</h3>
          <p>{query.trim() ? 'Tente outro nome ou importe uma imagem.' : 'Importe imagens PNG ou JPEG para organizar seus recursos locais.'}</p>
          {!query.trim() && <button type="button" className="primary-button" disabled={busy} onClick={() => fileInput.current?.click()}>Importar primeira imagem</button>}
        </div> : <div className="library-grid" data-testid="library-items-grid">
          {items.map((item) => <article key={item.id} className={`library-card ${selectedItemId === item.id ? 'selected' : ''}`} data-testid="library-item" data-library-item-id={item.id}>
            <button type="button" className="library-item-select" data-testid="library-item-select" data-library-item-id={item.id} aria-pressed={selectedItemId === item.id}
              aria-label={`Selecionar ${item.name}`} onClick={() => { setSelectedItemId(item.id); setItemForm(''); }} title={item.name}>
              <Thumbnail item={item} /><span className="library-item-name" title={item.name}>{item.name}</span>
            </button>
            <div className="library-item-meta"><span>{item.width} × {item.height} px</span><span>{item.mediaType === 'image/png' ? 'PNG' : 'JPEG'} · {formatBytes(item.bytes)}</span>
              {query.trim() && <span className="library-item-folder">{folderLabel(item.folderId)}</span>}</div>
            <div className="library-item-actions">
              <button type="button" data-testid="library-item-rename" data-library-item-id={item.id} aria-label={`Renomear ${item.name}`} disabled={busy} onClick={() => { setSelectedItemId(item.id); setItemName(item.name); setItemForm('rename'); }}>Renomear</button>
              <button type="button" data-testid="library-item-move" data-library-item-id={item.id} aria-label={`Mover ${item.name}`} disabled={busy} onClick={() => { setSelectedItemId(item.id); setItemFolder(item.folderId ?? 'root'); setItemForm('move'); }}>Mover</button>
              <button type="button" className="library-danger" data-testid="library-item-remove" data-library-item-id={item.id} aria-label={`Remover ${item.name}`} disabled={busy} onClick={() => { setSelectedItemId(item.id); void requestRemove(item); }}>Remover</button>
            </div>
            {selectedItemId === item.id && itemForm && <form className="library-inline-form library-item-form" onSubmit={(event) => void submitItem(event)}>
              {itemForm === 'rename' ? <label>Novo nome<input autoFocus data-testid="library-item-name" value={itemName} maxLength={200} required onChange={(event) => setItemName(event.target.value)} /></label>
                : <label>Mover para<select data-testid="library-item-folder" value={itemFolder} onChange={(event) => setItemFolder(event.target.value)}><option value="root">Raiz</option>{folders.map((folder) => <option key={folder.id} value={folder.id}>{folderBreadcrumb(folders, folder.id).map((part) => part.name).join(' / ')}</option>)}</select></label>}
              <button type="submit" className="primary-button" disabled={busy}>Salvar</button><button type="button" disabled={busy} onClick={() => setItemForm('')}>Cancelar</button>
            </form>}
          </article>)}
        </div>}
        {!loading && pageOffset < total && <button type="button" className="library-load-more" data-testid="library-load-more" disabled={busy} onClick={async () => {
          if (!api) return;
          setBusy(true); setError('');
          try { const result = await api.listLibraryItems({ ...(query.trim() ? {} : { folderId: currentFolderId }), query: query.trim() || undefined, offset: pageOffset, limit: PAGE_SIZE }); setItems((current) => [...current, ...result.items]); setPageOffset((value) => value + result.items.length); }
          catch (cause) { setError(friendlyError(cause)); }
          finally { setBusy(false); }
        }}>Carregar mais ({total - pageOffset})</button>}
      </section>
    </div>
    {selectedItem && <aside className="library-selection" aria-label="Recurso selecionado">
      <strong title={selectedItem.name}>{selectedItem.name}</strong><span>{selectedItem.width} × {selectedItem.height} px · {selectedItem.mediaType === 'image/png' ? 'PNG' : 'JPEG'}</span>
      <span>Uso em templates verificado antes da remoção.</span>
    </aside>}
    {(confirmItem || confirmFolder) && <div className="library-dialog-backdrop"><section className="library-confirm" role="alertdialog" aria-modal="true" aria-labelledby="library-confirm-title" aria-describedby="library-confirm-description"
      onKeyDown={(event) => {
        if (event.key === 'Escape') { setConfirmItem(null); setConfirmFolder(null); return; }
        if (event.key !== 'Tab') return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        const first = buttons[0], last = buttons.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}>
      {confirmFolder ? <><h2 id="library-confirm-title">Excluir pasta vazia?</h2><p id="library-confirm-description">A pasta “{confirmFolder.name}” será removida. Nenhum arquivo será apagado.</p>
        <div><button type="button" className="library-danger" data-testid="library-folder-delete-confirm" disabled={busy} onClick={() => void confirmDeleteFolder()}>Excluir pasta</button><button type="button" data-testid="library-folder-delete-cancel" autoFocus onClick={() => setConfirmFolder(null)}>Cancelar</button></div></>
        : <><h2 id="library-confirm-title">Remover recurso da biblioteca?</h2><p id="library-confirm-description">“{confirmItem?.item.name}” é usado em {confirmItem?.templateCount} {(confirmItem?.templateCount ?? 0) === 1 ? 'template' : 'templates'}. A remoção tira apenas o item do catálogo; o arquivo gerenciado será preservado.</p>
          <div><button type="button" className="library-danger" data-testid="library-remove-confirm" disabled={busy} onClick={() => void confirmRemove()}>Remover do catálogo</button><button type="button" data-testid="library-remove-cancel" autoFocus onClick={() => setConfirmItem(null)}>Cancelar</button></div></>}
    </section></div>}
  </section>;
}
