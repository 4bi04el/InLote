import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useWorkspace } from '../src/features/editor/workspace-store';
import { useWorkspaceUi } from '../src/features/editor/workspace-ui';
import { emptyWorkspace } from '../src/domain/workspace';
import { newTemplate, openTemplate, saveTemplate, subscribeCloseProtection, useTemplateSession } from '../src/features/templates/session';
import { useNavigation } from '../src/app/navigation';

const api = { saveTemplate: vi.fn(), openTemplate: vi.fn(), listTemplates: vi.fn(), getAsset: vi.fn(), setEditorState: vi.fn() };
const confirm = vi.fn();
beforeEach(() => {
  vi.resetAllMocks(); api.setEditorState.mockResolvedValue({ status: 'ok' });
  vi.stubGlobal('window', { inlote: api, confirm });
  useWorkspace.getState().load(emptyWorkspace()); useWorkspaceUi.getState().reset();
  useTemplateSession.setState({ version: null, busy: false, editorBusy: false, message: '', templates: [] });
});
afterEach(() => vi.unstubAllGlobals());
it('marca somente o snapshot salvo como baseline e desfazer/refazer recalcula dirty', async () => {
  const id = useWorkspace.getState().add('feed', 'text'), document = useWorkspace.getState().document;
  api.saveTemplate.mockResolvedValue({ document, version: 'a'.repeat(64) });
  expect(useWorkspace.getState().dirty).toBe(true); await saveTemplate(); expect(useWorkspace.getState().dirty).toBe(false);
  useWorkspace.getState().patch('feed', id, { content: 'Editado' }); expect(useWorkspace.getState().dirty).toBe(true);
  useWorkspace.getState().undo(); expect(useWorkspace.getState().dirty).toBe(false);
  useWorkspace.getState().redo(); expect(useWorkspace.getState().dirty).toBe(true);
});
it('edição durante salvamento não é descartada nem marcada como salva', async () => {
  const id = useWorkspace.getState().add('feed', 'text'), document = useWorkspace.getState().document;
  let finish!: (value: unknown) => void;
  api.saveTemplate.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  const saving = saveTemplate(); useWorkspace.getState().patch('feed', id, { content: 'Depois do snapshot' });
  finish({ document, version: 'a'.repeat(64) }); await saving;
  expect(useWorkspace.getState().dirty).toBe(true); expect(useTemplateSession.getState().version).toBe('a'.repeat(64));
});
it('salvar cópia abre documento novo limpo; original não é alterado pelo pedido', async () => {
  useWorkspace.getState().rename('Título'); const original = useWorkspace.getState().document;
  const copy = { ...original, id: 'copy-id', name: 'Título (cópia)' };
  api.saveTemplate.mockResolvedValue({ document: copy, version: 'b'.repeat(64) }); await saveTemplate(true);
  expect(api.saveTemplate).toHaveBeenCalledWith({ document: original, expectedVersion: null, asCopy: true });
  expect(useWorkspace.getState().document).toEqual(copy); expect(useWorkspace.getState().dirty).toBe(false);
});
it('falha no salvamento preserva documento e alterações pendentes', async () => {
  useWorkspace.getState().rename('Não perder'); const before = useWorkspace.getState().document;
  api.saveTemplate.mockRejectedValue(new Error('Disco cheio')); await saveTemplate();
  expect(useWorkspace.getState().document).toBe(before); expect(useWorkspace.getState().dirty).toBe(true);
  expect(useTemplateSession.getState()).toMatchObject({ busy: false, version: null, message: 'Disco cheio' });
});
it('cancelar troca/novo com alterações pendentes não chama IPC nem perde estado', async () => {
  useWorkspace.getState().rename('Pendente'); const before = useWorkspace.getState().document;
  confirm.mockReturnValue(false); await openTemplate('other'); newTemplate();
  expect(api.openTemplate).not.toHaveBeenCalled(); expect(useWorkspace.getState().document).toBe(before);
});
it('reabrir documento carrega baseline, reseta histórico e seleção e conserva aviso de recuperação', async () => {
  const original = emptyWorkspace(); useWorkspace.getState().rename('Pendente'); confirm.mockReturnValue(true);
  api.openTemplate.mockResolvedValue({ document: original, version: 'a'.repeat(64), recovered: true, sourceSchemaVersion: 3 });
  await openTemplate(original.id);
  expect(useWorkspace.getState().document).toEqual(original); expect(useWorkspace.getState().dirty).toBe(true);
  expect(useWorkspace.getState().past).toEqual([]); expect(useWorkspaceUi.getState().selections).toEqual({ feed: null, story: null });
  expect(useNavigation.getState().route).toBe('editor'); expect(useTemplateSession.getState().message).toContain('recuperada');
});
it('falha ao reabrir preserva a sessão atual', async () => {
  useWorkspace.getState().rename('Atual'); const before = useWorkspace.getState().document; confirm.mockReturnValue(true);
  api.openTemplate.mockRejectedValue(new Error('Recurso ausente')); await openTemplate('other');
  expect(useWorkspace.getState().document).toBe(before); expect(useWorkspace.getState().dirty).toBe(true);
});
it('proteção de fechamento acompanha dirty e busy mesmo fora da tela do editor', async () => {
  const stop = subscribeCloseProtection();
  useWorkspace.getState().rename('Pendente'); expect(api.setEditorState).toHaveBeenLastCalledWith({ dirty: true, busy: false });
  useTemplateSession.setState({ editorBusy: true }); expect(api.setEditorState).toHaveBeenLastCalledWith({ dirty: true, busy: true });
  newTemplate(); expect(useWorkspace.getState().document.name).toBe('Pendente');
  useTemplateSession.setState({ editorBusy: false }); stop();
});
