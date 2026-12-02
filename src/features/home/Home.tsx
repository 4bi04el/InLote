export function Home({ onOpenEditor }: { onOpenEditor?: () => void }) {
  return <section className="welcome" aria-labelledby="welcome-title">
    <span className="eyebrow">SEU ESPAÇO DE CRIAÇÃO LOCAL</span>
    <h1 id="welcome-title">Bem-vindo ao InLote</h1>
    <p>Uma base para criar uma vez e publicar em lote.</p>
    <div className="foundation">
      <span className="status-dot" aria-hidden="true" />
      <div><strong>Um template, duas pranchetas</strong><p>Edite Feed e Story lado a lado, com aparência independente e campos compartilhados.</p></div>
    </div>
    {onOpenEditor && <button className="primary-button home-editor-button" onClick={onOpenEditor}>Criar ou editar template</button>}
    <p className="editor-hint">Salve e reabra seus templates em Meus templates. Biblioteca de elementos e produção em lote: indisponíveis nesta etapa.</p>
    <div className="formats" aria-label="Formatos previstos">
      <div><strong>Feed</strong><span>1080 × 1440 px</span></div>
      <div><strong>Story</strong><span>1080 × 1920 px</span></div>
    </div>
  </section>;
}
