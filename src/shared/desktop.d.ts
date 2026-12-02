import type { InLoteApi } from '../../electron/ipc/contracts';

declare global {
  interface Window { readonly inlote?: InLoteApi }
}
export {};
