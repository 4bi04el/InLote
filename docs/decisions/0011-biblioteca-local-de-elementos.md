# Decisão 0011 — Biblioteca Local de Elementos

Data: 2026-11-06. Estado: decisão aprovada; **B1 implementado na branch `feat/biblioteca-local`; B2 da interface implementado e aguardando validação gráfica Linux Mint**. B3 (integração com editor), B4 e produção em lote permanecem fora do escopo. Resultados reais de validação estão em `docs/verification.md`.

## Estado atual inspecionado

- Branch `feat/biblioteca-local`; HEAD `72de709 test: corrigir validacao grafica de pan e zoom`; árvore Git limpa no início da análise. `main` não foi alterada. O estado fornecido pelo usuário confirma a conclusão da 4A.2.
- O armazenamento fica em `app.getPath('userData')/inlote-data`. `TemplateStorage` armazena documentos em `templates/<templateId>/document.json` e `previous.json`; assets em `assets/<assetId>/original.png` e `metadata.json`.
- Cada asset atual é PNG imutável, validado por assinatura, dimensões, decoder nativo, tamanho, metadados e SHA-256. IDs de pasta física são restritos; não são aceitos caminhos do renderer. Escrita é temporária/atômica, com `fsync` e rename; diretórios e arquivos recusam symlinks.
- V3 guarda referências a imagens como `assetId` em `contents` ou `dynamicFields`. `workspaceAssetIds` inclui os valores fixos e padrões de imagem, inclusive campos sem instância. Prévia, reabertura e exportação resolvem os bytes por ID. Renomear/mover uma entidade da biblioteca não pode mudar esses IDs nem os documentos.
- O preload já expõe operações explícitas e validadas por Zod. `putAsset`/`getAsset` são limitados a IDs e bytes PNG; não expõem filesystem. `setEditorState` informa dirty/busy, mas não informa ao main todos os assets usados na sessão não salva.
- A interface 4A.2 tem navegação recolhível, editor com toolbar, viewport, camadas e propriedades. A navegação inclui início, editor, templates, demonstração interna e sobre. Não existe rota ou catálogo de recursos.
- Testes existentes cobrem armazenamento temporário, round-trip V3, assets PNG, hash, limites, symlinks, IDs inseguros, recuperação, importação interrompida, referências ausentes, preload/IPC e segurança Electron. `npm run test:smoke` usa perfil `userData` isolado.

## Problema e objetivos

O acervo atual só conhece assets adicionados a templates. Não há nome independente, pasta, busca, miniatura, catálogo global ou registro de referências em diferentes templates. A próxima etapa deve permitir organização livre por pastas e subpastas, importação PNG/JPEG, pesquisa, miniaturas e inserção no editor, mantendo documentos V3 válidos ao reorganizar ou remover entradas do catálogo.

Tags e favoritos ficam fora da primeira versão. Pastas/subpastas e busca textual cobrem a organização inicial sem introduzir um segundo sistema de classificação.

## Decisão de armazenamento

Manter JSON para metadados e os binários no armazenamento existente; **não adicionar SQLite**. A biblioteca é local, de um único perfil Electron, inicialmente limitada a milhares de registros, e as operações centrais são CRUD simples serializado pelo main. SQLite adicionaria dependência, migração, backup e superfície de recuperação sem necessidade de consulta relacional demonstrada. Reavaliar somente se medições reais mostrarem latência ou contenção inaceitáveis.

Adicionar, sem alterar o contrato V3, um documento indexador versionado em `inlote-data/library/index.json` e cópia válida anterior `index.previous.json`. O indexador contém apenas entidades e metadados; **não contém caminhos físicos nem bytes de imagem**. A publicação usa o mesmo padrão de temporário exclusivo, escrita, `fsync`, rename e sincronização do diretório já usado por `TemplateStorage`. Se o índice atual for inválido, ler a cópia anterior como recuperação explícita; não reparar/sobrescrever automaticamente.

