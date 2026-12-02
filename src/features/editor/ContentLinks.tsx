import { useState } from 'react';
import type { Format } from '../../domain/documents';
import { contentFor, contentUsages, type VisualInstance, type Workspace } from '../../domain/workspace';
import type { AssetManifest } from '../../rendering/assets';
import { useWorkspace } from './workspace-store';
import { useWorkspaceUi } from './workspace-ui';
import { Field } from './Properties';

export function ContentLinks({ workspace, board, element, assets, perform, replaceImage }: {
  workspace: Workspace; board: Format; element: VisualInstance; assets: AssetManifest;
  perform: (action: () => void) => void; replaceImage: (file: File) => void;
}) {
  const [source, setSource] = useState('');
  const content = contentFor(workspace, element);
  if (!content) return <section className="content-links"><h2>Reutilização</h2><p className="editor-hint">Formas mantêm geometria e estilos independentes. Não possuem conteúdo de texto ou imagem para vincular.</p>
    <button type="button" disabled={element.locked} onClick={() => perform(() => { useWorkspace.getState().copyDecoration(board, element.id); })}>Copiar forma para a outra prancheta (independente)</button></section>;
  const usages = contentUsages(workspace, content.id);
  const candidates = (['feed', 'story'] as const).flatMap((boardId) => workspace.artboards[boardId].elements
    .filter((entry) => entry.id !== element.id && entry.type === element.type && entry.type !== 'shape' && entry.contentId !== content.id)
    .map((entry) => ({ boardId, element: entry })));
  const state = useWorkspace.getState();
  return <section className="content-links" aria-label="Conteúdo vinculado">
    <h2>{usages.length > 1 ? 'Conteúdo vinculado' : 'Conteúdo independente'}</h2>
    <fieldset disabled={element.locked} className="property-fields">
      <Field label="Nome do conteúdo" value={content.name} commit={(name) => perform(() => state.renameContent(board, element.id, name))} />
      <label>ID do conteúdo<input aria-label="ID do conteúdo" readOnly value={content.id} /></label>
      <p className="editor-hint">{content.source.kind === 'field' ? 'Valor fornecido pelo campo dinâmico. Edite o campo abaixo.' : 'Valor fixo compartilhável. Editar o texto ou substituir a imagem atualiza todas as instâncias deste conteúdo.'}</p>
      {element.type === 'image' && <>
        <label>Recurso local<select aria-label="Imagem do conteúdo" value={content.source.kind === 'fixed' ? content.source.value ?? '' : workspace.dynamicFields.find((field) => content.source.kind === 'field' && field.id === content.source.fieldId)?.defaultValue ?? ''}
          onChange={(event) => perform(() => state.patch(board, element.id, { assetId: event.target.value || null }))}>
          <option value="">Sem imagem</option>{Object.keys(assets).map((id, index) => <option key={id} value={id}>{id === 'demo-landscape' ? 'Imagem de exemplo' : `Imagem local ${index}`}</option>)}
        </select></label>
        <label className="file-picker">Substituir PNG do conteúdo<input aria-label="Substituir PNG do conteúdo" type="file" accept="image/png,.png" onChange={(event) => {
          const file = event.target.files?.[0]; event.target.value = ''; if (file) replaceImage(file);
        }} /></label>
      </>}
      <button data-testid="content-create-linked-version" type="button" onClick={() => perform(() => { state.createLinkedVersion(board, element.id); })}>Criar versão vinculada na outra prancheta</button>
      <button data-testid="content-unlink-instance" type="button" disabled={usages.length < 2 && content.source.kind === 'fixed'} onClick={() => perform(() => state.unlinkContent(board, element.id))}>Desvincular esta instância</button>
      {candidates.length > 0 && <>
        <label>Usar conteúdo de<select aria-label="Origem do conteúdo" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="">Escolha um elemento compatível</option>{candidates.map(({ boardId, element: entry }) => <option key={entry.id} value={entry.id}>{boardId === 'feed' ? 'Feed' : 'Story'} · {entry.name}</option>)}
        </select></label>
        <p className="editor-hint">Ao vincular, o conteúdo da origem escolhida substitui o desta instância. Outros vínculos anteriores permanecem intactos. A aparência não muda.</p>
        <button type="button" disabled={!candidates.some((entry) => entry.element.id === source)} onClick={() => perform(() => {
          const origin = candidates.find((entry) => entry.element.id === source);
          if (origin) { state.linkElements(board, element.id, origin.boardId, origin.element.id); setSource(''); }
        })} data-testid="content-link-selected">Vincular ao conteúdo escolhido</button>
      </>}
    </fieldset>
    <p className="editor-hint">Utilizado em {usages.length} instância(s):</p>
    <ul aria-label="Usos do conteúdo">{usages.map((usage) => <li key={usage.id}><button type="button" onClick={() => useWorkspaceUi.getState().select(usage.boardId, usage.id, workspace)}>{usage.boardId === 'feed' ? 'Feed' : 'Story'} · {usage.name}</button></li>)}</ul>
    <p className="editor-hint">Desvincular congela o valor atual só nesta instância. Excluir uma instância preserva as demais. Duplicar cria uma cópia independente.</p>
  </section>;
}
