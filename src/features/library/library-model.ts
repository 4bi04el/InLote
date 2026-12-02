import type { LibraryFolder } from '../../domain/library';

export function folderDescendantIds(folders: LibraryFolder[], folderId: string) {
  const descendants = new Set<string>([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of folders) {
      if (folder.parentId && descendants.has(folder.parentId) && !descendants.has(folder.id)) {
        descendants.add(folder.id);
        changed = true;
      }
    }
  }
  return descendants;
}

export function folderMoveTargets(folders: LibraryFolder[], folderId: string) {
  const descendants = folderDescendantIds(folders, folderId);
  return folders.filter((folder) => !descendants.has(folder.id));
}

export function folderBreadcrumb(folders: LibraryFolder[], folderId: string | null) {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const trail: LibraryFolder[] = [];
  let current = folderId ? byId.get(folderId) : undefined;
  while (current && trail.length < folders.length) {
    trail.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return trail;
}

export function thumbnailDataUrl(bytes: Uint8Array) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}