Os arquivos continuam em `inlote-data/assets/<assetId>/`. O asset é o objeto binário imutável; o registro mutável da biblioteca associa `assetId` a nome e pasta. A miniatura é derivada/cache separado, pequena e regenerável, nunca fonte do template. Gerá-la no main com `nativeImage` e servi-la por operação específica de thumbnail/ID; nunca retornar URL ou caminho de disco.

Para JPEG, ampliar o modelo de asset interno, não o Workspace V3. B1 guarda bytes originais PNG/JPEG, valida assinatura, dimensões e decodificação no main. PNG existente usa metadata schemaVersion 1; novos JPEGs usam schemaVersion 2 com MIME e arquivo `original.jpg`. `getLibraryImage` devolve bytes e MIME pela API específica da biblioteca; `getAsset` existente continua PNG-only. Essa separação mantém os templates V3 e o renderer atuais seguros até B3 implementar explicitamente suporte JPEG no editor. Não converter JPEG no renderer.

Limites iniciais propostos, a confirmar por testes de desempenho: 20 MiB por arquivo, 8192 px por lado, 128 MiB decodificados por imagem, importação em série com lote máximo de 20 arquivos e 100 MiB de bytes de entrada. Até 5.000 itens e 1.000 pastas, nomes até 200 caracteres, lista paginada em blocos de até 100 itens. O índice continua limitado a 10 MiB. Esses limites não relaxam o orçamento total de 128 MiB do documento/sessão e podem ser menores quando muitos bitmaps forem carregados simultaneamente.

## Modelo de dados proposto

`LibraryIndex` (`schemaVersion: 1`, timestamps/revisão) contém arrays simples e válidos por Zod:

```ts
type LibraryFolder = {
  id: string;                 // ID aleatório restrito, nunca derivado do nome
  name: string;
  parentId: string | null;    // null representa a raiz lógica
  createdAt: string;
  updatedAt: string;
};

type LibraryItem = {
  id: string;                  // identidade estável da entrada do catálogo
  assetId: string;             // identidade imutável do binário usado pelo Workspace V3
  name: string;
  folderId: string | null;
  mediaType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  bytes: number;
  sha256: string;
  createdAt: string;
  updatedAt: string;
};
```

Em B1, uma entrada por `assetId` evita aliases ambíguos; o mesmo recurso pode ser usado em qualquer quantidade de templates. A identidade do item (`id`) é separada da identidade do binário (`assetId`). O item recebe UUID aleatório; o `assetId` é determinístico (`img-` + SHA-256), permitindo repetir uma importação após interrupção sem duplicar bytes. Duplicata retorna o item existente e não o move nem renomeia. Aliases ficam posteriores.

`LibraryFolder` é uma árvore lógica no JSON, não uma árvore de diretórios. Nomes são únicos entre irmãos após normalização Unicode NFKC e comparação sem distinção entre maiúsculas/minúsculas. IDs são estáveis. Validar pai existente, ausência de ciclos, limite de profundidade (proposto: 16) e unicidade. Excluir inicialmente apenas pastas vazias; mover subárvore verifica ciclos. `folderId: null` é a pasta raiz.

`LibraryItem` tem nome editável, independente do nome original e do caminho do arquivo escolhido. Não guardar caminho de origem. Validar extensão/MIME declarado contra assinatura, sem confiar no nome. Normalizar basename, remover controles/separadores, limitar tamanho e rejeitar nome vazio. Busca é texto literal normalizado, não regex e não consulta paths.

## Regras de consistência e integridade

