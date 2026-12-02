import { expect, it } from 'vitest';
import type { LibraryFolder } from '../src/domain/library';
import { folderBreadcrumb, folderDescendantIds, folderMoveTargets, thumbnailDataUrl } from '../src/features/library/library-model';

const folders: LibraryFolder[] = [
  { id: 'furniture', name: 'Móveis', parentId: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'chairs', name: 'Cadeiras', parentId: 'furniture', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'products', name: 'Produtos', parentId: 'chairs', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'beauty', name: 'Beleza', parentId: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
];

it('monta caminho e opções de movimentação sem incluir a pasta ou suas descendentes', () => {
  expect(folderBreadcrumb(folders, 'products').map((folder) => folder.name)).toEqual(['Móveis', 'Cadeiras', 'Produtos']);
  expect(folderBreadcrumb(folders, null)).toEqual([]);
  expect(folderDescendantIds(folders, 'chairs')).toEqual(new Set(['chairs', 'products']));
  expect(folderMoveTargets(folders, 'chairs').map((folder) => folder.id)).toEqual(['furniture', 'beauty']);
});

it('codifica miniaturas como PNG local, sem caminhos ou URLs de rede', () => {
  expect(thumbnailDataUrl(new Uint8Array([1, 2, 3]))).toBe('data:image/png;base64,AQID');
});
