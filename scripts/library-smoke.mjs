import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

function pngSize(bytes) {
  assert.deepEqual([...bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

export async function verifyLibrary(application, page, profile) {
  const png = new Uint8Array(await readFile('tests/fixtures/library-test.png'));
  const jpeg = new Uint8Array(await readFile('tests/fixtures/library-test.jpg'));
  const api = (method, request) => page.evaluate(async ({ method, request }) => window.inlote[method](request), { method, request });
  const foldersBefore = await page.evaluate(() => window.inlote.listLibraryFolders());
  assert.equal(foldersBefore.folders.length, 0, 'O perfil isolado começa sem pastas da biblioteca.');

  const root = await api('createLibraryFolder', { name: 'Produtos', parentId: null });
  assert.ok(root.revision > foldersBefore.revision);
  const rootFolders = (await page.evaluate(() => window.inlote.listLibraryFolders())).folders;
  const matchingRootFolders = rootFolders.filter((folder) => folder.name === 'Produtos');
  assert.equal(matchingRootFolders.length, 1, 'O nome da pasta raiz criada deve ser único no perfil isolado.');
  const rootId = matchingRootFolders[0]?.id;
  assert.ok(rootId, 'A pasta criada deve aparecer por ID e nome no catálogo.');
  const childResult = await api('createLibraryFolder', { name: 'Cadeiras', parentId: rootId });
  assert.ok(childResult.revision > root.revision);
  const children = (await page.evaluate(() => window.inlote.listLibraryFolders())).folders.filter((folder) => folder.parentId === rootId);
  assert.equal(children.length, 1, 'A pasta filha criada deve ser única na hierarquia.');
  const childId = children[0].id;
  await assert.rejects(api('moveLibraryFolder', { id: rootId, parentId: childId }));
  await assert.rejects(api('deleteLibraryFolder', { id: rootId }));

  const importedPng = await api('importLibraryImage', { name: 'Textura.png', folderId: childId, mediaType: 'image/png', bytes: png });
  const importedJpeg = await api('importLibraryImage', { name: 'Cadeira.jpg', folderId: rootId, mediaType: 'image/jpeg', bytes: jpeg });
  assert.equal(importedPng.status, 'created'); assert.equal(importedJpeg.status, 'created');
  const pngItem = importedPng.item, jpegItem = importedJpeg.item;
  assert.notEqual(pngItem.id, pngItem.assetId); assert.notEqual(jpegItem.id, jpegItem.assetId);
  assert.match(pngItem.assetId, /^img-[a-f0-9]{64}$/); assert.match(jpegItem.assetId, /^img-[a-f0-9]{64}$/);
  assert.equal((await api('importLibraryImage', { name: 'Cópia.jpg', folderId: rootId, mediaType: 'image/jpeg', bytes: jpeg })).status, 'duplicate');
  await assert.rejects(api('importLibraryImage', { name: 'Falso.png', folderId: rootId, mediaType: 'image/png', bytes: jpeg }));

  for (const item of [pngItem, jpegItem]) {
    const fetched = await api('getLibraryImage', { id: item.id });
    const source = item === pngItem ? png : jpeg;
    assert.equal(fetched.mediaType, item.mediaType);
    assert.deepEqual([...fetched.bytes], [...source]);
    const thumbnail = await api('getLibraryThumbnail', { id: item.id });
    assert.deepEqual(pngSize(thumbnail.png), { width: 8, height: 4 });
    assert.deepEqual(await api('getLibraryItemUsage', { id: item.id }), { itemId: item.id, templateCount: 0 });
  }

  const oldAssetIds = [pngItem.assetId, jpegItem.assetId];
  await api('renameLibraryItem', { id: pngItem.id, name: 'Textura renomeada.png' });
  await api('moveLibraryItem', { id: pngItem.id, folderId: rootId });
  await api('renameLibraryFolder', { id: rootId, name: 'Catálogo' });
  await api('moveLibraryFolder', { id: childId, parentId: null });
  const listed = await api('listLibraryItems', { folderId: rootId, query: 'RENOMEADA', offset: 0, limit: 100 });
  assert.equal(listed.total, 1); assert.equal(listed.items[0].assetId, oldAssetIds[0]);
  await api('removeLibraryItem', { id: pngItem.id });
  await api('removeLibraryItem', { id: jpegItem.id });
  const dataRoot = join(profile, 'inlote-data', 'assets');
  assert.deepEqual(await readFile(join(dataRoot, oldAssetIds[0], 'original.png')), Buffer.from(png));
  assert.deepEqual(await readFile(join(dataRoot, oldAssetIds[1], 'original.jpg')), Buffer.from(jpeg));
  const remaining = await api('listLibraryItems', { offset: 0, limit: 100 });
  assert.equal(remaining.total, 0);
  await api('deleteLibraryFolder', { id: childId });
  await api('deleteLibraryFolder', { id: rootId });
  const foldersAfter = await page.evaluate(() => window.inlote.listLibraryFolders());
  assert.equal(foldersAfter.folders.length, 0);
  console.log(`Biblioteca B1 validada em userData isolado: PNG/JPEG, IDs ${oldAssetIds.join(', ')}, binários preservados após remoção lógica.`);
}