1. Templates continuam contendo somente `assetId`. Nome, pasta, miniatura e posição na biblioteca jamais entram em V3.
2. Renomear/mover item ou qualquer ancestral só atualiza o indexador. `assetId`, hash, binário, templates e `previous.json` não mudam.
3. Vários templates podem referenciar o mesmo `assetId`; a validação existente de abertura/salvamento continua exigindo binário íntegro. A contagem de uso é derivada percorrendo documentos atuais e backups válidos, incluindo defaults de campos de imagem.
4. Remover item da biblioteca exige confirmação e apresenta o número de templates encontrados. Essa ação remove somente o registro do índice; nunca apaga o binário, mesmo quando a contagem observada é zero. Assim não invalida templates, backups, histórico ou sessão não salva. O espaço não é recuperado nesta etapa.
5. **Não implementar substituição no mesmo `assetId`.** Para usar outra imagem, importar outro item/ID e trocar explicitamente o conteúdo da instância selecionada. Só essa instância/template muda. Não propagar substituição global a vários documentos.
6. Item cujo binário/manifesto falta ou falha hash/decoder aparece como indisponível; não pode ser inserido. Template que usa asset ausente continua indisponível conforme o contrato 4A. Uma miniatura ausente pode ser regenerada do original; não usar miniatura para recuperar um original.
7. Ordem de importação: main valida/decodifica; grava objeto imutável e metadados; gera/publica miniatura derivada; por último publica índice. Falha antes do índice pode deixar asset não listado e preservado; repetir a importação ou um reparo explícito pode reutilizá-lo. Nenhum arquivo parcial vira recurso disponível.
8. O índice referencia recursos por IDs; caminhos são construídos apenas no main a partir de IDs validados. O IPC não recebe diretórios, extensões, destinos ou paths.
9. V1/V2/V3 mantêm a mesma migração atual. A inclusão de item na biblioteca não migra nem reinterpreta documento. Portabilidade entre perfis/dispositivos ainda não é oferecida: um V3 copiado sem os assets deixa de ser autocontido. Um futuro pacote portátil deve conter manifesto + JSON + bytes verificados e importar com política explícita de colisão/remapeamento de IDs.

## IPC e fronteiras de segurança futuras

Adicionar somente métodos nominados no preload, com Zod estrito no renderer/preload/main, aridade fixa, verificação de remetente/frame/URL e resposta validada. Candidatos: listar pastas; criar/renomear/mover/excluir pasta; listar/pesquisar/paginar itens; importar lote de bytes + nomes declarados + folderId; renomear/mover/remover item; obter thumbnail por `assetId`; consultar usos. Nenhum método genérico `invoke`, leitura por caminho ou retorno de path.

O renderer recebe arquivos apenas após escolha explícita via File API. O main repete assinatura/MIME/limites/dimensões e valida com decoder nativo, calcula hash e IDs, serializa operações e grava sob `userData`. Rejeitar buffers excessivos antes de copiar/decodificar; não seguir links simbólicos; persistir em diretórios privados e arquivos temporários exclusivos. O nome entregue pelo renderer é metadado não confiável. SVG, GIF animado e formatos fora de PNG/JPEG ficam rejeitados no primeiro incremento.

Manter `sandbox`, `contextIsolation`, `nodeIntegration=false`, `webSecurity`, CSP, bloqueio de rede e o esquema de userData isolado dos smokes. Miniaturas e originais chegam como bytes pela API local; nenhum serviço, CDN ou URL remota.

## Interface proposta

Adicionar uma rota **Biblioteca local** à navegação recolhível existente, sem ocupar o editor de canvas. A tela tem cabeçalho com breadcrumb/pasta atual, busca textual e botão **Importar imagens**; árvore de pastas recolhível à esquerda; grade central de miniaturas com nome e dimensões; paginação/virtualização simples somente se o teste de desempenho exigir. Estados distinguem carregando, vazio da biblioteca, vazio da pasta, nenhum resultado, importando com progresso por arquivo, item inválido/ausente e falha recuperável.

