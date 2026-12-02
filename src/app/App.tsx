import { lazy, Suspense, useEffect, useState } from 'react';
import type { AppInfo } from '../../electron/ipc/contracts';
import { Home } from '../features/home/Home';
import { useNavigation } from './navigation';
import { subscribeCloseProtection } from '../features/templates/session';

const RenderDemo = lazy(() => import('../features/render-demo/RenderDemo'));
const Templates = lazy(() => import('../features/templates/Templates'));
const Editor = lazy(() => import('../features/editor/Editor'));
const Library = lazy(() => import('../features/library/Library'));

export function App() {
  const { route, navigate, sidebarOpen, toggleSidebar } = useNavigation();
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const api = window.inlote;
    if (!api) { setError(true); return; }
    api.getAppInfo().then((value) => { if (active) setInfo(value); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  useEffect(subscribeCloseProtection, []);
  useEffect(() => {
    const diagnostic = () => navigate('render');
    window.addEventListener('inlote:diagnostic-render', diagnostic);
    return () => window.removeEventListener('inlote:diagnostic-render', diagnostic);
  }, [navigate]);
  return <div className={`app-shell ${sidebarOpen ? 'navigation-open' : 'navigation-closed'}`} data-testid="app-shell">
    <aside className="sidebar" data-testid="application-sidebar" aria-hidden={!sidebarOpen}>
      <div className="wordmark"><span className="brand-mark" aria-hidden="true">iL</span>InLote</div>
      <span className="sidebar-label">ESPAÇO DE TRABALHO</span>
      <nav id="primary-navigation" data-testid="primary-navigation" aria-label="Navegação principal" inert={!sidebarOpen}>
        <button data-testid="nav-home" aria-current={route === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>Início</button>
        <button data-testid="nav-editor" aria-current={route === 'editor' ? 'page' : undefined} onClick={() => navigate('editor')}>Editor visual</button>
        <button data-testid="nav-templates" aria-current={route === 'templates' ? 'page' : undefined} onClick={() => navigate('templates')}>Meus templates</button>
        <button data-testid="nav-library" aria-current={route === 'library' ? 'page' : undefined} onClick={() => navigate('library')}>Biblioteca</button>
        <button data-testid="nav-about" aria-current={route === 'about' ? 'page' : undefined} onClick={() => navigate('about')}>Sobre o InLote</button>
      </nav>
      <div className="sidebar-footer"><span>Local no seu Linux</span><small>{info ? `Versão ${info.version}` : 'Versão indisponível'}</small></div>
    </aside>
    <main>
      <header className="topbar"><div className="topbar-title-group">
        <button data-testid="navigation-toggle" className="navigation-toggle" aria-label={sidebarOpen ? 'Recolher navegação' : 'Expandir navegação'} aria-expanded={sidebarOpen} aria-controls="primary-navigation" onClick={toggleSidebar}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        <span>{route === 'home' ? 'Início' : route === 'editor' ? 'Editar template' : route === 'templates' ? 'Meus templates' : route === 'library' ? 'Biblioteca' : route === 'render' ? 'Diagnóstico de renderização' : 'Sobre o InLote'}</span>
      </div><span className="local-badge">Uso local</span></header>
      {error && <p className="error" role="alert">Não foi possível conectar à integração desktop. Abra o aplicativo pelo Electron.</p>}
      {route === 'home' ? <Home onOpenEditor={() => navigate('editor')} /> : route === 'editor' ? <Suspense fallback={<p className="render-feedback">Preparando editor…</p>}><Editor /></Suspense> : route === 'templates' ? <Suspense fallback={<p>Preparando templates…</p>}><Templates /></Suspense> : route === 'library' ? <Suspense fallback={<p className="render-feedback">Preparando biblioteca…</p>}><Library /></Suspense> : route === 'render' ? <Suspense fallback={<p className="render-feedback">Preparando renderizador…</p>}><RenderDemo /></Suspense> : <section className="welcome"><span className="eyebrow">SOBRE</span><h1>InLote</h1><p>Templates reutilizáveis e publicações em lote, no seu computador.</p><p>{info ? `Versão ${info.version} · Linux` : 'Informações da versão indisponíveis.'}</p><p>Etapa 1 — Fundação técnica. Sem serviços externos.</p></section>}
    </main>
  </div>;
}
