import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../src/app/App';
import { useNavigation } from '../src/app/navigation';

beforeEach(() => useNavigation.setState(useNavigation.getInitialState(), true));
afterEach(() => useNavigation.setState(useNavigation.getInitialState(), true));

it('renderiza a estrutura inicial sem canvas ou editor', () => {
  const html = renderToStaticMarkup(<App />);
  expect(html).toContain('Bem-vindo ao InLote');
  expect(html).toContain('Navegação principal');
  expect(html).toContain('1080 × 1440 px');
  expect(html).toContain('1080 × 1920 px');
  expect(html).not.toContain('<canvas');
  expect(html).not.toContain('>Renderização</button>');
  expect(html).toContain('Criar ou editar template');
  expect(html).toContain('indisponíveis nesta etapa');
  expect(html).toContain('aria-label="Recolher navegação"');
  expect(html).toContain('aria-controls="primary-navigation"');
});
it('abre e recolhe o menu lateral mantendo os controles de rota acessíveis', () => {
  const listener = vi.fn(), unsubscribe = useNavigation.subscribe(listener);
  try {
    expect(useNavigation.getState().sidebarOpen).toBe(true);
    useNavigation.getState().toggleSidebar();
    expect(useNavigation.getState().sidebarOpen).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    useNavigation.getState().toggleSidebar();
    expect(useNavigation.getState().sidebarOpen).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);
  } finally { unsubscribe(); }
});
it('prepara navegação local para a tela Sobre', () => {
  const listener = vi.fn();
  const unsubscribe = useNavigation.subscribe(listener);
  try {
    useNavigation.getState().navigate('about');
    expect(useNavigation.getState().route).toBe('about');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ route: 'about' }),
      expect.objectContaining({ route: 'home' }),
    );
    // SSR usa getInitialState: não monta componentes nem acompanha a store.
    // A subscrição React e a tela Sobre são verificadas por cliques no smoke.
    expect(renderToStaticMarkup(<App />)).toContain('Bem-vindo ao InLote');
    expect(useNavigation.getState().route).toBe('about');
    useNavigation.getState().navigate('home');
    expect(useNavigation.getState().route).toBe('home');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ route: 'home' }),
      expect.objectContaining({ route: 'about' }),
    );
  } finally {
    unsubscribe();
  }
});
