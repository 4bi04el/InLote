import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { imageDimensions, validateImageBytes } from '../src/shared/image';
import { libraryIndexSchema } from '../src/domain/library';
import { LibraryStorage } from '../electron/main/library-storage';
import { TemplateStorage } from '../electron/main/template-storage';
import { createWorkspaceStore } from '../src/features/editor/workspace-store';

const homes: string[] = [];
const pngFixture = new Uint8Array(await readFile('tests/fixtures/library-test.png'));
const jpegFixture = new Uint8Array(await readFile('tests/fixtures/library-test.jpg'));
async function setup(beforeIndexPublish?: () => void) {
  const home = await mkdtemp(join(tmpdir(), 'inlote-library-test-')); homes.push(home);
  const assets = new TemplateStorage(home, {
    validatePng(bytes) { imageDimensions(bytes, 'image/png'); },
    validateImage(bytes, type) { return imageDimensions(bytes, type); },
  });
  await assets.initialize();
  const library = new LibraryStorage(assets.root, assets, { makeThumbnail: () => pngFixture, beforeIndexPublish });
  await library.initialize();
  return { home, assets, library };
}
afterEach(async () => { await Promise.all(homes.splice(0).map((home) => rm(home, { recursive: true, force: true }))); });

describe('Domínio da Biblioteca Local', () => {
  it('valida índice versionado, IDs separados, pais existentes, nomes irmãos e ciclos', () => {
    const now = new Date().toISOString();
    const index = { schemaVersion: 1, revision: 1, createdAt: now, updatedAt: now,
      folders: [{ id: 'folder-a', name: 'Móveis', parentId: null, createdAt: now, updatedAt: now }, { id: 'folder-b', name: 'Cadeiras', parentId: 'folder-a', createdAt: now, updatedAt: now }], items: [] };
    expect(libraryIndexSchema.safeParse(index).success).toBe(true);
    expect(libraryIndexSchema.safeParse({ ...index, folders: [...index.folders, { ...index.folders[1], id: 'folder-c', name: 'cadeiras' }] }).success).toBe(false);
    expect(libraryIndexSchema.safeParse({ ...index, folders: index.folders.map((folder) => folder.id === 'folder-a' ? { ...folder, parentId: 'folder-b' } : folder) }).success).toBe(false);
    expect(libraryIndexSchema.safeParse({ ...index, folders: index.folders.map((folder) => folder.id === 'folder-b' ? { ...folder, parentId: 'missing' } : folder) }).success).toBe(false);
    const item = { id: 'library-entry', assetId: 'binary-id', name: 'Cadeira', folderId: 'folder-b', mediaType: 'image/jpeg', width: 8, height: 4, bytes: jpegFixture.length, sha256: 'a'.repeat(64), createdAt: now, updatedAt: now };
    expect(libraryIndexSchema.safeParse({ ...index, items: [item] }).success).toBe(true);
    expect(libraryIndexSchema.safeParse({ ...index, items: [{ ...item, id: item.assetId }] }).success).toBe(true);
    expect(libraryIndexSchema.safeParse({ ...index, folders: [{ ...index.folders[0], name: '../outside' }] }).success).toBe(false);
  });
  it('reconhece dimensões JPEG e rejeita assinatura/MIME divergentes e dimensões fora do limite', () => {
    expect(validateImageBytes(jpegFixture, 'image/jpeg')).toMatchObject({ mediaType: 'image/jpeg', width: 8, height: 4 });
    expect(() => validateImageBytes(jpegFixture, 'image/png')).toThrow();
    expect(() => validateImageBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 'image/jpeg')).toThrow();
    const oversized = new Uint8Array(pngFixture); new DataView(oversized.buffer).setUint32(16, 9000);
    expect(() => validateImageBytes(oversized, 'image/png')).toThrow('resolução');
  });
});

