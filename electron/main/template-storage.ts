import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, rename } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { parseWorkspace, workspaceSchema, type Workspace } from '../../src/domain/workspace';
import { workspaceAssetIds } from '../../src/domain/resources';
import { pngDimensions, MAX_PNG_BYTES } from '../../src/shared/png';
import { imageDimensions, imageMediaTypeSchema, MAX_IMAGE_BYTES, validateImageBytes, type ImageMediaType } from '../../src/shared/image';
import { pngBytesSchema, storageIdSchema, type TemplateResult, type TemplateSummary } from '../ipc/storage-contracts';

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const MAX_DECODED_BYTES = 128 * 1024 * 1024;
const digest = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const assetMetadata = z.strictObject({ schemaVersion: z.literal(1), id: storageIdSchema, sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive().max(MAX_PNG_BYTES), width: z.number().int().positive().max(8192), height: z.number().int().positive().max(8192) });
const assetMetadataV2 = z.strictObject({ schemaVersion: z.literal(2), id: storageIdSchema, mediaType: imageMediaTypeSchema, sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().positive().max(MAX_IMAGE_BYTES), width: z.number().int().positive().max(8192), height: z.number().int().positive().max(8192) });
export class StorageError extends Error {}
const fail = (message: string): never => { throw new StorageError(message); };
const missing = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
export interface StorageOptions {
  validatePng: (bytes: Uint8Array) => void;
  validateImage?: (bytes: Uint8Array, mediaType: ImageMediaType) => { width: number; height: number };
  demoPng?: () => Promise<Uint8Array>;
  /** Injeção de falha para testes: antes de publicar o documento principal. */
  beforePublish?: () => void | Promise<void>;
}

