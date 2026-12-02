# ADR 0003 — Documentos JSON versionados e identidade separada

Data: 2026-11-06. Status: modelos e codec implementados; armazenamento em disco fica para a etapa de persistência.

## Decisão
Esquemas Zod são a fonte dos tipos TypeScript de Template, Format, Canvas, VisualElement, DynamicField e Brand. Template e Brand possuem schemaVersion=1. Versões desconhecidas são rejeitadas; não tentar converter ou apagar silenciosamente dados futuros.

Templates registram dimensões exatas, revisão, elementos ordenados e campos dinâmicos. Elementos de texto, imagem e forma usam união discriminada. Ordem do array define empilhamento. Campos têm identificador, chave de importação, nome, tipo, padrão e obrigatoriedade. Vínculos usam identificadores estáveis e são validados quanto à existência e tipo.

Marcas ficam em documentos separados, com paleta, fontes e logotipos próprios. O modelo inicial permite um slot de logotipo em elementos de imagem; resolução completa dos tokens de marca será definida na etapa de marcas. Nenhum nicho comercial faz parte do domínio.

A infraestrutura atual somente converte e valida JSON em memória. Não inclui salvar/reabrir, autosave, recuperação ou migrações: pertencem a etapas futuras. Quando houver arquivos, usar gravação temporária e substituição atômica, cópia recuperável e biblioteca local de recursos referenciados por ID.

## Alternativas e consequências
SQLite não é necessário para o volume inicial. Separar modelos do canvas evita acoplamento ao Konva e permite testar regras sem renderização. Validações adicionais de recursos e migrações entram quando esses recursos existirem.

Referência: https://konvajs.org/docs/data_and_serialization/Best_Practices.html