Criar/renomear/excluir/mover pasta e item via menus acessíveis acionáveis por botão/teclado, não exclusivamente menu contextual de clique direito. Excluir item mostra confirmação e usos em templates. No futuro B3, botões **Adicionar à prancheta ativa** e **Substituir imagem selecionada** serão explícitos; seleção de destino/prancheta deve continuar isolada e a aparência visual não muda ao reutilizar asset. Importação de múltiplos arquivos não bloqueia a tela sem progresso/cancelamento seguro; cancelar impede novos itens, preservando os já publicados.

Favoritos e tags não entram no primeiro release. A hierarquia de pastas já permite categorias arbitrárias como marca, nicho e cliente. Não incluir pastas pré-criadas obrigatórias.

## Registro de implementação B1

- `LibraryIndex` schemaVersion 1 vive em `inlote-data/library/index.json`, com `index.previous.json`; pastas são lógicas e até 16 níveis. Pastas só podem ser removidas vazias. Remover um item tira sua entrada do catálogo, mas mantém original e miniatura no disco. IDs de entrada são UUIDs; `assetId` é separado e deriva do SHA-256 do binário (`img-<sha256>`), permitindo retry idempotente após falha entre publicação do asset e do índice.
- B1 importa uma imagem por chamada IPC (PNG/JPEG), valida MIME real, dimensões e limite de 20 MiB/8192 px/128 MiB decodificados; arquivo original fica em `assets/<assetId>/original.png` ou `original.jpg`. PNG mantém manifesto v1; JPEG usa manifesto v2. Assets antigos PNG permanecem legíveis.
- Miniaturas PNG de no máximo 256×256 e 1 MiB são derivadas com `nativeImage` no main em `library/thumbnails/<assetId>.png`. Cache ausente/inválido é reconstruído do original; falha recuperável da miniatura não invalida importação. O original não é alterado.
- O índice tem gravação atômica, fila serial por instância e comparação SHA-256 para detectar mudanças externas. Se índice atual/backup estiver corrompido, operações mutáveis param até confirmação explícita; bytes inválidos são preservados com nomes de recuperação por hash. Falhas entre gravação de asset e publicação do índice deixam o binário órfão preservado; repetir importação reutiliza o mesmo `assetId`.
- Os canais B1 são nominados e validados nos contratos, preload e main: listar/criar/renomear/mover/excluir pastas; listar/importar/renomear/mover/remover itens; ler miniatura/imagem e contar templates que usam o asset; confirmar recuperação. Nenhum canal aceita caminho de disco ou expõe APIs Node. Exclusão lógica nunca remove bytes.
- Ajuste de compatibilidade: documentos V3 e `getAsset` seguem PNG-only. A API B1 específica pode resolver PNG/JPEG por `LibraryItem.id`, mas a persistência V3 recusa JPEG por enquanto. O editor e renderer existentes permanecem inalterados; suporte de JPEG em templates pertence ao escopo B3 com atualização explícita e testes.
- B1 não inclui UI nem importação múltipla dentro de uma chamada; B2 pode percorrer chamadas de importação individuais com progresso e cancelamento entre arquivos.

## Incrementos, dependências e critérios

### B1 — Domínio, armazenamento e contratos

- **Objetivo:** schema `LibraryIndex`, repositório JSON atômico/recuperável, CRUD de pasta/item, importação PNG/JPEG validada, SHA/deduplicação, thumbnails no main e IPC restrito.
- **Prováveis arquivos:** novos `src/domain/library.ts`, `electron/main/library-storage.ts` ou extensão isolada de `TemplateStorage`, novos `electron/ipc/library-contracts.ts`; ajustes mínimos em `electron/main/index.ts`, preload e declarações globais. Nenhum `workspace.ts`, schema V3 ou README funcional muda nesta fase.
- **Dependências:** políticas acima decididas; decoder nativo para JPEG validado no Linux; limite de lote e comportamento de duplicata fechados.
- **Aceitação:** operações validadas e atômicas; falha/corrupção recupera índice anterior sem gravação silenciosa; ids/path traversal/symlinks/MIME falso/tamanho excessivo rejeitados; assets anteriores PNG schemaVersion 1 ainda abrem; renomear/mover/remover índice mantém o asset usado por templates acessível.
- **Riscos:** memória de IPC/decoder em lote, tempo de hashing, compatibilidade do metadata v1, transação arquivo→índice e contenção com salvamento de templates. Serializar todos os acessos pelo main existente e fazer lote sequencial.
- **Testes:** unitários Zod/tree/hash/busca/dedup; persistência em diretórios temporários com falha antes/depois de cada publicação, recuperação, colisão, symlink e asset antigo; contratos de remetente/aridade/retorno sem path; JPEG reais e PNGs sintéticos/fixture por decoder nativo.

