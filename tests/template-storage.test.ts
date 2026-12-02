import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, writeFile, rename, symlink, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TemplateStorage } from '../electron/main/template-storage';
import { createWorkspaceStore } from '../src/features/editor/workspace-store';
import { boardTemplate, emptyWorkspace } from '../src/domain/workspace';
import { emptyWorkspace as emptyV2 } from '../src/domain/workspace-v2';
import { templateFixture } from './fixtures';
import { pngDimensions } from '../src/shared/png';
import { createHash } from 'node:crypto';

async function setup(beforePublish?: () => void) {
  const home = await mkdtemp(join(tmpdir(), 'inlote-storage-test-'));
  const png = new Uint8Array(await readFile('src/assets/demo-landscape.png'));
  const storage = new TemplateStorage(home, { validatePng: pngDimensions, demoPng: async () => png, beforePublish });
  await storage.initialize(); return { home, png, storage };
}
function workspace() {
  const store = createWorkspaceStore(); const id = store.getState().addLinked('feed', 'text');
  const story = store.getState().document.artboards.story.elements[0].id;
  store.getState().patch('story', story, { x: 100, y: 180, fontFamily: 'Playfair Display', fontSize: 94 });
  const field = store.getState().createField('feed', id); store.getState().updateField(field, { key: 'titulo_principal', defaultValue: 'Novo lançamento', required: true });
  store.getState().addLinked('feed', 'image', 'resource-a'); return store;
}
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

