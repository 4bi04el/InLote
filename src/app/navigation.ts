import { create } from 'zustand';

export type Route = 'home' | 'about' | 'render' | 'editor' | 'templates' | 'library';
interface Navigation { route: Route; sidebarOpen: boolean; navigate: (route: Route) => void; toggleSidebar: () => void }
export const useNavigation = create<Navigation>((set) => ({
  route: 'home', sidebarOpen: true, navigate: (route) => set({ route }), toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));