### B2 — Biblioteca visual e gerenciamento

- **Objetivo:** rota, árvore navegável, breadcrumb, grid, miniaturas lazy por ID, busca, importação múltipla com progresso, renomear/mover/remover e mensagens/estados acessíveis.
- **Prováveis arquivos:** `src/app/navigation.ts`, `App.tsx`, `styles.css`, novos `src/features/library/Library.tsx`, `library-store.ts` e componentes pequenos somente se compartilhados; testes de UI.
- **Dependências:** B1 e formatos/contratos estabilizados.
- **Aceitação:** árvore livre sem estruturas pré-criadas, operações persistem após reinício, busca funciona em biblioteca/pasta definida, miniaturas são independentes dos originais, duplicatas têm decisão explícita e exclusão explica que binário é preservado.
- **Riscos:** volume alto de miniaturas/IPC, concorrência de importação e acessibilidade de menus. Paginar metadados e carregar apenas miniaturas visíveis; imports em série com progresso.
- **Testes:** navegação/CRUD por teclado e pointer, busca sem resultado, pastas vazias/não vazias, import cancelado/parcial, duplicatas, miniaturas ausentes e reabertura da aplicação.

### B3 — Integração com editor e templates

- **Objetivo:** selecionar item e inserir imagem no Feed/Story ativo; reutilizar mesmo asset em vários templates; opção explícita de substituir instância selecionada; campo dinâmico de imagem continua usando `assetId`/default existente.
- **Prováveis arquivos:** `src/features/library/Library.tsx`, `src/features/editor/Editor.tsx`, `workspace-ui.ts`, `src/features/templates/session.ts`, `src/domain/resources.ts`, `src/rendering/assets.ts`, `CompositionCanvas.tsx`, tipos globais e testes.
- **Dependências:** B1/B2. Definir fluxo de navegação biblioteca→editor sem perder sessão, carregamento binário/bitmap e orçamento 128 MiB.
- **Aceitação:** inserir cria novo ID de instância e mantém asset ID; não copia/adapta propriedade visual de outra utilização; layout independente entre pranchetas/templates; salvar/reabrir, undo/redo e exportação continuam funcionando. Nome/pasta não afetam uso. Substituição atinge apenas instância indicada.
- **Riscos:** carregamento de bitmaps em memória, assets usados por conteúdo dinâmico sem instância, documento dirty, budget/undo e falha de decode. Validar e decodificar antes de commit; falha mantém documento/histórico intactos.
- **Testes:** inserir repetido em pranchetas/templates, campo de imagem, substituição local, seleção ativa, limites de memória, undo/redo, renomear/mover/remover entrada preservando V3 e PNG Feed/Story.

### B4 — Estabilização

- **Objetivo:** regressão integrada, acessibilidade, desempenho do índice/miniaturas, documentação e validação gráfica Linux Mint.
- **Prováveis arquivos:** smokes em `scripts/`, testes storage/security/rendering, README, AGENTS quando a implementação for autorizada, `docs/verification.md` e ADR de encerramento se decisões mudarem.
- **Aceitação:** `npm run check`, `npm audit`, `npm run test:smoke`; perfil smoke independente; PNGs exatos 1080×1440 e 1080×1920; integração visual real aprovada ou pendência explicitamente registrada. Nenhuma falha atinge userData real.
- **Riscos:** diferenças decoder JPEG Linux, tamanho da biblioteca e inicialização lenta. Medir perfil com conjunto representativo e preservar os limites/fallbacks.
- **Testes:** smoke com import, miniatura, inserção, salvar/reabrir, remover entrada em uso, exportação, contagem/referências, arquivos inválidos e recuperação.

