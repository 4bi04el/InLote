import type { Workspace } from './workspace';
/** Inclui campos sem instância: seus padrões continuam reutilizáveis no documento. */
export function workspaceAssetIds(document: Workspace): string[] {
  return [...new Set([
    ...document.contents.flatMap((content) => content.type === 'image' && content.source.kind === 'fixed' && content.source.value ? [content.source.value] : []),
    ...document.dynamicFields.flatMap((field) => field.dataType === 'image' && field.defaultValue ? [field.defaultValue] : []),
  ])];
}
