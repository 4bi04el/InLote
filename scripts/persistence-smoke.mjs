import assert from 'node:assert/strict';
import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { activateArtboard, editorRoot, exportPng, layerIds, layerList, newlyAddedLayer, openTemplateThroughUi, saveTemplateThroughUi, startNewDocumentThroughUi } from './smoke-helpers.mjs';

export async function verifyPersistence(application, page, artifacts) {
  const editor = await editorRoot(page);
  await startNewDocumentThroughUi(page, editor);
  const inspector = editor.getByRole('complementary', { name: 'Propriedades do elemento' });
  const dirty = editor.getByTestId('dirty-indicator');
  const templateName = editor.getByLabel('Nome do template', { exact: true });
  const layers = await layerList(editor);
  const board = (format) => editor.locator(`[data-testid="artboard"][data-format="${format}"]`);
  async function name(value) { await templateName.fill(value); await templateName.press('Tab'); await expect(templateName).toHaveValue(value); }
  async function exportBoth(prefix) {
    const result = {};
    /** @type {Array<['feed'|'story', number]>} */
    const formats = [['feed', 1440], ['story', 1920]];
    for (const [format, height] of formats) {
      const view = board(format);
      await activateArtboard(editor, format);
      await expect(view.getByTestId('composition-frame')).toHaveAttribute('data-render-state', 'ready');
      const path = join(artifacts, `${prefix}-${format}.png`);
      const exported = await exportPng({ application, editor, format, destination: path });
      assert.deepEqual(exported.dimensions, { width: 1080, height }, `${format}: dimensões exportadas.`);
      result[format] = exported.bytes;
    }
    return result;
  }
  // Só remove o arquivo temporário que este smoke cria, nunca arquivos do projeto/usuário.
  const original = join(artifacts, 'selected-original.png'), moved = join(artifacts, 'selected-moved.png');
  await writeFile(original, await readFile('src/assets/demo-landscape.png'), { flag: 'wx' });
  await editor.getByLabel('Importar PNG', { exact: true }).setInputFiles(original);
  await expect(inspector.getByLabel('Imagem do conteúdo', { exact: true })).toBeVisible();
  const assetId = await inspector.getByLabel('Imagem do conteúdo', { exact: true }).inputValue();
  const beforeShapeIds = new Set(await layerIds(layers));
  await editor.getByTestId('element-add-rectangle').click();
  const alignedShape = await newlyAddedLayer(layers, beforeShapeIds, 'Adicionar retângulo');
  const beforeTextIds = new Set(await layerIds(layers));
  await editor.getByTestId('element-add-text').click();
  const alignedText = await newlyAddedLayer(layers, beforeTextIds, 'Adicionar texto');
  const alignedIds = [await alignedShape.getAttribute('data-element-id'), await alignedText.getAttribute('data-element-id')];
  await alignedShape.click(); await alignedText.click({ modifiers: ['Shift'] });
  await editor.getByLabel('Referência do alinhamento', { exact: true }).selectOption('artboard');
  await editor.getByTestId('align-right').click();
  const alignedPositions = [];
  for (const layer of [alignedShape, alignedText]) {
    await layer.click(); const item = JSON.parse(await inspector.getAttribute('data-document-instance'));
    alignedPositions.push({ id: item.id, x: item.x, y: item.y, width: item.width, height: item.height, rotation: item.rotation });
  }
  await name('Template smoke 4A');
  await saveTemplateThroughUi(editor);
  await expect(dirty).toHaveAttribute('data-state', 'clean');
  const records = await page.evaluate(() => window.inlote.listTemplates()); assert.equal(records.length, 1);
  const id = records[0].id; assert.ok(records[0].createdAt && records[0].updatedAt);
  const saved = await page.evaluate((id) => window.inlote.openTemplate({ id }), id);
  assert.equal(saved.document.schemaVersion, 3);
  for (const position of alignedPositions) {
    const persisted = saved.document.artboards.feed.elements.find((item) => item.id === position.id);
    assert.ok(persisted); for (const key of ['x', 'y', 'width', 'height', 'rotation']) assert.equal(persisted[key], position[key]);
  }
  assert.ok(saved.document.contents.some((content) => content.type === 'image' && content.source.kind === 'fixed' && content.source.value === assetId));
  const before = await exportBoth('persisted-before');
  await rename(original, moved); await unlink(moved);

  await saveTemplateThroughUi(editor, true);
  await expect(templateName).toHaveValue('Template smoke 4A (cópia)'); await expect(dirty).toHaveAttribute('data-state', 'clean');
  const copies = await page.evaluate(() => window.inlote.listTemplates()); assert.equal(copies.length, 2);
  const matchingCopies = copies.filter((entry) => entry.id !== id);
  assert.equal(matchingCopies.length, 1, 'Deve haver exatamente uma cópia distinta do original.');
  const copyId = matchingCopies[0].id;
  const copy = await page.evaluate((id) => window.inlote.openTemplate({ id }), copyId);
  assert.deepEqual(copy.document.artboards, saved.document.artboards); assert.deepEqual(copy.document.contents, saved.document.contents); assert.deepEqual(copy.document.dynamicFields, saved.document.dynamicFields);
  // Cancelar a troca mantém documento e mudanças pendentes.
  await name('Não descartar');
  page.once('dialog', (dialog) => dialog.dismiss());
  await editor.getByTestId('document-new').click();
  await expect(templateName).toHaveValue('Não descartar'); await expect(dirty).toHaveAttribute('data-state', 'dirty');
  await name('Template smoke 4A (cópia)'); await saveTemplateThroughUi(editor); await expect(dirty).toHaveAttribute('data-state', 'clean');

  await editor.getByTestId('document-new').click();
  await expect(layers.getByTestId('layer-select')).toHaveCount(0);
  await editor.getByTestId('document-templates').click();
  await openTemplateThroughUi(page, id);
  await expect(editor).toBeVisible();
  await expect(templateName).toHaveValue('Template smoke 4A'); await expect(dirty).toHaveAttribute('data-state', 'clean');
  const reopened = await page.evaluate((id) => window.inlote.openTemplate({ id }), id); assert.deepEqual(reopened.document, saved.document);
  const after = await exportBoth('persisted-reopened');
  assert.ok(before.feed.equals(after.feed), 'Feed reaberto deve ser idêntico ao PNG anterior.');
  assert.ok(before.story.equals(after.story), 'Story reaberto deve ser idêntico ao PNG anterior.');
  await page.screenshot({ path: join(artifacts, 'persisted-editor.png') });
  await writeFile(join(artifacts, 'persistence-evidence.json'), JSON.stringify({ id, copyId, assetId, schemaVersion: 3, documentEqual: true, originalRemoved: true, alignedIds, alignedPositions, alignmentPersisted: true, exports: [{ format: 'feed', width: 1080, height: 1440, bytes: after.feed.length, identical: true }, { format: 'story', width: 1080, height: 1920, bytes: after.story.length, identical: true }] }, null, 2) + '\n', { flag: 'wx' });
  console.log('Persistência OK: salvar, listar, copiar, cancelar troca, reabrir V3 e PNGs idênticos após remoção do original.');
}
