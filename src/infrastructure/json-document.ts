import { z } from 'zod';
import { brandSchema, templateSchema } from '../domain/documents';
import { parseWorkspace, workspaceSchema } from '../domain/workspace';
import { workspaceSchema as workspaceV2Schema } from '../domain/workspace-v2';

const documents = z.union([templateSchema, brandSchema, workspaceV2Schema, workspaceSchema]);
export type PersistentDocument = z.infer<typeof documents>;

/** Codec puro: acesso ao sistema de arquivos será exclusivo do processo principal. */
export function serializeDocument(document: PersistentDocument): string {
  return JSON.stringify(documents.parse(document), null, 2) + '\n';
}

export function parseTemplateJson(json: string) {
  return templateSchema.parse(JSON.parse(json) as unknown);
}

export function parseBrandJson(json: string) {
  return brandSchema.parse(JSON.parse(json) as unknown);
}

/** Codec em memória: versões antigas passam por conversão explícita, sem gravação. */
export function parseWorkspaceJson(json: string) { return parseWorkspace(JSON.parse(json) as unknown); }
