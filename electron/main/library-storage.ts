import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { parseWorkspace } from '../../src/domain/workspace';
import { workspaceAssetIds } from '../../src/domain/resources';
import { emptyLibraryIndex, libraryFolderSchema, libraryIdSchema, libraryIndexSchema, libraryItemSchema, libraryNameSchema, LIBRARY_MAX_DEPTH, normalizeLibraryName, type LibraryIndex } from '../../src/domain/library';
import { imageMediaTypeSchema, validateImageBytes, type ImageMediaType } from '../../src/shared/image';
import { StorageError } from './template-storage';

const MAX_INDEX_BYTES = 10 * 1024 * 1024;
const MAX_THUMBNAIL_BYTES = 1024 * 1024;
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const missing = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
const fail = (message: string): never => { throw new StorageError(message); };

export interface LibraryImageStore {
  putImageAsset(id: string, bytes: Uint8Array, mediaType: ImageMediaType): Promise<{ id: string; mediaType: ImageMediaType; width: number; height: number; bytes: number; sha256: string }>;
  getImageAsset(id: string): Promise<{ id: string; bytes: Uint8Array; mediaType: ImageMediaType; width: number; height: number; sha256: string }>;
}
export interface LibraryStorageOptions {
  makeThumbnail: (bytes: Uint8Array, mediaType: ImageMediaType) => Uint8Array;
  beforeIndexPublish?: () => void | Promise<void>;
}
interface IndexState { index: LibraryIndex; bytes: Buffer | null; previousBytes?: Buffer | null; version: string | null; recovered: boolean }
export interface ListLibraryItemsRequest { folderId?: string | null; query?: string; offset: number; limit: number }

