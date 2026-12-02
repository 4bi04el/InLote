import type { Format, VisualElement } from '../../domain/documents';
import type { Workspace } from '../../domain/workspace';
import type { AssetManifest } from '../../rendering/assets';
import { useWorkspace } from './workspace-store';
import { Field } from './Properties';

export function DynamicFields({ workspace, board, element, assets, perform }: {
  workspace: Workspace; board: Format; element: VisualElement; assets: AssetManifest; perform: (action: () => void) => void;
}) {
  if (element.type === 'shape') return <section className="dynamic-fields"><h2>Dados do elemento</h2><p className="editor-hint">Forma fixa. Campos de conteúdo aceitam texto ou imagem.</p></section>;
  const field = workspace.dynamicFields.find((entry) => entry.id === element.binding?.fieldId);
  const compatible = workspace.dynamicFields.filter((entry) => entry.dataType === (element.type === 'text' ? 'text' : 'image') && (entry.scope === 'shared' || entry.scope === board));
  function update(patch: Parameters<ReturnType<typeof useWorkspace.getState>['updateField']>[1]) {
    if (field) perform(() => useWorkspace.getState().updateField(field.id, patch));
  }
  return <section className="dynamic-fields" aria-label="Campos dinâmicos">
    <h2>Dados do elemento</h2>
    <fieldset disabled={element.locked} className="property-fields">
      <label>Conteúdo<select aria-label="Modo do elemento" value={field ? 'dynamic' : 'fixed'} onChange={(event) => perform(() => {
        if (event.target.value === 'dynamic') useWorkspace.getState().createField(board, element.id);
        else useWorkspace.getState().link(board, element.id, null);
      })}><option value="fixed">Fixo</option><option value="dynamic">Dinâmico</option></select></label>
      {compatible.length > 0 && <label>Vincular campo existente<select aria-label="Vincular campo existente" value={field?.id ?? ''} onChange={(event) => { const id = event.target.value; if (id) perform(() => useWorkspace.getState().link(board, element.id, id)); }}>
        <option value="">Escolha um campo</option>{compatible.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.key}</option>)}
      </select></label>}
      {field && <>
        <Field label="Nome do campo" value={field.name} commit={(name) => update({ name })} />
        <Field label="Chave do campo" value={field.key} commit={(key) => update({ key })} />
        <label>Identificador estável<input aria-label="Identificador estável" readOnly value={field.id} /></label>
        <p className="editor-hint">Tipo: {field.dataType === 'text' ? 'texto' : 'imagem'}. A identidade do campo não muda ao editar seu nome.</p>
        <label>Disponível em<select aria-label="Escopo do campo" value={field.scope} onChange={(event) => update({ scope: event.target.value as 'shared' | 'feed' | 'story' })}>
          <option value="shared">Feed e Story</option><option value="feed">Somente Feed</option><option value="story">Somente Story</option>
        </select></label>
        {field.dataType === 'text' ? <>
          <Field label="Valor padrão do campo" value={field.defaultValue} multiline commit={(defaultValue) => update({ defaultValue })} />
          <Field label="Limite de caracteres" type="number" value={field.maxLength ?? ''} commit={(value) => update({ maxLength: value.trim() ? Number(value) : undefined })} />
        </> : <label>Imagem padrão<select aria-label="Imagem padrão do campo" value={field.defaultValue ?? ''} onChange={(event) => update({ defaultValue: event.target.value || null })}>
          <option value="">Sem imagem padrão</option>{Object.keys(assets).map((id, index) => <option key={id} value={id}>{id === 'demo-landscape' ? 'Imagem de exemplo' : `Imagem local ${index}`}</option>)}
        </select></label>}
        <label className="checkbox-field"><input type="checkbox" aria-label="Campo obrigatório" checked={field.required} onChange={(event) => update({ required: event.target.checked })} />Obrigatório</label>
        <p className="editor-hint">O campo é a única fonte do valor deste conteúdo. Alterar o vínculo ou escolher Fixo afeta todas as instâncias deste conteúdo. Para fixar apenas esta instância, use “Desvincular esta instância”. A aparência permanece independente.</p>
      </>}
    </fieldset>
  </section>;
}