## Critérios globais de aceite e não objetivos

Critérios globais: pastas arbitrárias/subpastas persistem; PNG/JPEG validado funciona offline; busca/miniatura operam sem paths expostos; mover/renomear não muda V3; um asset pode ser utilizado em múltiplos documentos; exclusão nunca remove bytes usados; assets PNG existentes abrem; PNG exportado preserva dimensões/pixels; segurança Electron permanece.

Fora do escopo: SQLite, tags, favoritos, pastas obrigatórias, substituição global de asset, exclusão física/coleta automática de binários, portabilidade/pacote de templates, SVG/GIF, marcas, importação CSV/JSON de dados e produção em lote. Nenhuma dependência nova é prevista; qualquer proposta futura deve ser justificada e aprovada antes de instalação.

## Reversão e execução

Alterações da futura implementação devem ocorrer na branch dedicada `feat/biblioteca-local` e em incrementos pequenos, mantendo o estado aprovado da 4A.2 recuperável. Índice novo pode ser ignorado por versões antigas, mas qualquer dado da biblioteca deve permanecer sem apagar assets; se rollback de código for necessário, preservar `inlote-data/library` e os binários. Não alterar `main`, não migrar dados de usuário e não instalar pacotes automaticamente.

## Registro de implementação B2

- A rota Biblioteca reutiliza a navegação existente e os métodos B1 do preload sem adicionar canais IPC ou alterar o esquema V3. Pastas seguem lógicas; a UI não cria diretórios com nomes fornecidos pelo usuário.
- A tela apresenta árvore hierárquica, breadcrumb, busca global por nome, criação/renomeação/movimentação de pastas, importação sequencial de múltiplos PNG/JPEG, grade com miniaturas sob demanda, renomeação/movimentação e remoção lógica com confirmação e contagem de uso em templates. Pastas não vazias são preservadas e a UI explica o bloqueio de exclusão. Erros são apresentados sem desmontar a tela.
- Miniaturas chegam como bytes via `getLibraryThumbnail` e viram data URI PNG em memória. O renderer não recebe caminho absoluto. Arquivos são lidos apenas pela File API após escolha explícita; o main continua validando os bytes e persistindo no userData.
- A busca não apresenta tags ou favoritos. A seleção de um recurso mostra seus metadados; adicionar à prancheta continua reservado ao B3.
- Não foram adicionadas dependências, canais IPC, armazenamento, migrações ou alterações ao modelo/documento V3.
- O comando `npm run test:smoke:library:b2` é um cenário separado do smoke B1 `npm run test:smoke:library`; usa o perfil userData isolado comum e cobre navegação, CRUD, miniaturas, recarga e remoção lógica.

## Alternativas rejeitadas

- **SQLite agora:** rejeitado por não haver necessidade de joins/concorrência ou volume medido que supere um índice JSON validado; aumenta dependência e plano de recuperação.
- **Armazenar bytes no JSON:** rejeitado por crescimento, cópias em memória e escrita de índice desnecessariamente grande.
- **Usar nome/caminho da pasta em V3:** rejeitado porque reorganização quebraria referências e exporia paths.
- **Apagar o binário ao excluir item:** rejeitado porque índices podem não conhecer sessão/undo/backup futuro e um V3 ainda pode depender do `assetId`.
- **Regravar um asset existente durante substituição:** rejeitado pela imutabilidade e por afetar silenciosamente vários templates.
- **Tags/favoritos na primeira versão:** rejeitado para manter o modelo e a interface pequenos; podem ser adicionados depois sem mudar referências V3.