/** Catálogo lógico; arquivos físicos são resolvidos somente por IDs sob inlote-data. */
export class LibraryStorage {
  readonly dataRoot: string;
  readonly root: string;
  readonly thumbnailRoot: string;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(dataRoot: string, private assets: LibraryImageStore, private options: LibraryStorageOptions) {
    this.dataRoot = resolve(dataRoot);
    this.root = resolve(this.dataRoot, 'library');
    this.thumbnailRoot = join(this.root, 'thumbnails');
  }
  private serial<T>(action: () => Promise<T>): Promise<T> {
    const result = this.queue.then(action);
    this.queue = result.catch(() => undefined);
    return result;
  }
  private async safeDirectory(path: string, create = false) {
    let created = false;
    if (create) {
      try { await mkdir(path, { mode: 0o700 }); created = true; }
      catch (error) { if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST')) throw error; }
    }
    const stat = await lstat(path);
    if (stat.isSymbolicLink() || !stat.isDirectory()) fail('Diretório da biblioteca inseguro.');
    if (created) {
      const parent = await open(dirname(path), constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      try { await parent.sync(); } finally { await parent.close(); }
    }
    return path;
  }
  async initialize() {
    await this.safeDirectory(this.dataRoot);
    await this.safeDirectory(this.root, true);
    await this.safeDirectory(this.thumbnailRoot, true);
  }
  private async read(path: string, limit: number): Promise<Buffer> {
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > limit) fail('Arquivo gerenciado inválido ou acima do limite.');
      const bytes = Buffer.alloc(stat.size + 1);
      let length = 0;
      while (length < bytes.length) {
        const result = await handle.read(bytes, length, bytes.length - length, null);
        if (!result.bytesRead) break;
        length += result.bytesRead;
      }
      if (length !== stat.size || length > limit) fail('Arquivo alterado durante leitura ou acima do limite.');
      return bytes.subarray(0, length);
    } finally { await handle.close(); }
  }
  private async optional(path: string, limit: number) {
    try { return await this.read(path, limit); }
    catch (error) { if (missing(error)) return null; throw error; }
  }
  private async publishFile(folder: string, filename: string, bytes: Uint8Array, exclusive = false) {
    await this.safeDirectory(this.dataRoot);
    if (folder !== this.dataRoot) await this.safeDirectory(this.root);
    await this.safeDirectory(folder);
    const target = join(folder, filename);
    try {
      const stat = await lstat(target);
      if (stat.isSymbolicLink() || !stat.isFile()) fail('Destino gerenciado inseguro.');
      if (exclusive) fail('Arquivo de recuperação já existe.');
    } catch (error) { if (!missing(error)) throw error; }
    const temporary = join(folder, `.pending-${randomUUID()}`);
    const handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    await rename(temporary, target);
    const dir = await open(folder, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try { await dir.sync(); } finally { await dir.close(); }
  }
  private async currentBytes() {
    const path = join(this.root, 'index.json');
    const bytes = await this.optional(path, MAX_INDEX_BYTES);
    if (bytes) return bytes;
    try {
      const stat = await lstat(path);
      if (stat.isSymbolicLink() || !stat.isFile()) fail('Índice da biblioteca inseguro.');
      if (stat.size > MAX_INDEX_BYTES) fail('Índice acima do limite.');
    } catch (error) { if (!missing(error)) throw error; }
    return null;
  }
  private parse(bytes: Buffer): LibraryIndex {
    try { return libraryIndexSchema.parse(JSON.parse(bytes.toString('utf8'))); }
    catch { return fail('Índice da biblioteca inválido ou corrompido.'); }
  }
  private async load(): Promise<IndexState> {
    await this.safeDirectory(this.dataRoot);
    await this.safeDirectory(this.root);
    const bytes = await this.currentBytes();
    if (bytes) {
      try { return { index: this.parse(bytes), bytes, version: hash(bytes), recovered: false }; }
      catch { /* somente tentar a cópia anterior validada; nunca reparar automaticamente */ }
    }
    const previous = await this.optional(join(this.root, 'index.previous.json'), MAX_INDEX_BYTES);
    if (previous) {
      try { return { index: this.parse(previous), bytes, version: bytes ? hash(bytes) : null, recovered: true }; }
      catch {
        if (bytes) return { index: emptyLibraryIndex(), bytes, previousBytes: previous, version: hash(bytes), recovered: true };
        return { index: emptyLibraryIndex(), bytes: null, previousBytes: previous, version: null, recovered: true };
      }
    }
    if (bytes) return { index: emptyLibraryIndex(), bytes, version: hash(bytes), recovered: true };
    return { index: emptyLibraryIndex(), bytes: null, version: null, recovered: false };
  }
  private async publishIndex(state: IndexState, proposed: LibraryIndex, allowRecovery = false) {
    await this.safeDirectory(this.dataRoot);
    await this.safeDirectory(this.root);
    if (state.recovered && !allowRecovery) fail('A biblioteca foi recuperada. Confirme a recuperação antes de editar o índice.');
    const now = new Date().toISOString();
    const next = libraryIndexSchema.parse({ ...proposed, revision: state.index.revision + 1, updatedAt: now });
    const bytes = Buffer.from(JSON.stringify(next, null, 2) + '\n');
    if (bytes.length > MAX_INDEX_BYTES) fail('Índice da biblioteca acima do limite de 10 MiB.');

    if (state.recovered && allowRecovery && state.bytes) {
      const preserved = `index.invalid-${hash(state.bytes)}.json`;
      const existing = await this.optional(join(this.root, preserved), MAX_INDEX_BYTES);
      if (!existing) await this.publishFile(this.root, preserved, state.bytes, true);
      else if (!existing.equals(state.bytes)) fail('Arquivo de recuperação existente possui conteúdo divergente.');
    }
    if (state.recovered && allowRecovery && state.previousBytes) {
      const preserved = `index.previous-invalid-${hash(state.previousBytes)}.json`;
      const existing = await this.optional(join(this.root, preserved), MAX_INDEX_BYTES);
      if (!existing) await this.publishFile(this.root, preserved, state.previousBytes, true);
      else if (!existing.equals(state.previousBytes)) fail('Arquivo de recuperação existente possui conteúdo divergente.');
    }
    if (!state.recovered && state.bytes) {
      const previousPath = join(this.root, 'index.previous.json');
      const previousBytes = await this.optional(previousPath, MAX_INDEX_BYTES);
      if (previousBytes) {
        try { this.parse(previousBytes); }
        catch {
          const preserved = `index.previous-invalid-${hash(previousBytes)}.json`;
          const existing = await this.optional(join(this.root, preserved), MAX_INDEX_BYTES);
          if (!existing) await this.publishFile(this.root, preserved, previousBytes, true);
          else if (!existing.equals(previousBytes)) fail('Arquivo de recuperação existente possui conteúdo divergente.');
        }
      }
      await this.publishFile(this.root, 'index.previous.json', state.bytes);
    }

    const target = join(this.root, 'index.json'), temporary = join(this.root, `.pending-${randomUUID()}`);
    const handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    await this.options.beforeIndexPublish?.();
    const latest = await this.currentBytes();
    if ((latest ? hash(latest) : null) !== state.version) fail('O índice mudou durante a operação; reabra a biblioteca e tente novamente.');
    if (latest) {
      const stat = await lstat(target);
      if (stat.isSymbolicLink() || !stat.isFile()) fail('Índice da biblioteca inseguro.');
    }
    await rename(temporary, target);
    const dir = await open(this.root, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try { await dir.sync(); } finally { await dir.close(); }
    return next;
  }
  private async change(action: (index: LibraryIndex) => LibraryIndex) {
    const state = await this.load();
    if (state.recovered) fail('A biblioteca foi recuperada. Confirme a recuperação antes de editar o índice.');
    return this.publishIndex(state, action(structuredClone(state.index)));
  }
  private ensureFolder(index: LibraryIndex, id: string | null) {
    if (id !== null && !index.folders.some((folder) => folder.id === id)) fail('Pasta inexistente.');
  }
  private ensureNameAvailable(index: LibraryIndex, name: string, parentId: string | null, exceptId?: string) {
    const key = normalizeLibraryName(name);
    if (index.folders.some((folder) => folder.id !== exceptId && folder.parentId === parentId && normalizeLibraryName(folder.name) === key)) fail('Já existe uma pasta com esse nome nesse nível.');
  }
  private folderDepth(index: LibraryIndex, parentId: string | null) {
    let depth = 0, current = parentId;
    while (current) {
      const parent = index.folders.find((folder) => folder.id === current);
      if (!parent) return fail('Pasta pai inexistente.');
      current = parent.parentId;
      if (++depth > LIBRARY_MAX_DEPTH) fail(`A hierarquia pode ter no máximo ${LIBRARY_MAX_DEPTH} níveis.`);
    }
    return depth;
  }
  private ensureItemNameAvailable(index: LibraryIndex, name: string, folderId: string | null, exceptId?: string) {
    const key = normalizeLibraryName(name);
    if (index.items.some((item) => item.id !== exceptId && item.folderId === folderId && normalizeLibraryName(item.name) === key)) fail('Já existe um item com esse nome nessa pasta.');
  }
  async listLibraryFolders() {
    return this.serial(async () => { const state = await this.load(); return { folders: state.index.folders, revision: state.index.revision, recovered: state.recovered }; });
  }
  async listLibraryItems(request: ListLibraryItemsRequest) {
    return this.serial(async () => {
      const state = await this.load();
      if (request.folderId !== undefined) this.ensureFolder(state.index, request.folderId);
      const query = normalizeLibraryName(request.query ?? '');
      const filtered = state.index.items.filter((item) => (request.folderId === undefined || item.folderId === request.folderId) && normalizeLibraryName(item.name).includes(query));
      return { items: filtered.slice(request.offset, request.offset + request.limit), total: filtered.length, revision: state.index.revision, recovered: state.recovered };
    });
  }
  async createFolder(input: { name: string; parentId: string | null }) {
    return this.serial(async () => {
      const name = libraryNameSchema.parse(input.name), parentId = input.parentId === null ? null : libraryIdSchema.parse(input.parentId);
      const index = await this.change((current) => {
        this.ensureFolder(current, parentId);
        if (this.folderDepth(current, parentId) + 1 > LIBRARY_MAX_DEPTH) fail(`A hierarquia pode ter no máximo ${LIBRARY_MAX_DEPTH} níveis.`);
        this.ensureNameAvailable(current, name, parentId);
        const now = new Date().toISOString(), folder = libraryFolderSchema.parse({ id: randomUUID(), name, parentId, createdAt: now, updatedAt: now });
        return { ...current, folders: [...current.folders, folder] };
      });
      return { revision: index.revision };
    });
  }
  async renameFolder(id: string, inputName: string) {
    return this.serial(async () => {
      const folderId = libraryIdSchema.parse(id), name = libraryNameSchema.parse(inputName);
      const index = await this.change((current) => {
        const found = current.folders.find((folder) => folder.id === folderId); if (!found) return fail('Pasta inexistente.');
        this.ensureNameAvailable(current, name, found.parentId, folderId);
        return { ...current, folders: current.folders.map((folder) => folder.id === folderId ? { ...folder, name, updatedAt: new Date().toISOString() } : folder) };
      });
      return { revision: index.revision };
    });
  }
  async moveFolder(id: string, parentId: string | null) {
    return this.serial(async () => {
      const folderId = libraryIdSchema.parse(id), nextParentId = parentId === null ? null : libraryIdSchema.parse(parentId);
      const index = await this.change((current) => {
        const found = current.folders.find((folder) => folder.id === folderId); if (!found) return fail('Pasta inexistente.');
        this.ensureFolder(current, nextParentId);
        if (nextParentId === folderId) fail('Uma pasta não pode ser movida para dentro de si mesma.');
        let ancestor = nextParentId;
        while (ancestor) {
          if (ancestor === folderId) fail('Movimento criaria ciclo na hierarquia.');
          ancestor = current.folders.find((folder) => folder.id === ancestor)?.parentId ?? null;
        }
        this.folderDepth(current, nextParentId); this.ensureNameAvailable(current, found.name, nextParentId, folderId);
        const descendants = new Set<string>([folderId]);
        let changed = true;
        while (changed) { changed = false; for (const folder of current.folders) if (folder.parentId && descendants.has(folder.parentId) && !descendants.has(folder.id)) { descendants.add(folder.id); changed = true; } }
        const subtreeDepth = Math.max(...[...descendants].map((childId) => {
          let depth = 0, cursor: string | null = childId;
          while (cursor !== folderId) {
            const child = current.folders.find((folder) => folder.id === cursor);
            if (!child?.parentId) return fail('Hierarquia inconsistente.');
            cursor = child.parentId;
            depth++;
          }
          return depth;
        }));
        if (this.folderDepth(current, nextParentId) + 1 + subtreeDepth > LIBRARY_MAX_DEPTH) fail(`A hierarquia pode ter no máximo ${LIBRARY_MAX_DEPTH} níveis.`);
        return { ...current, folders: current.folders.map((folder) => folder.id === folderId ? { ...folder, parentId: nextParentId, updatedAt: new Date().toISOString() } : folder) };
      });
      return { revision: index.revision };
    });
  }
  async deleteFolder(id: string) {
    return this.serial(async () => {
      const folderId = libraryIdSchema.parse(id);
      const index = await this.change((current) => {
        if (!current.folders.some((folder) => folder.id === folderId)) fail('Pasta inexistente.');
        if (current.folders.some((folder) => folder.parentId === folderId) || current.items.some((item) => item.folderId === folderId)) fail('A pasta precisa estar vazia antes de ser excluída.');
        return { ...current, folders: current.folders.filter((folder) => folder.id !== folderId) };
      });
      return { revision: index.revision };
    });
  }
  async importImage(input: { name: string; folderId: string | null; mediaType: ImageMediaType; bytes: Uint8Array }) {
    return this.serial(async () => {
      const name = libraryNameSchema.parse(input.name), folderId = input.folderId === null ? null : libraryIdSchema.parse(input.folderId);
      const mediaType = imageMediaTypeSchema.parse(input.mediaType), inspected = validateImageBytes(input.bytes, mediaType);
      const bytes = new Uint8Array(input.bytes), sha256 = hash(bytes);
      const state = await this.load();
      if (state.recovered) fail('A biblioteca foi recuperada. Confirme a recuperação antes de importar.');
      this.ensureFolder(state.index, folderId);
      const duplicate = state.index.items.find((item) => item.sha256 === sha256 && item.mediaType === mediaType);
      if (duplicate) {
        await this.assets.getImageAsset(duplicate.assetId);
        return { status: 'duplicate' as const, item: duplicate, revision: state.index.revision };
      }
      this.ensureItemNameAvailable(state.index, name, folderId);
      const assetId = `img-${sha256}`;
      const asset = await this.assets.putImageAsset(assetId, bytes, mediaType);
      if (asset.width !== inspected.width || asset.height !== inspected.height || asset.sha256 !== sha256) fail('Metadados da imagem divergentes.');
      try {
        await this.safeDirectory(this.thumbnailRoot, true);
        const thumbnail = this.options.makeThumbnail(bytes, mediaType);
        const thumbSize = validateImageBytes(thumbnail, 'image/png');
        if (thumbSize.width > 256 || thumbSize.height > 256 || thumbnail.length > MAX_THUMBNAIL_BYTES) fail('Miniatura acima do limite.');
        const existing = await this.optional(join(this.thumbnailRoot, `${assetId}.png`), MAX_THUMBNAIL_BYTES);
        if (!existing) await this.publishFile(this.thumbnailRoot, `${assetId}.png`, thumbnail, true);
      } catch { /* Miniatura derivada: sua falha não invalida o original nem o item. */ }
      const now = new Date().toISOString();
      const item = libraryItemSchema.parse({ id: randomUUID(), assetId, name, folderId, mediaType, width: asset.width, height: asset.height, bytes: asset.bytes, sha256, createdAt: now, updatedAt: now });
      const index = await this.publishIndex(state, { ...state.index, items: [...state.index.items, item] });
      return { status: 'created' as const, item, revision: index.revision };
    });
  }
  async renameItem(id: string, inputName: string) {
    return this.serial(async () => {
      const itemId = libraryIdSchema.parse(id), name = libraryNameSchema.parse(inputName);
      const index = await this.change((current) => {
        const found = current.items.find((item) => item.id === itemId); if (!found) return fail('Item inexistente.');
        this.ensureItemNameAvailable(current, name, found.folderId, itemId);
        return { ...current, items: current.items.map((item) => item.id === itemId ? { ...item, name, updatedAt: new Date().toISOString() } : item) };
      });
      return { revision: index.revision };
    });
  }
  async moveItem(id: string, folderId: string | null) {
    return this.serial(async () => {
      const itemId = libraryIdSchema.parse(id), nextFolderId = folderId === null ? null : libraryIdSchema.parse(folderId);
      const index = await this.change((current) => {
        this.ensureFolder(current, nextFolderId);
        const found = current.items.find((item) => item.id === itemId); if (!found) return fail('Item inexistente.');
        this.ensureItemNameAvailable(current, found.name, nextFolderId, itemId);
        return { ...current, items: current.items.map((item) => item.id === itemId ? { ...item, folderId: nextFolderId, updatedAt: new Date().toISOString() } : item) };
      });
      return { revision: index.revision };
    });
  }
  async removeItem(id: string) {
    return this.serial(async () => {
      const itemId = libraryIdSchema.parse(id);
      const index = await this.change((current) => {
        if (!current.items.some((item) => item.id === itemId)) fail('Item inexistente.');
        return { ...current, items: current.items.filter((item) => item.id !== itemId) };
      });
      return { revision: index.revision };
    });
  }
  async getImage(id: string) {
    return this.serial(async () => {
      const itemId = libraryIdSchema.parse(id), state = await this.load(), item = state.index.items.find((entry) => entry.id === itemId);
      if (!item) return fail('Item inexistente na biblioteca.');
      const image = await this.assets.getImageAsset(item.assetId);
      if (image.mediaType !== item.mediaType || image.width !== item.width || image.height !== item.height || image.bytes.length !== item.bytes || image.sha256 !== item.sha256) fail('Recurso da biblioteca inconsistente.');
      return { id: item.id, mediaType: image.mediaType, bytes: image.bytes };
    });
  }
  async getThumbnail(id: string) {
    return this.serial(async () => {
      const itemId = libraryIdSchema.parse(id), state = await this.load(), item = state.index.items.find((entry) => entry.id === itemId);
      if (!item) return fail('Item inexistente na biblioteca.');
      await this.safeDirectory(this.thumbnailRoot, true);
      const filename = `${item.assetId}.png`, path = join(this.thumbnailRoot, filename);
      let bytes: Buffer | null = null;
      try { bytes = await this.optional(path, MAX_THUMBNAIL_BYTES); }
      catch (error) {
        const stat = await lstat(path).catch(() => null);
        if (stat?.isSymbolicLink() || (stat && !stat.isFile())) fail('Miniatura gerenciada insegura.');
        if (!(error instanceof Error)) throw error;
      }
      if (bytes) {
        try {
          const dimensions = validateImageBytes(bytes, 'image/png');
          if (dimensions.width <= 256 && dimensions.height <= 256) return { id: item.id, png: new Uint8Array(bytes) };
        } catch { /* cache inválido: reconstruir do original íntegro */ }
      }
      const image = await this.assets.getImageAsset(item.assetId);
      if (image.sha256 !== item.sha256) fail('Recurso da biblioteca inconsistente.');
      const thumbnail = this.options.makeThumbnail(image.bytes, image.mediaType), size = validateImageBytes(thumbnail, 'image/png');
      if (size.width > 256 || size.height > 256 || thumbnail.length > MAX_THUMBNAIL_BYTES) fail('Miniatura acima do limite.');
      await this.publishFile(this.thumbnailRoot, filename, thumbnail);
      return { id: item.id, png: thumbnail };
    });
  }
  async getItemUsage(id: string) {
    return this.serial(async () => {
      const itemId = libraryIdSchema.parse(id), state = await this.load(), item = state.index.items.find((entry) => entry.id === itemId);
      if (!item) return fail('Item inexistente na biblioteca.');
      const templatesRoot = join(dirname(this.root), 'templates');
      await this.safeDirectory(templatesRoot);
      const entries = await readdir(templatesRoot, { withFileTypes: true }), used = new Set<string>();
      for (const entry of entries) {
        if (!entry.isDirectory() || !libraryIdSchema.safeParse(entry.name).success) continue;
        const folder = join(templatesRoot, entry.name);
        try { await this.safeDirectory(folder); } catch { continue; }
        for (const filename of ['document.json', 'previous.json']) {
          let bytes: Buffer | null;
          try { bytes = await this.optional(join(folder, filename), MAX_INDEX_BYTES); } catch { continue; }
          if (!bytes) continue;
          try {
            const document = parseWorkspace(JSON.parse(bytes.toString('utf8')));
            if (workspaceAssetIds(document).includes(item.assetId)) used.add(entry.name);
          } catch { /* somente documentos válidos entram na contagem informativa */ }
        }
      }
      return { itemId: item.id, templateCount: used.size };
    });
  }
  async confirmRecovery() {
    return this.serial(async () => {
      const state = await this.load();
      if (!state.recovered) return { revision: state.index.revision };
      const index = await this.publishIndex(state, state.index, true);
      return { revision: index.revision };
    });
  }
}
