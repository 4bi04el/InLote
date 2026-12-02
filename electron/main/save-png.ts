import { dialog, nativeImage, type BrowserWindow } from 'electron';
import { writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { FORMATS } from '../../src/domain/documents';
import { assertPngFormat } from '../../src/shared/png';
import type { SavePngRequest, SavePngResult } from '../ipc/contracts';

export async function savePng(window: BrowserWindow, request: SavePngRequest): Promise<SavePngResult> {
  assertPngFormat(request.png, request.format);
  const image = nativeImage.createFromBuffer(Buffer.from(request.png));
  const size = image.getSize();
  const expected = FORMATS[request.format];
  if (image.isEmpty() || size.width !== expected.width || size.height !== expected.height) throw new Error('O PNG não pôde ser validado.');
  const destination = await dialog.showSaveDialog(window, {
    title: 'Exportar PNG', defaultPath: `inlote-${request.format}.png`,
    filters: [{ name: 'Imagem PNG', extensions: ['png'] }],
    properties: ['showOverwriteConfirmation'],
  });
  if (destination.canceled || !destination.filePath) return { status: 'cancelled' };
  if (extname(destination.filePath).toLowerCase() !== '.png') throw new Error('Escolha um nome terminado em .png.');
  try {
    // Nunca sobrescreve um arquivo anterior, mesmo se o destino mudar após o diálogo.
    await writeFile(destination.filePath, request.png, { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('Já existe um arquivo com esse nome. Escolha outro nome.');
    throw new Error('Não foi possível salvar o PNG no destino escolhido.');
  }
  return { status: 'saved' };
}