describe('Persistência gerenciada V3', () => {
  it('salva/reabre sem perda, preservando pranchetas, conteúdos, campos, estilos e binários', async () => {
    const { storage, png } = await setup(), store = workspace(), document = store.getState().document;
    await storage.putAsset('resource-a', png);
    const saved = await storage.saveTemplate(document, null, false);
    const reopened = await storage.openTemplate(document.id);
    expect(reopened.document).toEqual(document); expect(reopened.version).toBe(saved.version); expect(reopened.recovered).toBe(false);
    for (const board of ['feed', 'story'] as const) expect(boardTemplate(reopened.document, board)).toEqual(boardTemplate(document, board));
    expect((await storage.getAsset('resource-a')).png).toEqual(png);
    expect(await storage.listTemplates()).toEqual([{ id: document.id, name: document.name, createdAt: document.createdAt, updatedAt: document.updatedAt, status: 'ready' }]);
  });
  it('copiar PNG torna o template independente do arquivo original movido e apagado', async () => {
    const { storage, home, png } = await setup(), store = workspace();
    const original = join(home, 'selecionado.png'), moved = join(home, 'movido.png');
    await writeFile(original, png); await storage.putAsset('resource-a', new Uint8Array(await readFile(original)));
    await storage.saveTemplate(store.getState().document, null, false);
    await rename(original, moved); await unlink(moved);
    const fresh = new TemplateStorage(home, { validatePng: pngDimensions }); await fresh.initialize();
    expect((await fresh.openTemplate(store.getState().document.id)).document).toEqual(store.getState().document);
    expect(sha((await fresh.getAsset('resource-a')).png)).toBe(sha(png));
  });
  it('salvar como cópia gera template novo e conserva IDs internos e recursos compartilhados', async () => {
    const { storage, png } = await setup(), store = workspace(); await storage.putAsset('resource-a', png);
    const first = await storage.saveTemplate(store.getState().document, null, false);
    const copy = await storage.saveTemplate(first.document, first.version, true);
    expect(copy.document.id).not.toBe(first.document.id); expect(copy.document.name).toContain('(cópia)');
    expect(copy.document.artboards).toEqual(first.document.artboards); expect(copy.document.contents).toEqual(first.document.contents); expect(copy.document.dynamicFields).toEqual(first.document.dynamicFields);
    expect((await storage.listTemplates())).toHaveLength(2); expect((await storage.openTemplate(first.document.id)).document).toEqual(first.document);
  });
  it('interrupção antes do rename preserva último documento válido e deixa temporário recuperável', async () => {
    let crash = false; const { storage } = await setup(() => { if (crash) throw new Error('falha simulada'); });
    const original = emptyWorkspace(), saved = await storage.saveTemplate(original, null, false);
    crash = true;
    await expect(storage.saveTemplate({ ...original, name: 'Não publicado' }, saved.version, false)).rejects.toThrow('falha simulada');
    expect((await storage.openTemplate(original.id)).document).toEqual(original);
    const folder = join(storage.root, 'templates', original.id);
    expect(JSON.parse(await readFile(join(folder, 'document.json'), 'utf8'))).toEqual(original);
    expect((await readdir(folder)).some((name) => name.startsWith('.pending-'))).toBe(true);
  });
  it('recupera previous válido de JSON corrompido, sem publicar a recuperação silenciosamente', async () => {
    const { storage } = await setup(), doc = emptyWorkspace(), first = await storage.saveTemplate(doc, null, false);
    await storage.saveTemplate({ ...doc, name: 'Segunda versão' }, first.version, false);
    const folder = join(storage.root, 'templates', doc.id); await writeFile(join(folder, 'document.json'), '{ interrompido');
    const recovered = await storage.openTemplate(doc.id);
    expect(recovered.recovered).toBe(true); expect(recovered.document).toEqual(doc);
    expect(await readFile(join(folder, 'document.json'), 'utf8')).toBe('{ interrompido');
    await storage.saveTemplate(recovered.document, recovered.version, false);
    expect((await storage.openTemplate(doc.id)).recovered).toBe(false);
    expect(JSON.parse(await readFile(join(folder, 'previous.json'), 'utf8'))).toEqual(doc);
  });
  it('recupera versão anterior mesmo quando document.json desaparece', async () => {
    const { storage } = await setup(), doc = emptyWorkspace(), first = await storage.saveTemplate(doc, null, false);
    await storage.saveTemplate({ ...doc, name: 'Segunda versão' }, first.version, false);
    await unlink(join(storage.root, 'templates', doc.id, 'document.json'));
    const recovered = await storage.openTemplate(doc.id); expect(recovered.recovered).toBe(true);
    await storage.saveTemplate(recovered.document, recovered.version, false); expect((await storage.openTemplate(doc.id)).document).toEqual(doc);
  });
  it('rejeita alteração externa concorrente e não sobrescreve por expectedVersion nulo', async () => {
    const { storage } = await setup(), doc = emptyWorkspace(), first = await storage.saveTemplate(doc, null, false);
    const second = await storage.saveTemplate({ ...doc, name: 'Outra edição' }, first.version, false);
    await expect(storage.saveTemplate(doc, first.version, false)).rejects.toThrow('mudou no disco');
    await expect(storage.saveTemplate(doc, null, false)).rejects.toThrow('mudou no disco');
    expect((await storage.openTemplate(doc.id)).version).toBe(second.version);
  });
  it.each(['../escape', '/tmp/escape', 'a/b', 'a\\b', '.', '%2e%2e'])('rejeita IDs de caminho inseguros: %s', async (id) => {
    const { storage, png } = await setup();
    await expect(storage.putAsset(id, png)).rejects.toThrow(); await expect(storage.getAsset(id)).rejects.toThrow();
    await expect(storage.saveTemplate({ ...emptyWorkspace(), id }, null, false)).rejects.toThrow(); await expect(storage.openTemplate(id)).rejects.toThrow();
  });
  it('não segue symlinks de diretórios nem arquivos no armazenamento', async () => {
    const { storage, home, png } = await setup();
    await symlink(home, join(storage.root, 'assets', 'linked'));
    await expect(storage.putAsset('linked', png)).rejects.toThrow('inseguro');
    await storage.putAsset('real', png);
    const original = join(storage.root, 'assets', 'real', 'original.png'); await rename(original, original + '.test-backup');
    await symlink(join(home, 'externo.png'), original);
    await expect(storage.getAsset('real')).rejects.toThrow();
  });
  it('rejeita PNG inválido, integridade alterada e sobrescrita de ID existente', async () => {
    const { storage, png } = await setup(); await expect(storage.putAsset('invalid', new Uint8Array([1, 2, 3]))).rejects.toThrow();
    await storage.putAsset('valid', png); await expect(storage.putAsset('valid', png)).resolves.toEqual({ id: 'valid' });
    const changed = new Uint8Array(png); changed[changed.length - 1] ^= 1;
    await expect(storage.putAsset('valid', changed)).rejects.toThrow('não são sobrescritas');
    await writeFile(join(storage.root, 'assets', 'valid', 'original.png'), changed);
    await expect(storage.getAsset('valid')).rejects.toThrow('Integridade');
  });
  it('não publica documento inválido, versão desconhecida ou referências ausentes', async () => {
    const { storage } = await setup(); const document = workspace().getState().document;
    await expect(storage.saveTemplate(document, null, false)).rejects.toThrow('Recurso');
    await expect(storage.saveTemplate({ ...document, schemaVersion: 4 } as never, null, false)).rejects.toThrow();
    await expect(storage.saveTemplate({ ...document, contents: [] }, null, false)).rejects.toThrow();
    expect(await storage.listTemplates()).toEqual([]);
  });
  it('não apaga recursos ao remover imagem do documento e salvar novamente', async () => {
    const { storage, png } = await setup(), store = workspace(); await storage.putAsset('resource-a', png);
    const first = await storage.saveTemplate(store.getState().document, null, false);
    for (const board of ['feed', 'story'] as const) for (const element of [...store.getState().document.artboards[board].elements]) if (element.type === 'image') store.getState().remove(board, element.id);
    await storage.saveTemplate(store.getState().document, first.version, false);
    expect((await storage.getAsset('resource-a')).png).toEqual(png);
  });
  it('materializa recurso de demonstração e inclui imagens padrão de campos não usados', async () => {
    const { storage, png } = await setup(), store = createWorkspaceStore(); store.getState().add('feed', 'image', 'demo-landscape');
    const doc = store.getState().document;
    await expect(storage.saveTemplate({ ...doc, dynamicFields: [{ id: 'field', key: 'foto', name: 'Foto', dataType: 'image', defaultValue: 'ausente', required: false, scope: 'shared' }] }, null, false)).rejects.toThrow();
    await storage.saveTemplate(doc, null, false); expect((await storage.getAsset('demo-landscape')).png).toEqual(png);
  });
  it.each([1, 2] as const)('reabre V%s com conversão explícita em memória e preserva versão no disco', async (version) => {
    const { storage } = await setup(), old = version === 1 ? templateFixture() : emptyV2();
    // Criar registro válido só para preparar diretório gerenciado deste teste.
    await storage.saveTemplate({ ...emptyWorkspace(), id: old.id }, null, false);
    const file = join(storage.root, 'templates', old.id, 'document.json'); await writeFile(file, JSON.stringify(old));
    const opened = await storage.openTemplate(old.id);
    expect(opened.sourceSchemaVersion).toBe(version); expect(opened.document.schemaVersion).toBe(3);
    expect(JSON.parse(await readFile(file, 'utf8')).schemaVersion).toBe(version);
    await storage.saveTemplate(opened.document, opened.version, false);
    expect(JSON.parse(await readFile(file, 'utf8')).schemaVersion).toBe(3);
  });
});

