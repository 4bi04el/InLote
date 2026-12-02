import { useEffect } from 'react';
import { listTemplates, newTemplate, openTemplate, useTemplateSession } from './session';
export default function Templates() {
  const state = useTemplateSession();
  useEffect(() => { void listTemplates(); }, []);
  return <section className="welcome template-list" aria-label="Templates salvos" data-testid="template-list"><h1>Meus templates</h1>
    <button className="primary-button" disabled={state.busy} onClick={newTemplate}>Novo template</button>
    <button disabled={state.busy} onClick={() => void listTemplates()}>Atualizar lista</button>
    <p role="status">{state.message || (state.busy ? 'Lendo armazenamento local…' : '')}</p>
    {!state.busy && !state.templates.length && <p>Nenhum template salvo.</p>}
    <ul>{state.templates.map((item) => <li key={item.id} data-template-id={item.id}><strong>{item.name}</strong>
      <p>Criado: {item.createdAt ? new Date(item.createdAt).toLocaleString('pt-BR') : 'indisponível'} · Atualizado: {item.updatedAt ? new Date(item.updatedAt).toLocaleString('pt-BR') : 'indisponível'}</p>
      {item.status !== 'ready' && <p>{item.status === 'recovered' ? 'Versão anterior recuperável' : 'Documento inválido ou recursos indisponíveis'}</p>}
      <button data-testid="template-open" disabled={state.busy || item.status === 'unavailable'} onClick={() => void openTemplate(item.id)}>Abrir {item.name}</button>
    </li>)}</ul>
  </section>;
}
