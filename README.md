# InLote

**Editor desktop local de templates gráficos para Feed e Story.**

**Maturidade:** Alpha funcional, com homologação realizada no Linux Mint, conforme informado pelo titular na OS-05.10. A geração em lote permanece planejada. O código próprio está sob licença MIT; instaladores ainda dependem da revisão do conteúdo empacotado e dos avisos de terceiros.

InLote é um aplicativo desktop para criar, editar e exportar composições PNG em dois formatos. Os documentos e imagens importadas são mantidos no armazenamento local gerenciado pelo aplicativo. O código disponível busca reunir edição visual, reaproveitamento de conteúdo e organização de imagens, sem exigir um serviço remoto durante o uso.

## Problemas que procura resolver

- Manter versões Feed e Story de uma composição no mesmo documento, com geometrias independentes.
- Reutilizar texto e imagem entre pranchetas sem compartilhar posição, tipografia ou recorte.
- Guardar templates e imagens importadas localmente e reabri-los depois.
- Organizar imagens em uma biblioteca local antes de sua integração ao editor.

## Estado das funcionalidades

| Estado | Funcionalidades |
| --- | --- |
| Implementado no código; coberto por testes automatizados | Edição de texto, imagem PNG, retângulo e elipse; Feed 1080 × 1440 e Story 1080 × 1920; seleção, camadas, alinhamento, guias, zoom, undo/redo; conteúdo vinculado e campos dinâmicos; composição e exportação PNG; validação e migração de documentos V1/V2 para V3. |
| Implementado; homologado no Linux Mint conforme informação do titular | Fluxos do editor, templates persistidos, renderização e Biblioteca Local. A homologação informada não equivale a uma nova execução da suíte nesta etapa documental; registros históricos estão em [`docs/verification.md`](docs/verification.md). |
| Implementado, com limite de integração | Biblioteca de imagens PNG/JPEG com pastas, busca, miniaturas e operações de organização. O editor só renderiza assets PNG; inserir itens da biblioteca no canvas não está disponível. |
| Planejado | Integração da Biblioteca Local ao editor. Outros itens do roadmap estão descritos em [`ROADMAP.md`](ROADMAP.md). |

Não há importação de dados CSV/JSON em linhas nem produção automatizada de peças em lote. B3 e B4 não são declarados concluídos nesta documentação.

## Tecnologias

Electron, React, TypeScript, Vite, Konva/react-konva, Zustand, Zod e Vitest. Playwright é usado pelos scripts smoke. Seis famílias de fontes Fontsource Variable estão empacotadas para uso offline. A revisão estática de procedência e licenças está em [`docs/provenance-and-licenses.md`](docs/provenance-and-licenses.md); os avisos consolidados de futuros instaladores permanecem pendentes.

## Requisitos e execução

O `package.json` declara Node.js `>=22.12.0 <23 || >=24.0.0` e não declara uma faixa de versões do npm. O projeto foi desenvolvido para desktop Linux e a homologação foi realizada no Linux Mint, conforme informado pelo titular na OS-05.10. Não há base para afirmar suporte a outros sistemas operacionais.

Com Node.js compatível e dependências instaladas conforme o lockfile:

```bash
npm install
npm run dev
```

`npm run dev` compila o processo Electron, inicia o Vite e abre o aplicativo. Para compilar e abrir a versão construída:

```bash
npm run build
npm start
```

O build não produz instalador ou AppImage. A origem dos scripts é [`package.json`](package.json), `scripts/dev.mjs` e `scripts/build-electron.mjs`.

## Fluxo de utilização

1. Abra **Criar ou editar template** para começar uma sessão.
2. Edite as pranchetas Feed e Story; adicione texto, formas e imagens PNG locais.
3. Use conteúdo vinculado quando desejar sincronizar o texto ou imagem entre as duas pranchetas. A geometria e a aparência continuam independentes.
4. Exporte a prancheta como PNG. Exportar não salva o documento.
5. Use **Salvar template**, **Salvar como cópia** e **Meus templates** para persistir e reabrir o trabalho.
6. Use **Biblioteca** para importar e organizar PNG/JPEG. Inserção direta no editor ainda não existe.

Detalhes do fluxo estão em [`docs/USAGE.md`](docs/USAGE.md); instalação e execução estão em [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

## Estrutura e arquitetura

- `src/domain`: esquemas e regras de documentos, campos, geometria e biblioteca.
- `src/features`: interfaces de edição, templates e Biblioteca Local.
- `src/rendering`: composição compartilhada pela prévia e exportação.
- `electron/main`: armazenamento gerenciado, exportação e serviços privilegiados.
- `electron/preload` e `electron/ipc`: API restrita entre interface e processo principal.
- `scripts`: desenvolvimento, build e cenários smoke.
- `tests`: testes automatizados e fixtures sintéticas.
- `docs/decisions`: decisões arquiteturais existentes.

O armazenamento de templates usa JSON V3 e assets gerenciados por ID em `app.getPath('userData')/inlote-data`. A biblioteca persiste seu índice JSON e binários. IPC validado separa a interface do acesso ao disco. Veja [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Testes disponíveis

Os comandos definidos em `package.json` incluem:

```bash
npm run typecheck
npm test
npm run test:smoke
npm run test:smoke:editor
npm run test:smoke:library
npm run test:smoke:library:b2
npm run test:smoke:rendering
npm run test:smoke:persistence
npm run test:smoke:linked
npm run build
npm run check
```

`npm run check` encadeia typecheck, testes Vitest e build. Os smoke iniciam Electron/Playwright e requerem ambiente gráfico compatível. Esses comandos estão disponíveis, mas não foram executados como parte desta etapa de documentação.

## Limitações conhecidas

Não há produção em lote, importação CSV/JSON de registros, inserção da biblioteca no canvas, suporte de renderização JPEG, instalador, sincronização remota ou backup externo guiado. Há limites de tamanho para imagens e documentos; recursos não usados podem permanecer no armazenamento. Consulte [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md).

## Roadmap

O plano é apresentado como funcionalidades pretendidas, sem datas ou alegação de conclusão:

- Inserir no editor imagens já organizadas na Biblioteca Local.
- Renderizar imagens JPEG usadas em templates, se essa integração for aprovada.
- Avaliar suporte a dados tabulares e geração de múltiplas peças como trabalho futuro.

Veja [`ROADMAP.md`](ROADMAP.md). CSV/JSON e produção em lote não estão disponíveis.

## Contribuição, segurança e licença

Leia [`CONTRIBUTING.md`](CONTRIBUTING.md) antes de propor mudanças e [`SECURITY.md`](SECURITY.md) para o estado do canal de reporte. O código e os assets sintéticos próprios do InLote são distribuídos sob a licença MIT, aprovada pelo titular: [`LICENSE`](LICENSE), com `Copyright (c) 2026 4bi04el`. A MIT do projeto não se aplica às fontes OFL nem ao código de terceiros, que mantêm suas licenças, copyrights e atribuições. Consulte [`docs/provenance-and-licenses.md`](docs/provenance-and-licenses.md), [`docs/font-licenses.md`](docs/font-licenses.md) e `licenses/fonts/`.

O inventário completo para o primeiro commit está em [`docs/git-inventory.txt`](docs/git-inventory.txt); a revisão de distribuição está em [`docs/distribution-review.txt`](docs/distribution-review.txt).

Texto de apresentação destinado ao site: [`docs/SITE-CONTENT.md`](docs/SITE-CONTENT.md).
