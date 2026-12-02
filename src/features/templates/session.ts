import { create } from 'zustand';
import type { TemplateSummary } from '../../../electron/ipc/storage-contracts';
import { workspaceAssetIds } from '../../domain/resources';
import { emptyWorkspace } from '../../domain/workspace';
import { pngDimensions } from '../../shared/png';
import { useWorkspace } from '../editor/workspace-store';
import { useWorkspaceUi } from '../editor/workspace-ui';
import { demoAssets } from '../render-demo/compositions';
import { useNavigation } from '../../app/navigation';

export const useTemplateSession = create<{
  version: string | null; busy: boolean; editorBusy: boolean; message: string; templates: TemplateSummary[];
}>(() => ({ version: null, busy: false, editorBusy: false, message: '', templates: [] }));
export function notifyEditorState() {
  const api = window.inlote;
  if (api) void api.setEditorState({ dirty: useWorkspace.getState().dirty, busy: useTemplateSession.getState().busy || useTemplateSession.getState().editorBusy })
    .catch(() => useTemplateSession.setState({ message: 'Não foi possível atualizar a proteção de fechamento. Salve antes de fechar.' }));
}
function api() { if (!window.inlote) throw new Error('Abra o InLote pelo Electron.'); return window.inlote; }
function discardAllowed() { return !useWorkspace.getState().dirty || window.confirm('Há alterações não salvas. Deseja descartá-las para trocar de template? Cancele para salvar primeiro.'); }
async function task<T>(action: () => Promise<T>): Promise<T | undefined> {
  if (useTemplateSession.getState().busy || useTemplateSession.getState().editorBusy) return;
  useTemplateSession.setState({ busy: true, message: '' });
  try { return await action(); }
  catch (error) { useTemplateSession.setState({ message: error instanceof Error ? error.message : 'Não foi possível concluir a operação local.' }); }
  finally { useTemplateSession.setState({ busy: false }); }
}
export async function listTemplates() { await task(async () => { useTemplateSession.setState({ templates: await api().listTemplates() }); }); }
export async function saveTemplate(asCopy = false) {
  return task(async () => {
    const snapshot = useWorkspace.getState().document;
    const result = await api().saveTemplate({ document: snapshot, expectedVersion: useTemplateSession.getState().version, asCopy });
    if (asCopy && JSON.stringify(useWorkspace.getState().document) !== JSON.stringify(snapshot)) {
      useTemplateSession.setState({ message: 'Cópia salva; alterações posteriores continuam no template ativo.' }); return true;
    }
    if (asCopy) useWorkspace.getState().load(result.document);
    else useWorkspace.getState().markSaved(snapshot);
    useTemplateSession.setState({ version: result.version, message: asCopy ? 'Cópia salva e aberta.' : 'Template salvo.' });
    return true;
  });
}
export function newTemplate() {
  if (useTemplateSession.getState().busy || useTemplateSession.getState().editorBusy || !discardAllowed()) return;
  useWorkspace.getState().load(emptyWorkspace()); useWorkspaceUi.getState().reset();
  useTemplateSession.setState({ version: null, message: 'Novo template em memória.' });
  useNavigation.getState().navigate('editor');
}
export async function openTemplate(id: string) {
  if (useTemplateSession.getState().busy || useTemplateSession.getState().editorBusy || !discardAllowed()) return;
  await task(async () => {
    const result = await api().openTemplate({ id });
    const assets: Record<string, ImageBitmap | string> = { ...demoAssets };
    const decoded: ImageBitmap[] = []; let memory = 0;
    try {
      for (const assetId of workspaceAssetIds(result.document)) {
        const { png } = await api().getAsset({ id: assetId }); const size = pngDimensions(png);
        memory += size.width * size.height * 4;
        if (memory > 128 * 1024 * 1024) throw new Error('Limite de imagens em memória excedido.');
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }));
        decoded.push(bitmap); assets[assetId] = bitmap;
      }
    } catch (error) { decoded.forEach((bitmap) => bitmap.close()); throw error; }
    // Só troca o documento depois de validar/carregar todos os recursos. Falhas preservam a sessão.
    useWorkspace.getState().load(result.document, !result.recovered && result.sourceSchemaVersion === 3);
    useWorkspaceUi.getState().reset(assets, memory);
    useTemplateSession.setState({ version: result.version, message: result.recovered ? 'Versão anterior recuperada. Salve para confirmar a recuperação.' : result.sourceSchemaVersion !== 3 ? 'Documento antigo convertido em memória para V3. Salve para confirmar.' : 'Template reaberto.' });
    useNavigation.getState().navigate('editor');
  });
}
/** Inicialização em App, permanece ativa ao navegar para lista ou Sobre. */
export function subscribeCloseProtection() {
  const document = useWorkspace.subscribe(notifyEditorState), session = useTemplateSession.subscribe((next, previous) => { if (next.busy !== previous.busy || next.editorBusy !== previous.editorBusy) notifyEditorState(); });
  notifyEditorState();
  return () => { document(); session(); };
}
