# Arquitetura

## Visão geral

InLote é um aplicativo desktop Electron com interface React/TypeScript. O renderer apresenta o editor, a lista de templates e a Biblioteca Local. Operações de persistência e acesso a imagens são executadas pelo processo principal por meio de uma API de preload e contratos IPC validados.

## Componentes

- `src/domain`: esquemas Zod e regras puras de documentos, conteúdo, geometria e biblioteca.
- `src/features/editor`: edição em memória, seleção, camadas, histórico e propriedades.
- `src/features/templates`: sessão, lista, abertura e salvamento de templates.
- `src/features/library`: interface para organizar imagens e pastas.
- `src/rendering`: composição usada tanto pela prévia quanto pela exportação PNG.
- `electron/main`: serviços de armazenamento, validação de imagens e operação de exportação.
- `electron/preload` e `electron/ipc`: superfície permitida e validação de entradas e saídas.

## Documento e composição

O documento canônico atual é um workspace V3. Ele contém pranchetas Feed e Story, instâncias visuais, conteúdos compartilháveis e campos dinâmicos. Posição, tipografia, dimensões e recorte pertencem a cada instância. A composição projeta os conteúdos resolvidos para um template de renderização; prévia e exportação usam essa projeção.

O código inclui migração explícita de templates V1 e workspaces V2 para V3. A conversão ocorre em memória, com salvamento posterior explícito. A serialização e validação estão em `src/domain/workspace.ts`, `src/domain/workspace-v2.ts` e `src/infrastructure/json-document.ts`.

## Persistência

O processo principal grava os dados sob `app.getPath('userData')/inlote-data`. Templates são JSON e recursos são arquivos gerenciados identificados por ID. O armazenamento usa verificações de integridade, cópia anterior de documento e publicação por arquivo temporário e rename. Não há SQLite.

A Biblioteca Local mantém índice JSON, imagens PNG/JPEG e miniaturas geradas. Embora a biblioteca aceite os dois formatos, o renderer de templates atualmente suporta PNG. Inserir um item da biblioteca no editor não está implementado.

## Fronteiras de segurança

O processo renderer não recebe caminhos arbitrários para o sistema de arquivos. Operações passam pela API de preload, contratos IPC e validação do processo principal. A configuração Electron documentada usa sandbox, `contextIsolation`, `nodeIntegration` desativado, CSP e bloqueio de navegação/rede não autorizada. Consulte `electron/main/security.ts` e as decisões `docs/decisions/0002-fronteiras-de-seguranca.md`, `0008-persistencia-gerenciada.md` e `0011-biblioteca-local-de-elementos.md`.

Esta descrição resume o código e decisões presentes; não constitui auditoria independente.

## Pastas relevantes

```text
electron/     processo principal, preload e contratos IPC
src/domain/   modelos e regras de domínio
src/features/ interfaces e fluxos do aplicativo
src/rendering composição e geometria de saída
scripts/      desenvolvimento, build e smoke
tests/        testes automatizados e fixtures
docs/         decisões, verificação e documentação
```