it('backup inválido não impede abrir documento atual válido', async () => {
  const { storage } = await setup(), doc = emptyWorkspace(); await storage.saveTemplate(doc, null, false);
  await writeFile(join(storage.root, 'templates', doc.id, 'previous.json'), '{inválido');
  expect((await storage.openTemplate(doc.id)).document).toEqual(doc);
});
it('JSON excessivo não é carregado em memória; recupera anterior e permite confirmação explícita', async () => {
  const { storage } = await setup(), doc = emptyWorkspace(), first = await storage.saveTemplate(doc, null, false);
  await storage.saveTemplate({ ...doc, name: 'Segundo' }, first.version, false);
  await writeFile(join(storage.root, 'templates', doc.id, 'document.json'), Buffer.alloc(10 * 1024 * 1024 + 1));
  const restored = await storage.openTemplate(doc.id); expect(restored.recovered).toBe(true); expect(restored.document).toEqual(doc);
  await storage.saveTemplate(restored.document, restored.version, false); expect((await storage.openTemplate(doc.id)).recovered).toBe(false);
});
it('detecta alteração externa durante publicação sem substituir a versão concorrente', async () => {
  const { storage } = await setup();
  const doc = emptyWorkspace(), first = await storage.saveTemplate(doc, null, false);
  const file = join(storage.root, 'templates', doc.id, 'document.json');
  // Adaptador assíncrono próprio: mudança ocorre durante o hook antes da verificação final.
  const other = new TemplateStorage(join(storage.root, '..'), { validatePng: pngDimensions, beforePublish: async () => { await writeFile(file, 'externo'); } });
  await expect(other.saveTemplate({ ...doc, name: 'Novo' }, first.version, false)).rejects.toThrow('mudou durante');
  expect(await readFile(file, 'utf8')).toBe('externo');
});
it('salvar sem mudanças não substitui backup anterior útil', async () => {
  const { storage } = await setup(), doc = emptyWorkspace(), first = await storage.saveTemplate(doc, null, false);
  const changed = { ...doc, name: 'Alterado' }, second = await storage.saveTemplate(changed, first.version, false);
  await storage.saveTemplate(changed, second.version, false);
  expect(JSON.parse(await readFile(join(storage.root, 'templates', doc.id, 'previous.json'), 'utf8'))).toEqual(doc);
});
it('importação interrompida entre PNG e metadados não cria recurso utilizável; repetir bytes iguais recupera', async () => {
  const { storage, png } = await setup(); await storage.putAsset('partial', png);
  await unlink(join(storage.root, 'assets', 'partial', 'metadata.json'));
  await expect(storage.getAsset('partial')).rejects.toThrow();
  await storage.putAsset('partial', png); expect((await storage.getAsset('partial')).png).toEqual(png);
});