/** Somente main: todas as entradas de caminho são IDs restritos, nunca caminhos do renderer. */
export class TemplateStorage {
  readonly root: string;
  constructor(userData: string, private options: StorageOptions) { this.root = resolve(userData, 'inlote-data'); }
  private id(value: string) { if (!storageIdSchema.safeParse(value).success) fail('Identificador de armazenamento inválido.'); return value; }
  private async directory(path: string, create = false) {
    let created = false;
    if (create) { try { await mkdir(path, { mode: 0o700 }); created = true; } catch (error) { if (!(typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST')) throw error; } }
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isDirectory()) fail('Diretório gerenciado inseguro.');
    if (created) {
      const parent = await open(dirname(path), constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
      try { await parent.sync(); } finally { await parent.close(); }
    }
    return path;
  }
  async initialize() {
    // O pai é o userData fornecido pelo Electron; não vem de argumentos IPC.
    await mkdir(resolve(this.root, '..'), { recursive: true, mode: 0o700 });
    await this.directory(this.root, true);
    await this.directory(join(this.root, 'templates'), true);
    await this.directory(join(this.root, 'assets'), true);
  }
  private async folder(collection: 'templates' | 'assets', id: string, create = false) {
    this.id(id); await this.directory(this.root); await this.directory(join(this.root, collection));
    return this.directory(join(this.root, collection, id), create);
  }
  private async read(path: string, limit: number): Promise<Buffer> {
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try { const stat = await handle.stat(); if (!stat.isFile() || stat.size > limit) fail('Arquivo gerenciado inválido ou acima do limite.');
      // Leitura limitada mesmo se outro processo aumentar o arquivo após stat.
      const bytes = Buffer.alloc(stat.size + 1); let length = 0;
      while (length < bytes.length) { const result = await handle.read(bytes, length, bytes.length - length, null); if (!result.bytesRead) break; length += result.bytesRead; }
      if (length > stat.size || length > limit) fail('Arquivo alterado durante leitura ou acima do limite.');
      return bytes.subarray(0, length);
    } finally { await handle.close(); }
  }
  private async optional(path: string, limit: number) { try { return await this.read(path, limit); } catch (error) { if (missing(error)) return null; throw error; } }
  private async currentFile(folder: string) {
    const path = join(folder, 'document.json');
    try { const bytes = await this.optional(path, MAX_DOCUMENT_BYTES); return { bytes, version: bytes ? digest(bytes) : null }; }
    catch (error) {
      // Não lê um JSON excessivo em memória; ainda permite recuperar previous e salvar explicitamente.
      const info = await lstat(path);
      if (error instanceof StorageError && info.isFile() && !info.isSymbolicLink() && info.size > MAX_DOCUMENT_BYTES) {
        return { bytes: null, version: digest(`oversize:${info.dev}:${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`) };
      }
      throw error;
    }
  }
  private async publish(folder: string, name: string, bytes: Uint8Array, before?: () => void | Promise<void>) {
    await this.directory(folder);
    const target = join(folder, name);
    try { const info = await lstat(target); if (info.isSymbolicLink() || !info.isFile()) fail('Destino gerenciado inseguro.'); } catch (error) { if (!missing(error)) throw error; }
    const temporary = join(folder, `.pending-${randomUUID()}`);
    const handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    // Temporários interrompidos são preservados, nunca interpretados como documentos válidos.
    await before?.();
    await rename(temporary, target);
    const directory = await open(folder, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    try { await directory.sync(); } finally { await directory.close(); }
  }
  async putAsset(id: string, input: Uint8Array) {
    this.id(id); const bytes = Buffer.from(pngBytesSchema.parse(input)); this.options.validatePng(bytes);
    const size = pngDimensions(bytes), sha256 = digest(bytes), folder = await this.folder('assets', id, true);
    const original = await this.optional(join(folder, 'original.png'), MAX_PNG_BYTES);
    if (original && digest(original) !== sha256) fail('Esse ID já pertence a outro recurso; imagens gerenciadas não são sobrescritas.');
    const existing = await this.optional(join(folder, 'metadata.json'), 4096);
    const metadata = { schemaVersion: 1 as const, id, sha256, bytes: bytes.length, ...size };
    if (existing) {
      const parsed = assetMetadata.parse(JSON.parse(existing.toString()));
      if (parsed.id !== id || parsed.sha256 !== sha256 || !original) fail('Recurso existente inconsistente.');
      if (JSON.stringify(parsed) !== JSON.stringify(metadata)) fail('Metadados do recurso inconsistentes.');
      return { id };
    }
    if (!original) await this.publish(folder, 'original.png', bytes);
    await this.publish(folder, 'metadata.json', Buffer.from(JSON.stringify(metadata) + '\n'));
    return { id };
  }
  async putImageAsset(id: string, input: Uint8Array, mediaType: ImageMediaType) {
    this.id(id);
    const inspected = validateImageBytes(input, mediaType), bytes = Buffer.from(input);
    if (mediaType === 'image/png') {
      await this.putAsset(id, bytes);
      return { id, mediaType, width: inspected.width, height: inspected.height, bytes: bytes.length, sha256: digest(bytes) };
    }
    const validateImage = this.options.validateImage;
    if (!validateImage) return fail('Validação de JPEG indisponível.');
    const decoded = validateImage(bytes, mediaType);
    if (decoded.width !== inspected.width || decoded.height !== inspected.height) fail('Dimensões JPEG divergentes do decoder.');
    const sha256 = digest(bytes), folder = await this.folder('assets', id, true), file = 'original.jpg';
    const original = await this.optional(join(folder, file), MAX_IMAGE_BYTES);
    if (original && digest(original) !== sha256) fail('Esse ID já pertence a outro recurso; imagens gerenciadas não são sobrescritas.');
    const existing = await this.optional(join(folder, 'metadata.json'), 4096);
    const metadata = { schemaVersion: 2 as const, id, mediaType, sha256, bytes: bytes.length, width: decoded.width, height: decoded.height };
    if (existing) {
      const parsed = assetMetadataV2.parse(JSON.parse(existing.toString()));
      if (parsed.id !== id || parsed.mediaType !== mediaType || parsed.sha256 !== sha256 || !original || JSON.stringify(parsed) !== JSON.stringify(metadata)) fail('Recurso existente inconsistente.');
      return metadata;
    }
    if (!original) await this.publish(folder, file, bytes);
    await this.publish(folder, 'metadata.json', Buffer.from(JSON.stringify(metadata) + '\n'));
    return metadata;
  }
  async getImageAsset(id: string): Promise<{ id: string; bytes: Uint8Array; mediaType: ImageMediaType; width: number; height: number; sha256: string }> {
    try {
      const folder = await this.folder('assets', id);
      const raw: unknown = JSON.parse((await this.read(join(folder, 'metadata.json'), 4096)).toString());
      if (typeof raw === 'object' && raw !== null && 'schemaVersion' in raw && raw.schemaVersion === 1) {
        const meta = assetMetadata.parse(raw), bytes = await this.read(join(folder, 'original.png'), MAX_PNG_BYTES), size = pngDimensions(bytes);
        if (meta.id !== id || meta.sha256 !== digest(bytes) || meta.bytes !== bytes.length || meta.width !== size.width || meta.height !== size.height) fail('Integridade do recurso inválida.');
        this.options.validatePng(bytes);
        return { id, bytes: new Uint8Array(bytes), mediaType: 'image/png', width: size.width, height: size.height, sha256: meta.sha256 };
      }
      const meta = assetMetadataV2.parse(raw), file = meta.mediaType === 'image/png' ? 'original.png' : 'original.jpg';
      const bytes = await this.read(join(folder, file), MAX_IMAGE_BYTES), size = imageDimensions(bytes, meta.mediaType);
      if (meta.id !== id || meta.sha256 !== digest(bytes) || meta.bytes !== bytes.length || meta.width !== size.width || meta.height !== size.height) fail('Integridade do recurso inválida.');
      if (meta.mediaType === 'image/png') this.options.validatePng(bytes);
      else {
        const validateImage = this.options.validateImage;
        if (!validateImage) return fail('Validação de imagem indisponível.');
        const decoded = validateImage(bytes, meta.mediaType);
        if (decoded.width !== size.width || decoded.height !== size.height) fail('Dimensões JPEG divergentes do decoder.');
      }
      return { id, bytes: new Uint8Array(bytes), mediaType: meta.mediaType, width: size.width, height: size.height, sha256: meta.sha256 };
    } catch (error) { if (error instanceof StorageError) throw error; return fail('Recurso ausente, inválido ou inseguro.'); }
  }
  async getAsset(id: string) {
    const image = await this.getImageAsset(id);
    if (image.mediaType !== 'image/png') fail('O recurso não é PNG.');
    pngBytesSchema.parse(image.bytes);
    return { id, png: image.bytes };
  }
  private async validateResources(document: Workspace) {
    let memory = 0; const ids = workspaceAssetIds(document);
    if (ids.length > 256) fail('O template excede o limite de recursos.');
    // Até o incremento B3, V3 continua consumindo o contrato PNG existente.
    for (const id of ids) { this.id(id); const asset = await this.getAsset(id); const size = pngDimensions(asset.png); memory += size.width * size.height * 4; if (memory > MAX_DECODED_BYTES) fail('O template excede 128 MiB de imagens decodificadas.'); }
  }
  private async decode(bytes: Buffer, id: string) {
    const raw: unknown = JSON.parse(bytes.toString('utf8')); const document = parseWorkspace(raw);
    if (document.id !== id) fail('ID do documento não corresponde ao registro.');
    await this.validateResources(document);
    const sourceSchemaVersion = (raw as { schemaVersion: 1 | 2 | 3 }).schemaVersion;
    return { document, sourceSchemaVersion };
  }
  async openTemplate(id: string): Promise<TemplateResult> {
    const folder = await this.folder('templates', id);
    const currentFile = await this.currentFile(folder), current = currentFile.bytes;
    if (current) {
      try { return { ...await this.decode(current, id), recovered: false, version: digest(current) }; } catch { /* tentar somente a versão anterior gerenciada */ }
    }
    const previous = await this.optional(join(folder, 'previous.json'), MAX_DOCUMENT_BYTES);
    if (previous) {
      try { return { ...await this.decode(previous, id), recovered: true, version: currentFile.version ?? digest('missing') }; } catch { /* nenhum candidato válido */ }
    }
    return fail('Template inválido, versão incompatível ou recurso ausente. Nenhuma versão válida foi encontrada.');
  }
  async saveTemplate(input: Workspace, expectedVersion: string | null, asCopy: boolean): Promise<TemplateResult> {
    const source = workspaceSchema.parse(input); this.id(source.id);
    const now = new Date().toISOString();
    const document = asCopy ? workspaceSchema.parse({ ...source, id: randomUUID(), name: `${source.name.slice(0, 190)} (cópia)`, revision: 1, createdAt: now, updatedAt: now }) : source;
    const bytes = Buffer.from(JSON.stringify(document, null, 2) + '\n');
    if (bytes.length > MAX_DOCUMENT_BYTES) fail('Documento acima do limite de 10 MiB.');
    if (workspaceAssetIds(document).includes('demo-landscape') && this.options.demoPng) await this.putAsset('demo-landscape', await this.options.demoPng());
    await this.validateResources(document);
    const folder = await this.folder('templates', document.id, true);
    const currentFile = await this.currentFile(folder), current = currentFile.bytes;
    const previous = current ? null : await this.optional(join(folder, 'previous.json'), MAX_DOCUMENT_BYTES);
    if (!asCopy && (currentFile.version ?? (previous ? digest('missing') : null)) !== expectedVersion) fail('O template mudou no disco. Reabra-o ou salve como cópia.');
    if (asCopy && (currentFile.version || previous)) fail('Já existe um template com esse ID.');
    if (current && digest(current) === digest(bytes)) return { document, version: digest(bytes), recovered: false, sourceSchemaVersion: 3 };
    if (current) {
      let valid = false; try { await this.decode(current, document.id); valid = true; } catch { /* conservar backup anterior */ }
      if (valid) await this.publish(folder, 'previous.json', current);
    }
    await this.publish(folder, 'document.json', bytes, async () => {
      await this.options.beforePublish?.();
      const latest = await this.currentFile(folder);
      if (latest.version !== currentFile.version) fail('O template mudou durante a gravação. Salve como cópia.');
    });
    return { document, version: digest(bytes), recovered: false, sourceSchemaVersion: 3 };
  }
  async listTemplates(): Promise<TemplateSummary[]> {
    await this.directory(this.root); const folder = await this.directory(join(this.root, 'templates'));
    const entries = await readdir(folder, { withFileTypes: true }); const result: TemplateSummary[] = [];
    if (entries.length > 1000) fail('Limite de 1000 registros atingido; não foi possível listar com segurança.');
    for (const entry of entries) {
      if (!entry.isDirectory() || !storageIdSchema.safeParse(entry.name).success) continue;
      try { const item = await this.openTemplate(entry.name); result.push({ id: entry.name, name: item.document.name, createdAt: item.document.createdAt, updatedAt: item.document.updatedAt, status: item.recovered ? 'recovered' : 'ready' }); }
      catch { result.push({ id: entry.name, name: 'Template indisponível', createdAt: null, updatedAt: null, status: 'unavailable' }); }
    }
    return result.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }
}
