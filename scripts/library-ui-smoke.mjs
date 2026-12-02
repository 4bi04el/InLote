import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { unique } from './smoke-helpers.mjs';

/** @param {import('@playwright/test').Page} page @param {string} testId */
async function clickUnique(page, testId) {
  const locator = await unique(page.getByTestId(testId), testId);
  await locator.click();
  return locator;
}

/** @param {import('@playwright/test').Page} page @param {string} name */
async function createFolder(page, testId, name) {
  await clickUnique(page, testId);
  const input = await unique(page.getByTestId('library-folder-name'), 'Campo de nome de pasta');
  await input.fill(name);
  await input.press('Enter');
}

/** @param {import('@playwright/test').Page} page */
async function listFolders(page) {
  return page.evaluate(() => window.inlote.listLibraryFolders());
}

/** @param {import('@playwright/test').Page} page */
async function listItems(page) {
  return page.evaluate(() => window.inlote.listLibraryItems({ offset: 0, limit: 100 }));
}

export async function verifyLibraryUi(_application, page, profile) {
  const navigation = await unique(page.getByTestId('nav-library'), 'Navegação para Biblioteca');
  await navigation.click();
  const panel = await unique(page.getByTestId('library-panel'), 'Painel da Biblioteca');
  await expect(panel).toBeVisible();
  await expect(navigation).toHaveAttribute('aria-current', 'page');
  await expect(panel.getByTestId('library-empty')).toBeVisible();

  await createFolder(page, 'library-folder-create', 'B2 smoke');
  await expect(panel.getByTestId('library-feedback')).toContainText('Pasta criada.');
  let folders = (await listFolders(page)).folders;
  const roots = folders.filter((folder) => folder.name === 'B2 smoke' && folder.parentId === null);
  assert.equal(roots.length, 1, 'A pasta criada na raiz deve ter um ID único.');
  const rootId = roots[0].id;
  const rootRow = await unique(panel.locator(`[data-testid="library-folder-select"][data-folder-id="${rootId}"]`), 'Pasta raiz criada');
  await rootRow.click();
  await (await unique(panel.getByTestId('library-folder-rename'), 'Renomear pasta selecionada')).click();
  const folderRename = await unique(panel.getByTestId('library-folder-name'), 'Novo nome da pasta');
  await folderRename.fill('B2 coleção'); await folderRename.press('Enter');
  await expect(panel.getByTestId('library-feedback')).toContainText('Pasta renomeada.');
  assert.equal((await listFolders(page)).folders.find((folder) => folder.id === rootId)?.name, 'B2 coleção');
  await rootRow.click();
  await createFolder(page, 'library-subfolder-create', 'Imagens');
  folders = (await listFolders(page)).folders;
  const children = folders.filter((folder) => folder.parentId === rootId && folder.name === 'Imagens');
  assert.equal(children.length, 1, 'A subpasta deve aparecer sob seu pai real.');
  const childId = children[0].id;
  await (await unique(panel.locator(`[data-testid="library-folder-select"][data-folder-id="${childId}"]`), 'Subpasta Imagens')).click();
  const currentBreadcrumb = await unique(panel.locator('[data-testid="library-breadcrumb-folder"][aria-current="page"]'), 'Breadcrumb da pasta atual');
  await expect(currentBreadcrumb).toHaveText('Imagens');
  await expect(panel.locator(`[data-testid="library-breadcrumb-folder"][data-folder-id="${rootId}"]`)).toHaveText('B2 coleção');
  await expect(panel.getByRole('heading', { name: 'Esta pasta está vazia', exact: true })).toBeVisible();
  await createFolder(page, 'library-subfolder-create', 'Originais');
  folders = (await listFolders(page)).folders;
  const grandchild = folders.find((folder) => folder.parentId === childId && folder.name === 'Originais');
  assert.ok(grandchild, 'A hierarquia deve permitir subpastas aninhadas.');
  await (await unique(panel.locator('[data-testid="library-breadcrumb-root"]'), 'Navegar à raiz da biblioteca')).click();
  await expect(panel.locator('[data-testid="library-breadcrumb-root"][aria-current="page"]')).toHaveText('Raiz');
  await createFolder(page, 'library-folder-create', 'Destino');
  folders = (await listFolders(page)).folders;
  const archives = folders.filter((folder) => folder.parentId === null && folder.name === 'Destino');
  assert.equal(archives.length, 1, 'A pasta de destino deve existir uma única vez na raiz persistida.');
  const archive = archives[0];
  await expect(panel.locator('[data-testid="library-folder-select"][data-folder-id="' + archive.id + '"]')).toBeVisible();

  // A interface deve continuar utilizável quando a camada de domínio rejeita uma pasta duplicada.
  await (await unique(panel.locator(`[data-testid="library-folder-select"][data-folder-id="${rootId}"]`), 'Voltar à pasta pai')).click();
  await createFolder(page, 'library-subfolder-create', 'Imagens');
  await expect(panel.getByRole('alert')).toContainText('Já existe uma pasta com esse nome');
  await expect(panel.getByRole('heading', { name: 'Biblioteca', exact: true })).toBeVisible();
  await (await unique(panel.locator(`[data-testid="library-folder-select"][data-folder-id="${childId}"]`), 'Retornar à subpasta')).click();

  const pngPath = 'tests/fixtures/library-test.png';
  const jpegPath = 'tests/fixtures/library-test.jpg';
  await (await unique(panel.getByTestId('library-file-input'), 'Seletor de imagens')).setInputFiles([pngPath, jpegPath]);
  await expect(panel.getByTestId('library-feedback')).toContainText('2 imagem(ns) importada(s).');
  await expect(panel.getByTestId('library-items-grid').getByTestId('library-item')).toHaveCount(2);

  const imported = await page.evaluate(() => window.inlote.listLibraryItems({ folderId: null, offset: 0, limit: 100 }));
  const allItems = await page.evaluate(() => window.inlote.listLibraryItems({ offset: 0, limit: 100 }));
  assert.equal(imported.total, 0, 'A importação na subpasta não deve colocar itens na raiz.');
  assert.equal(allItems.total, 2);
  const png = allItems.items.find((item) => item.mediaType === 'image/png');
  const jpeg = allItems.items.find((item) => item.mediaType === 'image/jpeg');
  assert.ok(png && jpeg, 'As duas fixtures devem ser registradas com seus tipos reais.');
  const pngCard = await unique(panel.locator(`[data-testid="library-item"][data-library-item-id="${png.id}"]`), 'Cartão PNG');
  const pngPreview = await unique(pngCard.locator('img'), 'Miniatura PNG');
  await pngPreview.scrollIntoViewIfNeeded();
  await expect(pngPreview).toHaveJSProperty('complete', true);
  await expect(pngPreview).toHaveJSProperty('naturalWidth', 8);
  await expect(pngPreview).toHaveJSProperty('naturalHeight', 4);
  assert.ok((await pngPreview.evaluate((image) => image instanceof HTMLImageElement && image.currentSrc)).startsWith('data:image/png;base64,'), 'A miniatura PNG deve usar a imagem gerada pelo app.');
  await (await unique(pngCard.getByTestId('library-item-select'), 'Selecionar PNG')).click();
  await expect(panel.getByRole('complementary', { name: 'Recurso selecionado' })).toContainText('8 × 4 px');
  const jpegCard = await unique(panel.locator(`[data-testid="library-item"][data-library-item-id="${jpeg.id}"]`), 'Cartão JPEG');
  const jpegPreview = await unique(jpegCard.locator('img'), 'Miniatura JPEG');
  await jpegPreview.scrollIntoViewIfNeeded();
  await expect(jpegPreview).toHaveJSProperty('complete', true);
  await expect(jpegPreview).toHaveJSProperty('naturalWidth', 8);
  await expect(jpegPreview).toHaveJSProperty('naturalHeight', 4);
  assert.ok((await jpegPreview.evaluate((image) => image instanceof HTMLImageElement && image.currentSrc)).startsWith('data:image/png;base64,'), 'A miniatura JPEG deve usar a imagem gerada pelo app.');

  await (await unique(pngCard.getByTestId('library-item-rename'), 'Renomear PNG')).click();
  const renameInput = await unique(pngCard.getByTestId('library-item-name'), 'Novo nome do recurso');
  await renameInput.fill('Textura B2.png'); await renameInput.press('Enter');
  await expect(panel.getByTestId('library-feedback')).toContainText('Recurso renomeado.');
  const renamedItems = await listItems(page);
  const renamed = renamedItems.items.find((item) => item.id === png.id);
  assert.equal(renamed?.name, 'Textura B2.png');
  assert.equal(renamed?.assetId, png.assetId, 'Renomear mantém o ID binário estável.');

  const renamedCard = await unique(panel.locator(`[data-testid="library-item"][data-library-item-id="${png.id}"]`), 'Recurso PNG renomeado');
  await (await unique(renamedCard.getByTestId('library-item-move'), 'Mover PNG')).click();
  const itemFolder = await unique(renamedCard.getByTestId('library-item-folder'), 'Destino do recurso');
  await itemFolder.selectOption('root');
  await (await unique(renamedCard.getByRole('button', { name: 'Salvar', exact: true }), 'Salvar destino do recurso')).click();
  await expect(panel.getByTestId('library-feedback')).toContainText('Recurso movido.');
  assert.equal((await listItems(page)).items.find((item) => item.id === png.id)?.folderId, null);

  // A lista de destinos da pasta não apresenta a própria pasta nem sua descendente.
  const childButton = await unique(panel.locator(`[data-testid="library-folder-select"][data-folder-id="${childId}"]`), 'Selecionar pasta Imagens');
  await childButton.click();
  await (await unique(panel.getByTestId('library-folder-move'), 'Mover pasta')).click();
  const parentSelector = await unique(panel.getByTestId('library-folder-parent'), 'Destino da pasta');
  const folderOptionValues = await parentSelector.locator('option').evaluateAll((options) => options.map((option) => /** @type {HTMLOptionElement} */ (option).value));
  assert.equal(folderOptionValues.includes(childId), false, 'A pasta não pode ser movida para dentro de si mesma.');
  assert.equal(folderOptionValues.includes(grandchild.id), false, 'A pasta não pode ser movida para dentro de sua descendente.');
  assert.equal(folderOptionValues.includes(rootId), true, 'Mover para o pai existente continua permitido.');
  await parentSelector.selectOption(archive.id);
  await (await unique(panel.getByRole('button', { name: 'Salvar', exact: true }), 'Salvar destino da pasta')).click();
  await expect(panel.getByTestId('library-feedback')).toContainText('Pasta movida.');
  assert.equal((await listFolders(page)).folders.find((folder) => folder.id === childId)?.parentId, archive.id);
  await childButton.click();
  await (await unique(panel.getByTestId('library-folder-move'), 'Mover pasta de volta')).click();
  const returnTarget = await unique(panel.getByTestId('library-folder-parent'), 'Destino de retorno da pasta');
  await returnTarget.selectOption(rootId);
  await (await unique(panel.getByRole('button', { name: 'Salvar', exact: true }), 'Salvar retorno da pasta')).click();
  assert.equal((await listFolders(page)).folders.find((folder) => folder.id === childId)?.parentId, rootId);

  // O domínio rejeita apagar pastas não vazias; a mensagem explica como resolver sem perder conteúdo.
  await childButton.click();
  await (await unique(panel.getByTestId('library-folder-delete'), 'Excluir pasta vazia')).click();
  await expect(panel.getByRole('alert')).toContainText('contém subpastas ou recursos');
  await expect(panel).toBeVisible();

  const screenshot = join(profile, 'library-b2.png');
  await page.screenshot({ path: screenshot });
  const persistedFolders = (await listFolders(page)).folders;
  const persistedItems = (await listItems(page)).items;
  await page.reload();
  const reloaded = await unique(page.getByTestId('nav-library'), 'Navegação Biblioteca após recarga');
  await reloaded.click();
  const reloadedPanel = await unique(page.getByTestId('library-panel'), 'Biblioteca após recarga');
  const loadedFolder = await unique(reloadedPanel.locator(`[data-testid="library-folder-select"][data-folder-id="${rootId}"]`), 'Pasta preservada após recarga');
  await expect(loadedFolder).toBeVisible();
  const reloadItem = (await listItems(page)).items.find((item) => item.id === png.id);
  assert.equal(reloadItem?.assetId, png.assetId, 'A identidade do recurso persiste após recarregar a interface.');
  assert.deepEqual((await listFolders(page)).folders, persistedFolders);
  assert.deepEqual((await listItems(page)).items.map((item) => item.id).sort(), persistedItems.map((item) => item.id).sort());

  // Remoção por UI é lógica; o original permanece no perfil de smoke exclusivo.
  const pngSearch = await unique(reloadedPanel.getByTestId('library-search'), 'Busca global da biblioteca');
  await pngSearch.fill('Textura B2.png');
  const removeCard = await unique(reloadedPanel.locator(`[data-testid="library-item"][data-library-item-id="${png.id}"]`), 'PNG para remoção lógica');
  await (await unique(removeCard.getByTestId('library-item-remove'), 'Remover PNG')).click();
  await expect(reloadedPanel.getByRole('alertdialog')).toContainText('o arquivo gerenciado será preservado.');
  await (await unique(reloadedPanel.getByTestId('library-remove-confirm'), 'Confirmar remoção lógica')).click();
  await expect(reloadedPanel.getByTestId('library-feedback')).toContainText('O arquivo armazenado foi preservado.');
  const assetPath = join(profile, 'inlote-data', 'assets', png.assetId, 'original.png');
  assert.deepEqual(await readFile(assetPath), await readFile(pngPath), 'Remover do catálogo não apaga nem altera o binário gerenciado.');
  assert.equal((await listItems(page)).items.some((item) => item.id === png.id), false);
  console.log(`Biblioteca B2 validada na UI: pastas ${rootId}/${childId}, importação PNG/JPEG, miniaturas, CRUD, recarga e remoção lógica; evidência ${screenshot}.`);
}