describe('Persistência e operações da biblioteca', () => {
  it('cria, lista, renomeia e move pastas e itens; bloqueia ciclos e exclusão não vazia', async () => {
    const { library } = await setup();
    await library.createFolder({ name: 'Móveis', parentId: null });
    const root = (await library.listLibraryFolders()).folders[0];
    await library.createFolder({ name: 'Cadeiras', parentId: root.id });
    const child = (await library.listLibraryFolders()).folders.find((folder) => folder.parentId === root.id)!;
    await expect(library.moveFolder(root.id, child.id)).rejects.toThrow('ciclo');
    await expect(library.deleteFolder(root.id)).rejects.toThrow('vazia');
    const imported = await library.importImage({ name: 'Produto.jpg', folderId: child.id, mediaType: 'image/jpeg', bytes: jpegFixture });
    expect(imported.status).toBe('created');
    if (imported.status !== 'created') return;
    expect(imported.item.id).not.toBe(imported.item.assetId);
    const assetId = imported.item.assetId;
    await library.renameItem(imported.item.id, 'Cadeira azul.jpg');
    await library.moveItem(imported.item.id, root.id);
    await library.renameFolder(root.id, 'Casa');
    await library.moveFolder(child.id, null);
    const current = await library.listLibraryItems({ folderId: root.id, query: 'AZUL', offset: 0, limit: 100 });
    expect(current.items[0]).toMatchObject({ id: imported.item.id, assetId, name: 'Cadeira azul.jpg', folderId: root.id });
    expect((await library.listLibraryItems({ folderId: child.id, offset: 0, limit: 100 })).items).toEqual([]);
    await library.removeItem(imported.item.id);
    await library.deleteFolder(root.id);
    await library.deleteFolder(child.id);
  });
  it('permite até 16 níveis de pastas e rejeita o nível seguinte', async () => {
    const { library } = await setup();
    let parentId: string | null = null;
    for (let depth = 1; depth <= 16; depth++) {
      await library.createFolder({ name: `Nível ${depth}`, parentId });
      parentId = (await library.listLibraryFolders()).folders.find((folder) => folder.name === `Nível ${depth}`)!.id;
    }
    await expect(library.createFolder({ name: 'Nível 17', parentId })).rejects.toThrow('16 níveis');
  });
  it('importa PNG/JPEG originais, deduplica, resolve binário e gera/reconstrói miniaturas', async () => {
    const { library, assets } = await setup();
    const png = await library.importImage({ name: 'Textura.png', folderId: null, mediaType: 'image/png', bytes: pngFixture });
    const jpeg = await library.importImage({ name: 'Foto.jpg', folderId: null, mediaType: 'image/jpeg', bytes: jpegFixture });
    expect(png.status).toBe('created'); expect(jpeg.status).toBe('created');
    if (png.status !== 'created' || jpeg.status !== 'created') return;
    expect(png.item.id).not.toBe(png.item.assetId); expect(jpeg.item.id).not.toBe(jpeg.item.assetId);
    expect(await library.importImage({ name: 'Outra cópia.jpg', folderId: null, mediaType: 'image/jpeg', bytes: jpegFixture })).toMatchObject({ status: 'duplicate', item: { id: jpeg.item.id } });
    expect(await library.getImage(jpeg.item.id)).toEqual({ id: jpeg.item.id, mediaType: 'image/jpeg', bytes: jpegFixture });
    expect(imageDimensions((await library.getThumbnail(jpeg.item.id)).png, 'image/png')).toEqual({ width: 8, height: 4 });
    await unlink(join(library.thumbnailRoot, `${jpeg.item.assetId}.png`));
    expect(imageDimensions((await library.getThumbnail(jpeg.item.id)).png, 'image/png')).toEqual({ width: 8, height: 4 });
    expect((await assets.getImageAsset(jpeg.item.assetId)).bytes).toEqual(jpegFixture);
    const workspace = createWorkspaceStore(); workspace.getState().add('feed', 'image', jpeg.item.assetId);
    await expect(assets.saveTemplate(workspace.getState().document, null, false)).rejects.toThrow('PNG');
    const reopened = new LibraryStorage(assets.root, assets, { makeThumbnail: () => pngFixture }); await reopened.initialize();
    expect((await reopened.listLibraryItems({ offset: 0, limit: 100 })).items.map((item) => item.id)).toContain(jpeg.item.id);
  });
  it('preserva assets PNG antigos schema 1 e mantém referências V3 ao renomear, mover e remover do catálogo', async () => {
    const { library, assets } = await setup();
    const imported = await library.importImage({ name: 'Foto.png', folderId: null, mediaType: 'image/png', bytes: pngFixture });
    if (imported.status !== 'created') throw new Error('Fixture inesperadamente duplicada.');
    const oldId = 'legacy-png'; await assets.putAsset(oldId, pngFixture);
    expect((await assets.getImageAsset(oldId)).mediaType).toBe('image/png');
    const store = createWorkspaceStore(); store.getState().add('feed', 'image', imported.item.assetId);
    const saved = await assets.saveTemplate(store.getState().document, null, false);
    const secondSaved = await assets.saveTemplate({ ...saved.document, name: 'Outra revisão' }, saved.version, false);
    await library.renameItem(imported.item.id, 'Novo nome.png');
    const folder = await library.createFolder({ name: 'Outra pasta', parentId: null });
    expect(folder.revision).toBeGreaterThan(1);
    const destination = (await library.listLibraryFolders()).folders.find((entry) => entry.name === 'Outra pasta')!;
    await library.moveItem(imported.item.id, destination.id);
    expect(await library.getItemUsage(imported.item.id)).toEqual({ itemId: imported.item.id, templateCount: 1 });
    await library.removeItem(imported.item.id);
    expect(await library.listLibraryItems({ offset: 0, limit: 100 })).toMatchObject({ items: [], total: 0 });
    expect((await assets.openTemplate(saved.document.id)).document).toEqual(secondSaved.document);
    expect((await assets.getImageAsset(imported.item.assetId)).bytes).toEqual(pngFixture);
  });
  it('recupera índice anterior explicitamente e conserva cópia byte-a-byte do índice corrompido', async () => {
    const { library } = await setup();
    await library.createFolder({ name: 'Primeira', parentId: null });
    await library.createFolder({ name: 'Segunda', parentId: null });
    const indexPath = join(library.root, 'index.json'), corrupt = Buffer.from('{json interrompido');
    await writeFile(indexPath, corrupt);
    expect(await library.listLibraryFolders()).toMatchObject({ recovered: true, folders: [expect.objectContaining({ name: 'Primeira' })] });
    await expect(library.createFolder({ name: 'Bloqueada', parentId: null })).rejects.toThrow('Confirme a recuperação');
    await library.confirmRecovery();
    expect((await readFile(join(library.root, `index.invalid-${(await import('node:crypto')).createHash('sha256').update(corrupt).digest('hex')}.json`))).equals(corrupt)).toBe(true);
    expect(await library.listLibraryFolders()).toMatchObject({ recovered: false, folders: [expect.objectContaining({ name: 'Primeira' })] });
  });
  it('preserva um backup anterior corrompido antes de rotacioná-lo', async () => {
    const { library } = await setup();
    await library.createFolder({ name: 'Atual', parentId: null });
    const corrupt = Buffer.from('{backup inválido preservado');
    await writeFile(join(library.root, 'index.previous.json'), corrupt);
    await library.createFolder({ name: 'Próxima', parentId: null });
    const files = await (await import('node:fs/promises')).readdir(library.root);
    const preserved = files.find((name) => name.startsWith('index.previous-invalid-'))!;
    expect(await readFile(join(library.root, preserved))).toEqual(corrupt);
  });
  it('quando índice e backup são inválidos, só inicializa vazio após confirmação e preserva ambos', async () => {
    const { library } = await setup();
    await library.createFolder({ name: 'Antes', parentId: null });
    await library.createFolder({ name: 'Agora', parentId: null });
    const current = Buffer.from('{índice inválido'), previous = Buffer.from('{backup inválido');
    await writeFile(join(library.root, 'index.json'), current);
    await writeFile(join(library.root, 'index.previous.json'), previous);
    expect(await library.listLibraryFolders()).toMatchObject({ recovered: true, folders: [] });
    await expect(library.createFolder({ name: 'Bloqueada', parentId: null })).rejects.toThrow('Confirme a recuperação');
    await library.confirmRecovery();
    const names = await (await import('node:fs/promises')).readdir(library.root);
    expect(names.some((name) => name.startsWith('index.invalid-'))).toBe(true);
    expect(names.some((name) => name.startsWith('index.previous-invalid-'))).toBe(true);
    expect(await library.listLibraryFolders()).toMatchObject({ recovered: false, folders: [] });
  });
  it('serializa mutações concorrentes e falha antes da publicação sem perder o índice anterior', async () => {
    let interrupt = false;
    const { library, assets } = await setup(() => { if (interrupt) throw new Error('interrupção simulada'); });
    await Promise.all(['A', 'B', 'C'].map((name) => library.createFolder({ name, parentId: null })));
    expect((await library.listLibraryFolders()).folders.map((folder) => folder.name).sort()).toEqual(['A', 'B', 'C']);
    interrupt = true;
    await expect(library.createFolder({ name: 'Não publicada', parentId: null })).rejects.toThrow('interrupção simulada');
    expect((await library.listLibraryFolders()).folders).toHaveLength(3);
    await new LibraryStorage(assets.root, assets, { makeThumbnail: () => pngFixture }).initialize();
  });
  it('recupera importação interrompida entre binário e índice sem sobrescrever nem duplicar o asset', async () => {
    let interrupt = true;
    const { assets, library } = await setup(() => { if (interrupt) throw new Error('interrupção simulada'); });
    const assetId = `img-${createHash('sha256').update(pngFixture).digest('hex')}`;
    await expect(library.importImage({ name: 'Textura.png', folderId: null, mediaType: 'image/png', bytes: pngFixture })).rejects.toThrow('interrupção simulada');
    expect((await library.listLibraryItems({ offset: 0, limit: 100 })).total).toBe(0);
    expect((await assets.getImageAsset(assetId)).bytes).toEqual(pngFixture);
    interrupt = false;
    const retried = await library.importImage({ name: 'Textura.png', folderId: null, mediaType: 'image/png', bytes: pngFixture });
    expect(retried.status).toBe('created');
    expect((await library.listLibraryItems({ offset: 0, limit: 100 })).total).toBe(1);
  });
  it('rejeita IDs inseguros, symlinks, imagens inválidas e diretórios externos sem apagar os bytes', async () => {
    const { home, library } = await setup();
    await expect(library.renameItem('../outside', 'x')).rejects.toThrow();
    await expect(library.importImage({ name: 'bad.svg', folderId: null, mediaType: 'image/png', bytes: new Uint8Array([1, 2, 3, 4]) })).rejects.toThrow();
    const imported = await library.importImage({ name: 'Foto.png', folderId: null, mediaType: 'image/png', bytes: pngFixture });
    if (imported.status !== 'created') throw new Error('Fixture inesperadamente duplicada.');
    await unlink(join(library.thumbnailRoot, `${imported.item.assetId}.png`));
    await symlink(join(home, 'outside'), join(library.thumbnailRoot, `${imported.item.assetId}.png`));
    await expect(library.getThumbnail(imported.item.id)).rejects.toThrow('insegura');
    const outside = await readFile('tests/fixtures/library-test.png'); expect(new Uint8Array(outside)).toEqual(pngFixture);
  });
  it('recusa índice gerenciado por symlink sem seguir o destino', async () => {
    const { home, library } = await setup();
    await unlink(join(library.root, 'index.json')).catch(() => undefined);
    const outside = join(home, 'outside-index.json'); await writeFile(outside, JSON.stringify({ schemaVersion: 1 }));
    await symlink(outside, join(library.root, 'index.json'));
    await expect(library.listLibraryFolders()).rejects.toThrow();
    expect(await readFile(outside, 'utf8')).toBe(JSON.stringify({ schemaVersion: 1 }));
  });
});
