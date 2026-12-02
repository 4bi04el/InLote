# Estado documental atual — OS-05.10

Em 2026-12-02, o titular informou homologação realizada no Linux Mint e aprovou a licença MIT, formalizada em [LICENSE](../LICENSE). InLote permanece Alpha funcional; geração em lote continua planejada. Não foram fornecidos novos logs ou contagens de testes para essa homologação e não se inferem resultados específicos de cenários.

A OS-05.10 é uma revisão documental: não executa novamente a suíte funcional, não altera código, assets ou testes. O inventário está em [git-inventory.txt](git-inventory.txt) e os resultados das verificações desta etapa em [distribution-review.txt](distribution-review.txt).

Os registros abaixo são históricos. Referências a branches, Git, AGENTS.md, perfis, backups em /tmp e pendências de homologação descrevem as etapas originais e não autorizam sua inclusão no primeiro commit. A homologação informada acima não altera retroativamente os resultados registrados.

---

## Etapa 4A.2 — Inspeção e plano pré-implementação

Inspecionados AGENTS.md, README.md, esta verificação, decisão 0009, domínio de alinhamento, CompositionCanvas, workspace-store/ui, Editor, App/navegação, Properties, estilos, testes de editor/render/persistência e smokes. Estado inicial: navegação fixa de 232 px; editor em três colunas com ferramentas/camadas/alinhamento misturados; toolbar em linhas separadas; Feed/Story em cartões com scroll e zoom independente, sem pan/câmera; camada de frente aparece primeiro, mas não possui reordenação por arraste nem controles de visibilidade/bloqueio junto à lista; inspetor mantém todos os campos sem grupos.

Invariantes: V3 e IPC não mudam; dois artboards e coordenadas independentes; array V3 ordenado de trás para frente; preview filtra visibilidade, locked permanece selecionável para inspeção mas não transformável; zoom/snap são estado de UI e exportação usa somente a camada de conteúdo; PNG permanece 1080×1440/1080×1920; histórico/dirty só mudam por ações documentais.

Git: `git status`, branch, log e `rev-parse` não funcionam porque `.git` é diretório vazio; `git ls-files` retorna 0. Não existe branch/commit de referência. Não foram feitos commits, branches ou descartes. `node_modules` (441 MiB), `dist`, `dist-electron` e `test-results` são locais; `test-results` contém evidências gráficas anteriores, preservadas. Nenhum conteúdo em `app.getPath('userData')` ou outro arquivo externo foi acessado.

Ponto de recuperação pré-implementação validado: `/tmp/inlote-4a1-recovery-20261106.tar.gz`, SHA-256 `256ee716cca5b4589cf016c6ca9aec6e20072ebb76974feef89bcf29faed4e4a`. Extraído em `/tmp/inlote-4a1-recovery-check`; `diff -qr` confirmou igualdade do workspace fora das exclusões `node_modules` e diretórios reservados vazios. Arquivo contém 1.139 entradas, incluindo builds e test-results; 11 MiB comprimido.

Plano A/B/C/D, objetivos, critérios, riscos e reversão estão em [decisão 0010](decisions/0010-reestruturacao-interface-canvas-e-camadas.md). Nenhuma funcionalidade 4A.2 foi implementada ainda neste registro.

## Etapa 4A.1 — Alinhamento e precisão

Implementação local em 2026-11-06. Ferramentas incluem Shift+clique por prancheta, alinhamentos de seis referências à prancheta ou conjunto, distribuição uniforme horizontal/vertical com ao menos três elementos, caixa visual de elementos rotacionados, guias durante arraste/redimensionamento e snap opcional baseado em 6 px de tela. Alterações geométricas em grupo entram no histórico numa única operação; seleção/guias não são persistidas. A camada exportada continua contendo só composição.

Arquivos novos: `src/domain/alignment.ts`, `tests/alignment.test.ts`, `docs/decisions/0009-alinhamento-guias-e-selecao.md`. Mudanças em `src/features/editor/workspace-store.ts`, `workspace-ui.ts`, `Editor.tsx`, `src/rendering/CompositionCanvas.tsx`, CSS, README e AGENTS.md. Nenhuma dependência ou esquema/documento V3 foi alterado.

Resultados finais: `npm run check` aprovado (TypeScript, build Vite/Electron e 146 testes em 17 arquivos). `npm audit` encontrou 0 vulnerabilidades. `node --check scripts/editor-smoke.mjs` aprovado. `npm run test:smoke` concluiu o build e as verificações de fontes, mas Playwright/Electron encerrou antes de abrir a janela com `Error: Process failed to launch!` (exit 1). Sandbox e isolamento foram preservados. Portanto, alinhamento/guias interativos, dimensões exportadas após alinhamento e screenshot ainda precisam de validação gráfica no Linux Mint.

O smoke `scripts/editor-smoke.mjs` também seleciona duas camadas com Shift, alinha centros em relação à seleção, compara suas caixas visuais no estado do inspetor e desfaz/refaz a ação. Quando executado graficamente, grava `alignment-evidence.json`. `scripts/persistence-smoke.mjs` alinha dois elementos do Feed à borda da prancheta antes de salvar e confere todas as cinco propriedades geométricas depois de abrir o V3; grava IDs/posições em `persistence-evidence.json`. Os testes unitários cobrem os seis alinhamentos em Feed/Story, seleção por prancheta, distribuição e casos insuficientes/impossíveis, snap com vários zooms, rotação, uma ação de histórico, round-trip JSON V3 e independência com conteúdo vinculado. Eles não substituem a validação visual do smoke.

Roteiro manual gráfico: execute `npm run test:smoke` no Linux Mint com sandbox normal; confira Shift+clique em dois elementos no Feed e no Story, align à prancheta e à seleção, distribuição com três elementos, snap ligado/desligado em zoom 25% e 100%, e alinhamento de elementos rotacionados. Desfaça/refaça cada comando e salve/reabra o template para conferir posições. Exporte ambos os formatos com guias visíveis e compare: PNG deve ser exatamente 1080×1440/1080×1920 e não conter linhas de guia.

# Etapa 4A — Templates e PNGs gerenciados

Data: 2026-11-06. Este é o estado mais recente. O usuário aprovou integralmente a Etapa 3.2 no Linux Mint: 98 testes, smoke gráfico, layouts independentes, conteúdos vinculados, campos dinâmicos, PNGs Feed/Story e fidelidade de pixels; audit sem vulnerabilidades. A investigação antiga de X está encerrada pela aprovação gráfica informada pelo usuário e permanece abaixo somente como histórico.

## Arquitetura implementada
- TemplateStorage no processo main usa exclusivamente app.getPath('userData')/inlote-data. templates/<id>/document.json mantém o JSON V3 integral, e previous.json guarda uma versão anterior válida. assets/<assetId>/original.png + metadata.json (schemaVersion 1) guardam binários separados, dimensões/tamanho e SHA-256.
- Não há SQLite, índice persistente ou biblioteca. A lista de templates deriva dos registros e mostra nome, datas e estado válido/recuperável/indisponível.
- PNG selecionado é copiado pelo main e passa por validação de assinatura/limites/decoder nativo. IDs não podem ser reassociados a bytes diferentes. Campos de imagem sem instância também entram na verificação de dependências. O recurso de demonstração é materializado a partir do arquivo empacotado.
- Documento, pranchetas, IDs de instâncias, conteúdos/fieldIds, recortes, fontes/estilos e assetIds permanecem V3. Nenhuma mudança de esquema de documento foi necessária.
- Fila de operações e lock de instância única por userData. Token expectedVersion verifica a versão aberta e é rechecado antes da publicação. Mudança externa exige reabrir ou salvar cópia.
- Escrita usa temporário exclusivo no mesmo diretório, fsync, rename e sincronização do diretório. Novos diretórios também sincronizam seu pai. Backup só recebe documento validado com recursos íntegros. Salvar sem alteração não substitui um backup anterior útil.
- Leitura limitada e O_NOFOLLOW; IDs restritos e rejeição de symlinks/diretórios inseguros. JSON acima do limite não é lido integralmente e pode ser recuperado pelo backup. Nenhum temporário interrompido é considerado publicado.
- Recuperação e conversões V1/V2→V3 são explícitas em memória, sinalizadas como pendentes até save. Nenhum arquivo de documento antigo é convertido automaticamente ao listar/abrir.

## Interface e proteção da sessão
Nome do template, Salvar template, Salvar como cópia, Novo template e Meus templates. A cópia tem outro ID de template/nome/datas iniciais, preservando instâncias/conteúdos/campos e recursos, e fica aberta limpa. Salvar normal mantém histórico; reabrir/novo resetam histórico, seleção e zoom de sessão.

Dirty compara documento com o snapshot efetivamente salvo. Resposta assíncrona não marca edições posteriores como salvas; erro preserva a sessão. Abrir só substitui documento depois que todos os recursos forem validados/carregados. Troca/novo com dirty exige confirmação de descarte; cancelar permite salvar primeiro. Fechamento usa diálogo nativo continuar/descartar, cancelar como padrão; operação em curso bloqueia fechar. A proteção acompanha o documento ao navegar para outras telas.

Exportar PNG não salva o template. A interface informa essa distinção. Recursos não são apagados após remover elementos, desfazer ou trocar de documento. Falhas/importações canceladas podem deixar recursos sem uso e temporários preservados no disco. A biblioteca/limpeza/exclusão pertencem à decisão futura da 4B.

## Contratos e segurança
Novos métodos explícitos: listTemplates, openTemplate, saveTemplate, putAsset, getAsset, setEditorState. getAppInfo/savePng mantidos. Preload congelado, entradas/saídas Zod, remetente/frame principal/URL exatos e aridade restrita. Nenhum método aceita caminho do renderer; leitura de recurso retorna apenas PNG por ID. Erros inesperados do disco são sanitizados.

Sandbox, contextIsolation, nodeIntegration=false, CSP, bloqueio de rede e exportação com diálogo nativo/wx preservados. Nenhuma dependência instalada ou atualizada; não há serviço externo. Não foi implementada Etapa 4B, CSV, produção em lote ou gerenciamento de marcas. Nenhum commit/push.

## Arquivos criados
- src/domain/resources.ts: dependências de recurso do V3.
- electron/ipc/storage-contracts.ts: contratos específicos e validados.
- electron/main/template-storage.ts: armazenamento, validação, publicação e recuperação.
- src/features/templates/session.ts e Templates.tsx: sessão, baseline/versionamento, lista e abertura.
- tests/template-storage.test.ts, template-session.test.ts e storage-contracts.test.ts.
- scripts/persistence-smoke.mjs.
- docs/decisions/0008-persistencia-gerenciada.md.

## Arquivos modificados
- electron/main/index.ts: serviço/fila, handlers, instância única, decoder e proteção de fechamento.
- electron/ipc/contracts.ts e electron/preload/index.ts: API permitida com seis operações adicionais.
- scripts/build-electron.mjs: empacota recurso PNG de demonstração em dist-electron/resources.
- src/features/editor/workspace-store.ts: nome, load e baseline salvo.
- src/features/editor/workspace-ui.ts: reset/descarga de bitmaps da sessão anterior.
- src/features/editor/Editor.tsx: importação durável, nome/salvamento/cópia/navegação e estados.
- src/app/App.tsx, navigation.ts e styles.css; src/features/home/Home.tsx.
- tests/main.test.ts e preload.test.ts: testes de segurança preservados/ampliados para contratos novos e fechamento.
- scripts/smoke.mjs: perfil isolado, lista exata da API e cenário de persistência.
- scripts/editor-smoke.mjs e linked-content-smoke.mjs: mensagem da exportação atualizada, mantendo verificações anteriores.
- README.md, AGENTS.md e este registro. Artefatos gerados em dist/dist-electron; package.json e package-lock.json não modificados nesta etapa.

## Resultados reais
- npm run check: aprovado, 137/137 testes em 16 arquivos, TypeScript e build Vite/main/preload. Preserva os 98 testes anteriores; 39 casos novos cobrem armazenamento/sessão/IPC/fechamento. Nenhum teste removido.
- npm audit: 0 vulnerabilidades reportadas nesta execução.
- node --check nos scripts de smoke/persistência/editor/conteúdos/build: aprovado.
- Build incorpora seis famílias Fontsource Variable 5.3.0, 56 WOFF2 e licenças OFL-1.1, além do PNG de demonstração necessário ao main.
- npm run test:smoke: build aprovado, mas Electron falhou ao iniciar no host isolado: Error: Process failed to launch! (código 1). Nenhuma evidência gráfica de 4A ou PNG após reabertura foi validada aqui. Nenhuma proteção foi desabilitada.

Testes exercitam round-trip integral das duas pranchetas/conteúdos/campos/estilos; PNG independente de origem movida/apagada; cópias e reutilização de IDs de recurso; interrupção antes do rename; backup/recuperação de JSON corrompido, ausente e excessivo; conflito externo anterior/durante save; rejeição de traversal/symlinks/PNG inválido/metadados/hash alterados; recursos ausentes e imagem padrão de campo sem instância; não exclusão de recursos; V1/V2 convertidos sem gravação implícita; reparo de importação interrompida com bytes iguais; baseline/undo/redo/snapshot concorrente; cancelamento/troca/fechamento; IPC restrito e erros sem caminhos locais.

Esses testes de disco usam exclusivamente diretórios temporários próprios. Remoção de arquivo original ou corrupção é aplicada somente a fixtures criadas por cada teste. Não houve acesso ou alteração a acervos reais fora do projeto.

## Roteiro no terminal gráfico Linux Mint

```bash
cd ${PROJECT_ROOT}
npm run check
npm audit
npm run test:smoke
npm start
```

O smoke define XDG_CONFIG_HOME e --user-data-dir sob o perfil test-results/inlote-smoke-*, verifica app.getPath('userData') isolado e nunca usa o acervo real. Mantém todos os cenários anteriores; adiciona importação de PNG temporário próprio, nome/salvamento, lista/datas, cópia, cancelamento de troca, sessão nova, remoção do original temporário e reabertura. Compara documentos completos e PNGs antes/depois, em Feed 1080×1440 e Story 1080×1920.

Se aprovado, evidências novas no perfil: persistence-evidence.json, persisted-editor.png, persisted-before-feed.png/story.png e persisted-reopened-feed.png/story.png. Igualdade de bytes PNG antes/depois confirma fidelidade no mesmo ambiente/encoder. Os cenários antigos continuam comprovando RGBA, zoom, fontes e ausência de controles na imagem. Esses artefatos não foram produzidos pela execução isolada bloqueada.

Validação manual:
1. Criar template, nomear e adicionar texto/imagem vinculados. Diferenciar posição/fonte/recorte entre pranchetas; configurar campos compartilhados/exclusivos.
2. Salvar e conferir indicador limpo, nome/datas na lista. Fechar normalmente, reabrir aplicativo e abrir pela lista; conferir layouts, vínculos e campos.
3. Usar um PNG de teste, salvar, mover/apagar só o original fora do acervo gerenciado, abrir outra sessão e reabrir: imagem deve permanecer e PNGs exportados devem manter dimensões exatas.
4. Salvar como cópia: deve aparecer outro registro sem alterar a origem, com IDs internos/recursos preservados.
5. Editar sem salvar e testar Novo/Abrir: cancelar deve conservar estado. Ao fechar, Continuar editando preserva sessão; salvar pelo editor e fechar deve dispensar aviso. Descartar e fechar exige escolha explícita.
6. Testar recuperação/corrupção/falta de recurso somente em perfil de teste isolado e com backup. O atual inválido deve recuperar previous íntegro com aviso e dirty; Salvar confirma. Sem candidato válido, abrir deve falhar preservando sessão. Nunca apagar recursos reais para essa verificação.

## Limites e pendências
A 4A está implementada e aprovada nos testes locais/build; falta validação gráfica integral no Linux Mint para declarar aceite final. Histórico de sessão/seleção/zoom não são persistidos. Há um previous por template; não há salvamento automático, exclusão, empacotamento portátil, backup guiado ou importação JSON externa. Ao fechar com dirty, a opção de salvar é continuar editando e usar Salvar; não há save automático no diálogo.

Limites: JSON 10 MiB, PNG 20 MiB/8192 por lado, até 128 MiB decodificados e 256 recursos por documento; lista até 1000 entradas. Listagem verifica recursos sem índice e pode ficar custosa com acervos grandes. Recursos órfãos/temporários são conservados, podendo acumular. Recuperação depende de backup e dos recursos ainda íntegros. Fsync/rename não substituem backup completo nem simulam corte físico de energia; arquivos devem permanecer em armazenamento local privado.

Etapa 4B permanece apenas planejada: biblioteca, pastas, favoritos, miniaturas, pesquisa e avaliação de SQLite. Não implementada.

---

# Etapa 3.2 — Investigação da coordenada X no smoke

Data: 2026-11-06. Registro mais recente. **A causa específica da falha gráfica relatada ainda não foi comprovada; não declarar o incidente resolvido com base nestes testes.**

## Evidência recebida e sequência investigada
O usuário executou em sessão gráfica: Electron abriu, build/fontes e smoke de renderização básica passaram (Feed 1080×1440, Story 1080×1920, zoom 25%/100%, igualdade de pixels). O smoke de editor recebeu X=0 ao esperar X=100 após redimensionar o primeiro retângulo.

Sequência original preservada: selecionar Feed, zoom 30%, adicionar Retângulo 1 em (80,80), desmarcar pelo canvas, arrastar 30 px CSS em cada eixo (resultado esperado aproximadamente 180,180), mover a alça inferior direita 36×24 px CSS, editar X=100, Y=150 e depois restaurar largura/altura/rotação. O erro precede qualquer criação de Story ou conteúdo vinculado nesse smoke: compartilhamento de conteúdos não participa diretamente dessa ação inicial.

A validação antiga aceitava qualquer largura>320/altura>220 e reutilizava o boundingBox capturado antes do arraste para localizar a alça. Isso não demonstrava a geometria efetiva antes de pedir X=100. A expectativa de X depende da caixa e rotação, pois constrainGeometry mantém o elemento dentro do canvas.

## O que foi comprovado localmente
- Com caixa 440×300, posição 180,180 e rotação zero (geometria esperada para o gesto), patch Feed/X=100 produz X=100 no documento V3 e em boardTemplate. A subscrição Zustand recebe as três alterações na ordem esperada, com o mesmo ID e seleção Feed.
- Com largura de 1080, pedir X=100 produz corretamente X=0, pelo limite do canvas. Isso reproduz uma condição que explica o sintoma, **não comprova que essa largura ocorreu no computador do usuário**.
- Texto com conteúdo compartilhado: mover/redimensionar Feed preserva integralmente a instância Story e o contentId; editar o texto depois sincroniza ambas sem alterar suas geometrias. Os demais 95 testes da Etapa 3.2 permanecem preservados.
- O stack trace recebido não inclui largura/altura/rotação ou documento canônico. Portanto não distingue, sozinho, caixa limitada, gesto em posição incorreta, atualização de seleção ou divergência do rascunho do painel. Não foi feita alteração especulativa no resolvedor, no store ou no componente Field.

## Alterações realizadas
- src/features/editor/Editor.tsx: atributos DOM locais de diagnóstico no inspetor com prancheta ativa, revisão e geometria/IDs da instância canônica selecionada. Não incluem texto/imagem, não expõem store/Node/filesystem e não acrescentam IPC.
- scripts/editor-smoke.mjs: boundingBox renovado imediatamente antes da alça; conferência de zoom; verificações mais fortes de identidade/prancheta e tamanho esperado 440×300 (tolerância de 2 px lógicos), preservando também os checks anteriores de crescimento. O gesto deve manter o canto superior esquerdo. A expectativa X=100 e a ordem original das edições permanecem.
- O helper verifica valor do input e geometria canônica, com polling por estado em vez de sleeps. Registra documento, revisão, seleção esperada, rascunho do painel e frame antes do preenchimento, antes do blur e depois. Isso permite distinguir falha de propagação de estado de falha do painel.
- tests/editor-smoke-geometry.test.ts: três regressões: sequência completa do store/subscrição/seleção; comportamento limitado de caixa com largura total e restauração de posição após tamanho válido; independência geométrica e sincronização do conteúdo vinculado.
- Este documento atualizado. Sem mudanças de dependências, IPC, sandbox, documentos V3 ou funcionalidades 4A/4B.

## Resultados desta execução
- npm run check: aprovado, 98/98 testes em 13 arquivos, TypeScript e build renderer/main/preload; seis famílias e 56 WOFF2 auditados.
- node --check scripts/editor-smoke.mjs: aprovado.
- npm audit: **não concluído**, código 1, ENOTFOUND registry.npmjs.org no endpoint de advisories. O zero informado pelo usuário refere-se à execução dele; não apresentar esta tentativa como auditoria aprovada.
- npm run test:smoke: build aprovado, mas Electron não iniciou neste host isolado: Error: Process failed to launch! (código 1). Nenhuma das novas evidências gráficas foi gerada aqui. Sandbox integralmente preservado.

## Próximo diagnóstico no Linux Mint

```bash
cd ${PROJECT_ROOT}
npm run check
npm audit
npm run test:smoke
```

O perfil único test-results/inlote-smoke-* deverá guardar:
- editor-resize-evidence.json e editor-resize.png: documento/painel/frame antes e depois do gesto, parâmetros do mouse, zoom e tamanho esperado. São gravados antes das novas asserções de tamanho, portanto mostram se o redimensionamento já divergiu.
- editor-coordinate-failure.json e editor-coordinate-failure.png: se uma edição de propriedade falhar, histórico do painel e estado canônico com IDs/prancheta/revisão.
- Se o editor passar, todas as evidências anteriores e as de linked-content-smoke continuam obrigatórias, incluindo PNGs sincronizados Feed/Story e igualdade RGBA.

Se o redimensionamento falhar primeiro, examinar geometria, origem do frame e captura da alça. Se X falhar com caixa válida, comparar rascunho antes do blur, revisão e X canônico: documento correto/painel errado aponta para o ciclo do campo; documento também errado exige rastrear a ação aplicada. IDs/prancheta divergentes identificam seleção incorreta. Esses cenários ainda não foram observados aqui e não são causas afirmadas.

**Pendência:** repetir o smoke gráfico e usar suas evidências para confirmar a causa específica e a necessidade de correção funcional. Os testes locais afastam uma falha determinística na operação geométrica isolada do store, mas não substituem o fluxo real React/Konva. Etapa 3.2 continua sem aprovação gráfica integral. Nenhuma etapa de persistência/biblioteca foi iniciada; nenhum commit/push feito.

---

# Etapa 3.2 — Conteúdos vinculados entre pranchetas

Data: 2026-11-06. Estado mais recente; registros anteriores preservados abaixo como histórico.

## Implementação entregue
Documento canônico Workspace V3: contents separa dados das instâncias em artboards.feed/story. Cada texto/imagem tem ID próprio, boardId e contentId; não contém valor/binding redundantes. Conteúdo tem ID estável, nome amigável, tipo text/image e source fixed(value) OU field(fieldId), estritamente exclusivos. Recurso de imagem é um identificador local; logos reutilizam o tipo imagem. Geometria, recorte, fonte, cores, bloqueio/visibilidade e ordem das camadas pertencem à instância.

Editar texto ou substituir imagem por qualquer instância modifica somente a fonte de dados, atualizando todos os usos. Campo dinâmico vinculado continua sendo a única fonte do valor. IDs dos campos não mudam; regras de tipo/escopo/obrigatoriedade/maxLength permanecem. Um campo em uso possui um conteúdo canônico; vincular ao mesmo campo reúne as referências em vez de criar valores concorrentes.

Fluxos: adicionar somente à ativa; texto/imagem vinculados nas duas; criar versão vinculada na outra; adotar conteúdo de um elemento compatível existente; desvincular só esta instância preservando o valor; renomear conteúdo; substituir PNG; localizar usos por botões no painel. A lista de camadas indica vínculo. Duplicar comum cria cópia independente com valor atual. Formas admitem cópia explícita independente, sem compartilhamento de estilos.

Excluir só remove a instância; conteúdos ainda usados são preservados e apenas os sem uso são recolhidos. Campos/recursos são mantidos. Histórico global atômico conserva até 100 ações e restaura IDs/referências/valores; seleção e zoom continuam separados. Instância bloqueada recebe conteúdo compartilhado sem perder bloqueio/aparência, mas não permite edição local.

## Conversão explícita
- workspace-v2.ts congela o contrato anterior. migrateWorkspaceV2 valida entrada e produz V3 determinístico, preservando metadados, IDs de elementos/campos, recursos, estilos e composição efetiva. Conteúdos fixos permanecem independentes; vínculos pré-existentes ao mesmo campo compartilham conteúdo.
- migrateTemplateV1 converte V1→V2→V3; a outra prancheta continua vazia, sem duplicações automáticas.
- parseWorkspace/parseWorkspaceJson despacham a conversão por schemaVersion e rejeitam versões desconhecidas. serializeDocument mantém suporte a V1/V2/V3 sem alterar a versão do argumento.
- O valor local redundante de um elemento V2 vinculado não era a fonte ativa: a migração preserva o defaultValue efetivo do campo. Teste compara ambas as projeções completas antes/depois. Nenhum documento do usuário foi convertido ou salvo em disco.

## Arquivos desta etapa
Criados:
- src/domain/workspace-v2.ts: contrato anterior congelado, validador/conversor legado e referência para equivalência de migração.
- src/features/editor/ContentLinks.tsx: ações explícitas, informação de conteúdo e navegação entre usos.
- tests/linked-content.test.ts: 21 casos novos de domínio/store/migração.
- scripts/linked-content-smoke.mjs: cenários gráficos adicionais preservando o smoke anterior.
- docs/decisions/0007-conteudos-vinculados.md: contrato, decisões, semântica de operações e limites.

Modificados:
- src/domain/workspace.ts: schemas Zod V3, resolvedor único, migração e projeções.
- src/features/editor/workspace-store.ts: conteúdo/instâncias, ações compartilhadas e histórico atômico.
- src/features/editor/Editor.tsx: criação nas duas, indicação de vínculos e substituição PNG local.
- src/features/editor/DynamicFields.tsx: explicação do alcance da fonte compartilhada.
- src/app/styles.css: apresentação do painel de conteúdos.
- src/infrastructure/json-document.ts: codec compatível V2/V3, sem persistência.
- tests/workspace.test.ts: expectativas atualizadas para schemaVersion 3 e valores/vínculos na projeção em vez de valores redundantes; todos os cenários anteriores mantidos.
- scripts/smoke.mjs: executa os novos cenários depois dos anteriores.
- AGENTS.md, README.md e este documento: regras/instruções/resultados atuais.

Builds gerados em dist e dist-electron; nenhuma dependência, IPC, configuração Electron, dimensão ou regra de fonte foi alterada nesta etapa.

## Verificações reais
- npm run check: aprovado, TypeScript, 95/95 testes em 12 arquivos e build renderer/main/preload. Inclui os 74 testes anteriores e 21 novos; nenhum teste removido.
- npm audit: 0 vulnerabilidades reportadas.
- Build mantém as seis famílias Fontsource Variable 5.3.0, 56 WOFF2 e LICENSE OFL-1.1 auditados, incluindo Manrope Cyrillic Extended.
- node --check scripts/smoke.mjs e scripts/linked-content-smoke.mjs: aprovados.
- npm run test:smoke: build/fontes aprovados, mas Electron falhou antes da janela: Error: Process failed to launch! (código 1). Não houve nova captura ou exportação validada nesta execução isolada. Sandbox, contextIsolation, bloqueio de rede e IPC permanecem intactos; nenhuma flag de bypass foi usada.

Testes novos cobrem criação vinculada atômica; edição Feed→Story e Story→Feed; independência visual/camadas; imagem/logo/recorte; ligação de existentes; cópia comum independente; desvínculo de instância com campo; exclusão/limpeza; undo/redo; campo como fonte única; referências órfãs/tipos/IDs inválidos; bloqueio; migração V2 determinística e V1 com logo; preservação de outros usos ao revincular; cópia de formas; escopo exclusivo; união via campo; imagem sem recurso sem perder intenção de visibilidade; codec V2/V3.

## Validar no terminal gráfico Linux Mint

```bash
cd ${PROJECT_ROOT}
npm run check
npm audit
npm run test:smoke
npm start
```

Sem instalar dependências. O smoke conserva todos os testes anteriores e adiciona texto sincronizado bidirecional, tipografia independente, campo dinâmico único, desvínculo/revínculo, undo/redo, substituição por PNG azul local, exclusão sem apagar o outro uso, PNGs nas dimensões Feed 1080×1440 e Story 1080×1920, pixel azul esperado e igualdade RGBA prévia/exportação. A exportação continua lendo boardTemplate, a mesma projeção da prévia.

Se aprovado, o perfil novo test-results/inlote-smoke-* conterá, além das evidências anteriores, linked-contents.png, linked-content-evidence.json, linked-feed.png e linked-story.png. Esses arquivos ainda não foram validados aqui. Manter sandbox habilitado.

No editor, criar texto vinculado nas duas; alterar texto em uma e aparência na outra; testar criar versão vinculada e vincular elementos existentes; verificar lista de usos, desvínculo, exclusão e histórico. Em imagem vinculada, substituir PNG e conferir ambas, com tamanhos/recortes diferentes. Campo exclusivo deve recusar compartilhamento até escopo ser ampliado explicitamente.

## Limitações e pendências
Etapa 3.2 implementada e validada em testes de domínio/build; aprovação gráfica e dimensões/fidelidade dos novos PNGs permanecem pendentes no Linux Mint. Não declarar validação gráfica concluída pelo resultado unitário. Imagens suportadas continuam PNG locais; recursos e documentos são somente em memória. Histórico tem 100 ações e recursos preservados para undo contam no limite de 128 MiB. Não há persistência completa, CSV, produção em lote ou novas funções da Etapa 4. Nenhum commit/push realizado.

---

# Etapa 3.1 — Correção da validação de WOFF2

Data: 2026-11-06. Registro mais recente; substitui os estados anteriores de fontes pendentes preservados abaixo como histórico.

## Causa raiz e investigação
As seis famílias @fontsource-variable 5.3.0 estão instaladas. Os CSS locais importados por src/fonts/load.ts referenciam 56 WOFF2. O catálogo corresponde aos metadados reais de famílias/pesos/estilos. Manrope Cyrillic Extended normal possui 2.552 bytes, abaixo do limite padrão de inlining de 4 KiB do Vite. Seu conteúdo estava íntegro, embutido como data URI no CSS (hash comparado ao original), mas scripts/font-licenses.mjs indexava apenas arquivos físicos em dist/assets. Nenhum dos outros 55 arquivos apresentou essa divergência. Não havia fonte corrompida nem necessidade de remover subconjuntos do CSS.

## Correção e arquivos
- vite.config.ts: assetsInlineLimit:0 exige arquivos separados para todos os recursos, inclusive fontes pequenas. Mantém a estratégia de auditoria física e serviço local; não amplia CSP ou IPC.
- tests/font-build.test.ts: novo teste de integração realiza build real pela API do Vite em diretório temporário novo (sem depender de dist anterior), percorre os CSS normal/italic das seis famílias e compara os 56 WOFF2 emitidos por SHA-256, verificando referência no CSS emitido. Exige explicitamente o subconjunto Manrope Cyrillic Extended e cabeçalho WOFF2. Nenhum teste anterior removido.
- docs/font-licenses.md e este documento atualizados.
- scripts/font-licenses.mjs, catálogo, carregador, contratos, dependências e proteções Electron não foram alterados. As validações existentes de licença OFL-1.1, versão, cabeçalho, comprimento e hash continuam obrigatórias.

## Resultados reais
- npm run check: aprovado; TypeScript, 74/74 testes em 11 arquivos e build Vite/Electron concluídos. Os 73 testes anteriores preservados.
- npm audit: 0 vulnerabilidades reportadas.
- Manifesto dist/licenses/fonts/manifest.json: seis entradas incorporated:true e 56 assets íntegros (Inter 14, Manrope 6, DM Sans 4, Playfair Display 8, Cormorant Garamond 10, Lora 14); seis LICENSE originais copiados.
- Arquivo agora emitido: dist/assets/manrope-cyrillic-ext-wght-normal-C8S-KRRz.woff2, 2.552 bytes.
- npm run test:smoke: build e auditoria de fontes aprovados; Electron não abriu neste ambiente isolado: Error: Process failed to launch!, código 1, antes dos cenários gráficos. Sandbox permaneceu habilitado. Não foram produzidas novas evidências gráficas/PNGs desta execução.
- Durante a criação do teste, a tentativa inicial de executar Vite em subprocesso encontrou EPERM neste host. O teste final usa a API oficial do Vite no próprio processo e passou sem relaxar proteções.

## Carregamento e pendência gráfica
O fluxo existente awaitFonts aguarda requireFont para os textos e document.fonts.ready; requireFont valida família, peso, estilo e estado carregado, recusando substituição silenciosa. Prévia/exportação continuam compartilhando a composição e os arquivos locais. Os seis pacotes reais suportam 400/500/600/700; itálico disponível em todos exceto Manrope. O teste de build comprova incorporação offline/integridade, mas não comprova rasterização final no Electron.

No terminal gráfico Linux Mint, executar novamente:

```bash
cd ${PROJECT_ROOT}
npm run test:smoke
```

O smoke existente testa 44 variantes, ambas as pranchetas, campos compartilhados/exclusivos, exportação Feed 1080×1440/Story 1080×1920, zoom e igualdade RGBA prévia/PNG. Aguardar sua aprovação gráfica para encerrar a Etapa 3.1. Não reinstalar dependências nem desabilitar sandbox. Nenhuma Etapa 4, nova funcionalidade, commit ou push realizado.

---

# Etapa 3.1 — Incorporação de fontes: resultado atual

Data: 2026-11-06. Este registro substitui o estado anterior de autorização pendente, preservado abaixo como histórico. A instalação dos seis pacotes 5.3.0 foi explicitamente autorizada.

## Resultado real
- Instalação conjunta tentou somente os seis pacotes autorizados e falhou: ENOTFOUND registry.npmjs.org. getent hosts registry.npmjs.org também terminou sem resolução (código 2).
- Somente DM Sans estava disponível no cache npm. Suas duas entradas públicas de cache (metadados/tarball) foram copiadas para cache de trabalho em /tmp e instaladas com npm --offline. Não foram feitas instalações globais.
- Instalado @fontsource-variable/dm-sans@5.3.0; comparação do lock antes/depois confirmou apenas esse pacote novo, sem mudança de versões anteriores. Outros cinco pacotes permanecem ausentes.
- DM Sans: 400 Regular, 500 Medium, 600 Semibold, 700 Bold em normal e italic; catálogo permite 100–900. Quatro WOFF2 latin/latin-ext entram no build e seus hashes SHA-256, tamanhos e cabeçalhos foram conferidos contra os arquivos originais. LICENSE OFL-1.1 original incorporado.
- Manifesto real: dist/licenses/fonts/manifest.json. Apenas dm-sans possui incorporated:true; demais incorporated:false. Ver docs/font-licenses.md.

## Alterações desta execução
- package.json/package-lock.json: DM Sans exata 5.3.0.
- src/features/editor/Properties.tsx e src/app/styles.css: galeria com amostra própria por família quando carregada; ausência explícita e botão indisponível quando faltar a fonte; nomes dos quatro pesos solicitados.
- src/fonts/catalog.ts: recusa também intervalos de peso inválidos antes de aceitar FontFace. requireFont já aguarda família/peso/estilo antes da composição/exportação; sem fallback silencioso. src/fonts/load.ts mantém somente imports locais autorizados.
- scripts/font-licenses.mjs: confere metadados reais, variantes obrigatórias, licença, WOFF2 e igualdade dos binários emitidos no build; produz manifesto com evidências.
- tests/fonts.test.ts: dois testes adicionais de intervalos inválidos; nenhum teste removido.
- scripts/editor-smoke.mjs: 44 variantes (quatro pesos × normal em seis famílias e italic em cinco), conferência de FontFaces e preservação da escolha ao trocar seleção/prancheta. Mantém testes de simultaneidade, independência, campos compartilhados/exclusivos, PNG Feed/Story, zoom 25%/100% e comparação RGBA. Sintaxe verificada com node --check.
- README.md, AGENTS.md e docs/font-licenses.md atualizados. Sem mudança IPC, contratos de documento ou configurações de segurança.

## Verificações executadas
- npm run check: aprovado, TypeScript, 73/73 testes em 10 arquivos e build renderer/main/preload.
- npm audit: 0 vulnerabilidades reportadas.
- npm run test:smoke: build aprovado; execução gráfica bloqueada ao abrir Electron: Error: Process failed to launch! (código 1). Nenhuma janela, captura ou nova exportação desta execução foi validada. Não se atribui uma causa mais específica ao erro genérico desta tentativa; o host já bloqueou sandbox em execuções anteriores.
- Sandbox, contextIsolation, IPC e bloqueio de rede preservados. Nenhuma flag de desativação de proteção utilizada.

## Validação no terminal gráfico Linux Mint
A autorização já permite executar o comando abaixo; requer DNS/acesso ao registro npm. Ele conclui as cinco famílias ausentes e mantém DM Sans na mesma versão:

```bash
cd ${PROJECT_ROOT}
npm install --save-exact @fontsource-variable/inter@5.3.0 @fontsource-variable/manrope@5.3.0 @fontsource-variable/dm-sans@5.3.0 @fontsource-variable/playfair-display@5.3.0 @fontsource-variable/cormorant-garamond@5.3.0 @fontsource-variable/lora@5.3.0
npm run check
npm audit
npm run test:smoke
npm start
```

Conferir seis entradas incorporated:true no manifesto e licenças copiadas; o smoke deve gerar font-evidence.json com 44 variantes e capturas editor-interface.png/editor-artboards.png no perfil único test-results/inlote-smoke-*. Conferir PNGs Feed 1080×1440 e Story 1080×1920, igualdade RGBA prévia/exportação e zooms. Na UI, abrir Editor, adicionar texto, abrir “Ver as seis famílias”, selecionar família/peso/estilo e alternar elementos/pranchetas. Repetir exportação offline após instalar/buildar: não deve haver dependência de rede.

**Etapa 3.1 não concluída:** faltam cinco fontes efetivamente instaladas e validação gráfica completa, incluindo capturas e PNGs com tipografia real. Nenhuma função da Etapa 4, CSV ou produção em lote foi iniciada; nenhum commit/push realizado.

---

# Etapa 3.1 — Pranchetas independentes, tipografia e campos

Data: 2026-11-06. Estado atual; históricos anteriores preservados abaixo. O usuário confirmou a validação funcional manual da Etapa 3 no Linux Mint.

## Resultado e limites
**Pranchetas/modelo V2, configuração de campos e infraestrutura de fontes implementados. Check aprovado com 71 testes. A Etapa 3.1 ainda não está concluída.**

Duas pendências distintas:
1. Foi solicitada autorização para instalar @fontsource-variable/inter, manrope, dm-sans, playfair-display, cormorant-garamond e lora, versão 5.3.0 conforme repositório oficial. A autorização ainda não foi recebida nesta execução. **Nenhum pacote ou binário de fonte foi instalado/baixado.**
2. O smoke foi executado, mas o host isolado bloqueou o Electron antes da janela: sandbox_host_linux.cc:41 / shutdown: Operation not permitted (1). Não desabilitar sandbox para prosseguir.

O build informa explicitamente que as seis fontes estão ausentes. dist/licenses/fonts/manifest.json contém incorporated:false nas seis entradas. Isso não comprova biblioteca de fontes incorporada. Textos novos usam Inter; enquanto a fonte não estiver disponível, prévia/exportação desse texto são bloqueadas com mensagem, sem troca silenciosa por fonte do sistema. As composições legadas com genéricos explícitos continuam suportadas.

## Alterações no modelo
- Novo Workspace schemaVersion=2 com metadados/revisão do template, artboards.feed/story e dynamicFields globais.
- Cada artboard guarda canvas e elementos próprios. Feed 1080 × 1440 e Story 1080 × 1920 são invariantes.
- IDs de elementos são únicos no documento e estáveis ao editar/desfazer. Seleção e zoom ficam em mapas por prancheta, fora do documento.
- Histórico global cronológico (100 snapshots), para coerência em ações sobre campos compartilhados; uma ação visual só altera a prancheta indicada.
- Texto aceita pesos numéricos 100–900 e estilo normal/italic, preservando normal/bold para compatibilidade. Escolhas são serializáveis no documento V2.
- Campo separado da representação: id imutável, key, nome, text/image, padrão, required, scope shared/feed/story, maxLength opcional para texto.
- Limites contam pontos de código Unicode. Padrões que ultrapassam o limite são rejeitados atomicamente, sem truncar.
- Vínculos usam fieldId; tipo e escopo são validados. Campo compartilhado fornece conteúdo igual e preserva geometria/estilos locais. Campo exclusivo não pode ser vinculado na outra prancheta.

## Migração explícita
migrateTemplateV1 valida V1 e cria V2. Preserva ID/metadados, IDs de elementos/campos, layout e família de fonte. A composição antiga vai somente para o formato original; a outra prancheta nasce vazia. Campos antigos recebem escopo exclusivo da prancheta original. normal/bold tornam-se 400/700 e estilo ausente vira normal.

parseWorkspace/parseWorkspaceJson expõem essa conversão e rejeitam versões desconhecidas. O codec JSON suporta round-trip de V2. Nenhum arquivo do usuário foi convertido, sobrescrito ou salvo; persistência completa não foi iniciada. Template V1 permanece como contrato de composição legado/diagnóstico. boardTemplate é somente adaptador transitório de renderização, não formato canônico novo para salvar.

## Funcionalidades de interface
- Feed e Story montados simultaneamente, lado a lado, com rolagem horizontal/vertical.
- Ativação direta pelo canvas/header; ferramentas e inspetor mostram a prancheta ativa, sem alternância de formatos.
- Seleções independentes e zooms por prancheta. ResizeObserver enquadra visualizações automáticas sem sobrescrever zoom manual. Enquadrar ambas restaura o modo automático.
- Arraste, resize, rotação, propriedades, camadas, bloqueio, duplicação, exclusão e histórico da etapa anterior preservados.
- Seção Fixo/Dinâmico no inspetor de texto/imagem: criar/vincular campo, editar definição, escolher escopo e validar padrão obrigatório.
- Formas ficam fixas porque os tipos de conteúdo são texto/imagem. Não foi inventado vínculo de texto/imagem para geometria de forma.
- Ao desvincular, o valor atual vira conteúdo fixo; a definição permanece para reutilizar. Editar o conteúdo de texto vinculado altera o padrão compartilhado, não sua geometria.
- Entrada principal Criar ou editar template; salvar/lote aparecem como indisponíveis, sem botões falsos.
- A demonstração foi removida da navegação principal. Seu componente e todos os cenários de diagnóstico continuam acessíveis ao smoke pelo evento interno inlote:diagnostic-render, sem alterar a URL exata usada no IPC.

## Fontes revisadas, ainda não incorporadas
| Família | Pacote @fontsource-variable/ | Versão proposta no repositório | Licença declarada | Estado |
| --- | --- | --- | --- | --- |
| Inter | inter | 5.3.0 | OFL-1.1 | Aguarda autorização/download |
| Manrope | manrope | 5.3.0 | OFL-1.1 | Aguarda autorização/download |
| DM Sans | dm-sans | 5.3.0 | OFL-1.1 | Aguarda autorização/download |
| Playfair Display | playfair-display | 5.3.0 | OFL-1.1 | Aguarda autorização/download |
| Cormorant Garamond | cormorant-garamond | 5.3.0 | OFL-1.1 | Aguarda autorização/download |
| Lora | lora | 5.3.0 | OFL-1.1 | Aguarda autorização/download |

Versões/licenças verificadas no repositório oficial Fontsource; consulta npm view falhou por ENOTFOUND. Não foi confirmado o pacote resolvido no registro npm e nenhum lockfile foi inventado. A tabela indica versão de pacote, não revisão interna do desenho da fonte. Fontsource 5.3.0 usa aliases CSS como Inter Variable; o documento guarda a família amigável Inter e o adaptador resolve explicitamente esse alias.

Catálogo/controles e loader estão preparados para pesos e faces itálicas reais. Manrope não oferece itálico. requireFont valida família, status, intervalo de peso e estilo de FontFaceSet; rejeita fonte/face ausente e itálico sintético. A prévia do inspetor também aguarda essa validação, sem mostrar fallback como se fosse a família escolhida.

O build carrega somente CSS/WOFF2 local dos seis pacotes, quando presentes, e scripts/font-licenses.mjs copia os LICENSE originais dos pacotes revisados para dist/licenses/fonts, com manifesto de versão/licença. Nesta execução, somente o manifesto de ausência foi gerado. Para fontes, tipos e referências de licença, consultar docs/font-licenses.md.

## Segurança
Sandbox, contextIsolation, webSecurity, nodeIntegration e contratos IPC preservados. O protocolo local ganhou apenas MIME font/woff2 para arquivos no mesmo diretório dist; a validação de caminho/host e a CSP permanecem iguais. A asserção do protocolo foi ampliada para esse MIME.

Nenhum acesso irrestrito a arquivos, serviço externo em execução, fonte remota, canal IPC novo, API paga ou flag de bypass foi introduzido. O evento de diagnóstico só altera a tela da interface; não expõe Node ou permissões.

## Verificações executadas
| Comando | Resultado real |
| --- | --- |
| npm run check | Aprovado: TypeScript, 71/71 testes em 10 arquivos e build, saída 0 |
| node --check nos scripts de editor/renderização/licenças | Aprovado |
| DEBUG=pw:browser npm run test:smoke | Build aprovado; Electron bloqueado antes da janela por EPERM de sandbox; saída 1 |
| npm audit --json | Zero vulnerabilidades; saída 0 |
| npm ls dos seis @fontsource-variable | Nenhum instalado |
| npm view @fontsource-variable/inter | ENOTFOUND registry.npmjs.org, sem instalação |

Os 52 casos anteriores foram preservados; 11 casos novos de Workspace e 8 de fontes totalizam 71. Também foram mantidas/ampliadas as asserções de navegação e protocolo. Testes de FontFaceSet usam dublês e não provam carregamento dos arquivos WOFF2 reais.

Cobertura nova: ambas as dimensões, alteração em Feed sem tocar Story, seleção/zoom independentes, enquadramento automático/manual, histórico cronológico, conversão V1/round-trip V2, conteúdo compartilhado com estilos distintos, escopos exclusivos, chaves/IDs estáveis, Unicode/maxLength, imagem obrigatória/padrões e validação estrita de faces.

## Evidências e screenshot
**Nenhuma captura nova foi gerada aqui:** o Electron não abriu. Perfil reservado: test-results/inlote-smoke-nRWY4S. Não usar screenshot antigo como evidência das duas pranchetas novas.

O smoke preserva os cenários anteriores de edição/exportação e adiciona:
- Dois artigos de pranchetas simultaneamente visíveis e lado a lado.
- Feed com retângulo x=100 e Story com outro ID e x=200, verificando que Feed não mudou.
- Carregamento real das seis famílias, verificação de FontFaces e itálicos elegantes, peso 600 no Story.
- Campo compartilhado com mesmo ID nos textos e manutenção de Inter/normal no Feed versus Lora/600/italic no Story.
- Campo exclusivo Story ausente das opções de vínculo no Feed.
- Screenshot editor-interface.png e editor-artboards.png com ambas enquadradas.
- font-evidence.json e artboard-independence.json.
- PNGs Feed/Story em zoom 25% e 100%, dimensões exatas, comparação RGBA sem alças e identidade binária entre zooms.

Após autorização/incorporação das fontes, executar no terminal gráfico do Linux Mint, sem sudo ou bypass:

```bash
npm run check
npm run test:smoke
npm audit
```

Evidências esperadas em uma pasta nova test-results/inlote-smoke-*. Sem fontes instaladas, os cenários de texto devem falhar explicitamente; não interpretar isso como prova da incorporação.

## Arquivos criados
- src/domain/workspace.ts
- src/features/editor/workspace-store.ts
- src/features/editor/workspace-ui.ts
- src/features/editor/DynamicFields.tsx
- src/fonts/catalog.ts
- src/fonts/load.ts
- scripts/font-licenses.mjs
- tests/workspace.test.ts
- tests/fonts.test.ts
- docs/decisions/0006-pranchetas-fontes-campos.md
- docs/font-licenses.md

## Arquivos modificados
- src/domain/documents.ts
- src/infrastructure/json-document.ts
- src/rendering/CompositionCanvas.tsx
- src/rendering/assets.ts
- src/features/editor/Editor.tsx
- src/features/editor/Properties.tsx
- src/features/home/Home.tsx
- src/app/App.tsx
- src/app/main.tsx
- src/app/styles.css
- electron/main/index.ts
- scripts/rendering-smoke.mjs
- scripts/editor-smoke.mjs
- tests/main.test.ts
- tests/startup.test.tsx
- package.json (somente comando de build; dependências preservadas)
- AGENTS.md
- README.md
- docs/verification.md

package-lock.json permaneceu inalterado (SHA-256 587613f06ca52f86bbfdc507ccf7426db6cd3d346f572709bbd18a9437a3ef42). Artefatos de build foram gerados normalmente. Nenhum pacote/font binário foi instalado, nenhum commit/push foi feito e nenhum arquivo existente foi apagado por comandos desta etapa.

## Próximos passos
1. Receber a autorização solicitada para os seis pacotes de fontes, confirmar versões no registry e instalá-los sem alterar outras dependências.
2. Conferir arquivos locais normais/itálicos, licenças copiados e manifesto com seis fontes efetivamente incorporadas. Repetir check/audit.
3. Executar smoke no Linux Mint, conferir screenshot, fontes reais, independência e PNGs.
4. Somente então fechar a Etapa 3.1. Para a Etapa 4, planejar armazenamento V2, recuperação/gravação atômica e recursos/fontes por IDs; nenhuma persistência completa ou produção em lote foi iniciada.

---

## Histórico anterior

# Etapa 3 — Editor visual em memória

Data: 2026-11-06. Estado atual da entrega; relatórios anteriores preservados abaixo como histórico. A Etapa 2 foi validada diretamente pelo usuário no Linux Mint: Feed 1080 × 1440, Story 1080 × 1920, zoom 25%/100%, comparação sem diferenças de pixels e sandbox preservado.

## Resultado
Editor implementado em código. **TypeScript, 52/52 testes e build aprovados.** Os 33 testes anteriores foram preservados. **Validação gráfica do editor pendente:** o smoke foi executado, mas o ambiente isolado bloqueou a abertura do Electron antes da janela, com sandbox_host_linux.cc:41 / shutdown: Operation not permitted (1). Não há screenshot novo ou PNG editado validado por esta execução.

Nenhuma dependência foi instalada/atualizada. package.json e package-lock.json foram preservados. IPC, preload, main e configurações de segurança Electron não foram alterados.

## Funcionalidades implementadas
- Tela Editor visual, separada das demonstrações da Etapa 2.
- Canvas Feed/Story central, com zoom independente das coordenadas.
- Adição de textos, retângulos, elipses, imagem de exemplo e PNG escolhido pelo usuário.
- Seleção por clique e lista de camadas; arraste com commit no final do gesto.
- Alças de redimensionamento e rotação, sem escala negativa.
- Propriedades de texto, fonte, tamanho, peso, cor, alinhamento, posição, largura, altura, rotação e opacidade.
- Ajuste proporcional contain/cover para imagens; preenchimento/contorno de formas.
- Ordem das camadas, bloqueio/desbloqueio, duplicação e remoção.
- Histórico de 100 commits com desfazer/refazer; IDs estáveis e dirty independente de seleção/zoom.
- Sessão mantida em memória ao navegar entre telas; nenhuma gravação de documentos.
- Geometria contida nos limites conhecidos, incluindo a caixa rotacionada.
- Exportação pelo mesmo renderizador, somente da camada de conteúdo, sem Transformer ou interface.

## Arquitetura e segurança
Document-store contém documentos/snapshots validados por Zod; ui-store contém seleção, zoom e recursos da sessão. Não há nós Konva, bitmaps ou DOM no documento. As ações de propriedades não podem trocar ID/tipo/vínculos. Duplicação atribui novo ID apenas ao novo elemento e conserva vínculos dinâmicos existentes. Não houve mudança de schemaVersion ou dos modelos persistentes.

O renderer converte escala transitória do Transformer em largura/altura, normaliza a escala para 1 e emite apenas geometria numérica. A camada de seleção é separada e não participa de contentLayer.toCanvas. O motor mantém um único conjunto de regras visuais. Fontes/imagens não são recarregadas por alterações somente de geometria/cor.

File API lê apenas PNGs escolhidos pelo usuário. Assinatura/tamanho/dimensões são verificados antes de createImageBitmap; os bitmaps ficam no manifesto da sessão, referenciados por IDs no documento. Sem file:/blob:/data: URLs, mudança de CSP, canais IPC adicionais, acesso Node no renderer ou serviços externos. PNG limitado a 20 MiB, até 8192 px por lado e orçamento decodificado de 128 MiB por sessão. Recursos são preservados para undo e liberados pelo encerramento da sessão.

Exportação usa o contrato savePng já aprovado, com diálogo nativo e escrita sem sobrescrita. Exportar não limpa o indicador de alterações não salvas.

## Verificações executadas
| Comando | Resultado real |
| --- | --- |
| npm run typecheck | Aprovado, saída 0 |
| npm test | 52/52 aprovados em 8 arquivos, saída 0 |
| npm run build | Aprovado, interface e bundles Electron gerados, saída 0 |
| npm run check | Aprovado: tipagem, 52 testes e build, saída 0 |
| DEBUG=pw:browser npm run test:smoke | Build aprovado; Electron falhou antes da janela por EPERM de sandbox do host, saída 1 |
| node --check scripts/editor-smoke.mjs e scripts/smoke.mjs | Aprovado |

O novo teste de editor inclui 18 casos/cenários (incluindo ambos os formatos) e assets.test.ts ganhou um caso para bitmaps locais/rejeição de imitações. Total: 19 casos novos + 33 anteriores = 52.

Cobertura: inserção/schema, seleção/zoom sem alterar documento/histórico, movimento/resize/rotação e contenção, propriedades, erros atômicos, operações sem efeito, bloqueio, duplicação, remoção, ordem, undo/redo, limite do histórico, estabilidade de IDs/vínculos, troca de formato e limite de recursos. Os testes de bitmaps usam dublês do navegador; a decodificação e o desenho reais precisam do smoke gráfico.

O comando de lançamento observado usa chromiumSandbox:true e não contém --no-sandbox. Não houve alteração de permissões, uso de flags de bypass ou tentativa de contornar o bloqueio.

## Smoke preparado e evidências da interface
scripts/editor-smoke.mjs foi integrado após as verificações anteriores, sem removê-las. Ele prepara:
1. Abertura da tela de editor e inclusão de retângulo.
2. Deseleção e seleção pelo canvas, arraste real do mouse em zoom 30%, validação de coordenadas lógicas.
3. Arraste de alça inferior direita e preservação do ID.
4. Edição de geometria/cor, bloqueio, duplicação, exclusão, undo e redo.
5. Texto, alinhamento e importação de PNG via File input, com mudança de camadas.
6. Screenshot editor-interface.png.
7. Exportação após edição em Feed/Story, em zoom 25%/100%, com seleção ativa.
8. Dimensões exatas, amostra vermelha do retângulo editado e comparação de todos os canais RGBA do PNG com a camada de conteúdo. A seleção em camada separada não pode aparecer na exportação.
9. Comparação binária entre zooms e verificação de que exportar não limpa dirty.
10. Preservação de quatro editor-*.png e editor-evidence.json com dimensões, bytes e diferenças.

Esses passos ainda não foram executados até o fim aqui. O perfil reservado foi test-results/inlote-smoke-5wAMli; a falha ocorreu antes de abrir a janela. Não apresentar arquivos da Etapa 2 ou fixtures como evidência da interface da Etapa 3.

### Execução no terminal gráfico do Linux Mint
Na pasta ${PROJECT_ROOT}, sem sudo ou bypass de sandbox:

```bash
npm run test:smoke
```

Para inspeção manual:

```bash
npm run build
npm start
```

Abrir Editor visual no menu lateral. Após smoke bem-sucedido, procurar uma pasta nova test-results/inlote-smoke-* com editor-interface.png, editor-feed-25.png, editor-feed-100.png, editor-story-25.png, editor-story-100.png e editor-evidence.json.

## Arquivos criados
- src/domain/element-geometry.ts
- src/features/editor/document-store.ts
- src/features/editor/ui-store.ts
- src/features/editor/Properties.tsx
- src/features/editor/Editor.tsx
- tests/editor.test.ts
- scripts/editor-smoke.mjs
- docs/decisions/0005-editor-em-memoria.md

## Arquivos modificados
- src/rendering/CompositionCanvas.tsx
- src/rendering/assets.ts
- src/app/App.tsx
- src/app/navigation.ts
- src/app/styles.css
- tests/assets.test.ts
- scripts/smoke.mjs
- AGENTS.md
- README.md
- docs/verification.md

Artefatos de build também foram gerados em dist/ e dist-electron/. Não houve commits, pushes, remoção de arquivos, instalações ou alterações de dependências.

## Limitações e pendências
- Documentos e imagens importadas são temporários; fechar/recarregar perde a sessão. Exportar PNG não salva o template.
- Texto editado pelo painel, seleção simples, sem agrupamento ou snapping.
- Fontes dependem do sistema; PNG é o único formato de importação de imagem nesta etapa.
- Recursos removidos do canvas ficam na sessão para permitir undo; o orçamento de memória não é recuperado imediatamente. Histórico limitado a 100 ações.
- Trocar para um formato menor ajusta todas as caixas aos limites, inclusive elementos bloqueados, como ação global reversível.
- Confirmar interação, alças e exportação real no Linux Mint pelo smoke. A implementação está testada em domínio/tipagem/build, mas a validação gráfica permanece pendente.

Para a Etapa 4: salvar/reabrir templates, gravação atômica e recuperação, empacotamento de imagens/fontes por IDs, referência do último documento salvo para dirty e gestão de recursos sem referências. Não foi implementada nenhuma dessas funções nesta etapa.

Decisão técnica: docs/decisions/0005-editor-em-memoria.md.

---

## Histórico das etapas anteriores

# Correção investigada — seleção de formato e smoke da Etapa 2

Data: 2026-11-06. Este registro é o estado atual; os registros anteriores ficam preservados como histórico.

## Situação final
**Etapa 2 ainda não declarada concluída.** npm run check passou: TypeScript, 33/33 testes e build. O smoke foi executado, mas este ambiente bloqueia a abertura do Electron com `sandbox_host_linux.cc:41 — shutdown: Operation not permitted (1)`, antes de criar janela. Não foi possível executar aqui o fluxo corrigido de exportação, comparação de pixels e zoom em Electron real.

As dependências estão agora instaladas conforme confirmado pelo usuário (Konva 10.9.0, react-konva 19.2.6, esbuild 0.28.1); a compilação passou. npm audit foi executado nesta investigação e retornou zero vulnerabilidades, saída 0. Nenhuma dependência foi alterada nesta correção.

## Investigação antes de modificar código
1. Feed e Story estão definidos corretamente: 1080 × 1440 e 1080 × 1920. O schema rejeita documento cujo formato diverge da altura. Não foram alteradas essas constantes nem as expectativas dos testes.
2. O estado de formato está no React local de RenderDemo; Zustand só controla navegação. A composição é recalculada por useMemo quando format muda.
3. Imagens e fontes são preparadas assincronamente. O canvas associa prontidão à identidade do template/manifesto e invalida recursos anteriores quando esses inputs mudam.
4. Stage e exportPng recebem as dimensões do mesmo documento. A exportação usa width/height explícitos e pixelRatio=1. Zoom é uma transformação CSS externa, sem mudança de coordenadas.
5. Preload, main e savePng validam formato/dimensões. O main também decodifica o PNG antes do diálogo. Um PNG Story com request.format=feed seria rejeitado; não foi identificada permissão para essa combinação.
6. A leitura IHDR no smoke é big-endian nos offsets corretos (16 e 20). Foi conferida independentemente com struct.unpack de Python.
7. Cada smoke cria um diretório novo por mkdtemp, usa caminhos próprios e grava com wx. O código não busca arquivos em outras pastas de execução.
8. O arquivo preservado foi inspecionado visualmente e contém Story completo, incluindo o rodapé STORY / 1080 × 1920. Não é um Feed que recebeu somente metadados incorretos.

## Defeito confirmado e correção
O handler de formato sempre chamava setStatus({state:'loading'}), inclusive ao selecionar novamente Feed quando Feed já estava ativo. Nesse caso, o template não mudava e a preparação do canvas não reiniciava. O efeito que comunica status depende de ready/error/onStatus; como esses valores não mudavam, ele não tinha obrigação de comunicar ready novamente. O botão podia ficar desabilitado apesar de o frame continuar marcado como pronto.

O smoke fazia exatamente essa seleção redundante no início. Ele aguardava somente o frame pronto antes de alterar zoom e esperar pelo botão; não reconfirmava seleção/canvas ao efetivar a exportação. Uma troca posterior para Story poderia destravar a preparação e fazer o botão exportar Story para o destino que o teste havia chamado feed-25.png.

**Limite do diagnóstico:** o defeito da seleção repetida foi identificado pelo fluxo de estado e corrigido. O artefato confirma que a exportação observada era de Story, mas não registra quem ou o que mudou a seleção. Foi solicitada confirmação sobre interação manual na janela. Sem essa confirmação ou reprodução em uma sessão gráfica funcional, não atribuir como fato a troca de formato a uma ação humana, nem afirmar que toda a cadeia do erro original foi reproduzida neste ambiente.

A correção adiciona retorno antecipado quando nextFormat === format. Mudanças reais continuam marcando loading e preparando um novo template; a navegação e o motor de renderização permanecem intactos.

## Regressões integradas acrescentadas
- Repetir intencionalmente a seleção do formato ativo e exigir que a exportação continue habilitada.
- Conferir valor do select, frame pronto e largura/altura reais do canvas antes/depois de cada exportação.
- Conferir zoom selecionado e novamente prontidão antes de clicar em Exportar.
- Conferir no diálogo simulado que defaultPath do main corresponde ao formato esperado; IPC, decoder e escrita continuam reais.
- Testar Feed → Story → Feed, cada um em 25% e 100%, com destinos distintos.
- Manter todas as expectativas originais de dimensões e comparação pixel a pixel, cores, texto, imagem, ausência de interface e invariância entre zooms.
- Registrar pngWidth, pngHeight e bytes na evidência e conferir bytes contra stat.size.
- Voltar explicitamente a Story para manter coerência com o screenshot final render-story.png.

Nenhum atraso artificial foi introduzido. As esperas consultam estado observável por expect/toHaveValue/toBeEnabled e polling das dimensões reais.

## Segurança adicional do harness
A inspeção do Playwright 1.65.0 instalado mostrou que electron.launch adiciona --no-sandbox automaticamente no Linux quando chromiumSandbox não é informado. Foi configurado chromiumSandbox:true e acrescentada uma verificação de ausência dessa flag. A tentativa final de lançamento confirma a linha de comando sem --no-sandbox. Não foram desabilitadas proteções ou alteradas permissões do host.

O código do aplicativo continua com contextIsolation/sandbox/webSecurity ativos, Node desabilitado no renderer e IPC restrito. Nenhuma mudança nos contratos, schemas, domínio, exportador ou configurações do Electron foi necessária nesta correção.

## Resultados executados
| Verificação | Resultado |
| --- | --- |
| npm run check antes da alteração | Aprovado, 33/33 testes e build |
| npm run check depois da correção | Aprovado, TypeScript, 33/33 testes, 7 arquivos e build; saída 0 |
| npm run test:smoke, tentativa inicial | Build aprovado; Electron não lançou neste ambiente |
| DEBUG=pw:browser npm run test:smoke, após correção | Build aprovado; sandbox_host_linux.cc:41, shutdown EPERM; saída 1 |
| node --check scripts/smoke.mjs e rendering-smoke.mjs | Aprovado |
| npm audit --json | Zero vulnerabilidades; saída 0 |

Perfil da tentativa final com sandbox explícito: test-results/inlote-smoke-1id0OO. Nenhum PNG foi exportado nesta execução, porque a janela não abriu. O erro de lançamento não deve ser apresentado como reprodução do erro de altura.

## Evidência preservada da execução relatada
| Arquivo | Dimensões reais | Bytes | Interpretação |
| --- | --- | --- | --- |
| test-results/inlote-smoke-9P36Gw/feed-25.png | 1080 × 1920 | 119647 | Story válido salvo com nome de teste Feed; não comprova Feed correto |

SHA-256: ed50426ba48bd5ae468ca10ff598c31d03ae4f7e9e04cac5ea1a65a188368fa4.

A inspeção visual confirma texto e imagem em composição Story. Não há novo PNG Feed validado nem comparação/zoom pós-correção aprovados neste ambiente; esses itens continuam pendentes. O teste não reutiliza esse arquivo nas próximas execuções.

## Arquivos modificados
- src/features/render-demo/RenderDemo.tsx: seleção repetida idempotente.
- scripts/rendering-smoke.mjs: verificações de estado/dimensões, repetição, retorno a Feed, metadados e tamanho físico dos arquivos.
- scripts/smoke.mjs: sandbox explícito no harness e verificação da ausência de bypass.
- README.md: estado atualizado de dependências/check e pendência real do smoke.
- docs/verification.md: investigação, resultados e limites da evidência.

Nenhum commit, push, atualização de dependências, remoção de arquivos ou funcionalidade da Etapa 3 foi realizado.

## Pendências para concluir
Executar npm run test:smoke em sessão Linux Mint onde a sandbox do Electron funcione, sem alterar proteções. Confirmar os seis PNGs (Feed/Story/retorno a Feed, em 25% e 100%), bytes, dimensões, comparação pixel a pixel e rendering-evidence.json. Se a seleção mudar novamente sem interação, coletar o estado/trace da execução para fechar a origem da troca; os novos asserts detectam a divergência antes de aceitá-la como Feed. Somente após essas verificações passar, declarar a Etapa 2 concluída.

---

## Histórico

# Verificação da Etapa 2 — renderização básica

Data: 2026-11-06. Relatórios anteriores preservados abaixo como histórico. A Etapa 1 foi confirmada pelo usuário como validada, incluindo execução do Electron 45.2.3, 21 testes, build e smoke com segurança/navegação.

## Resultado atual
**Implementação preparada, 33 testes aprovados; Etapa 2 ainda não concluída.** Konva e react-konva não puderam ser instalados por falta de resolução DNS do registro npm. A tipagem, build, check e smoke da nova entrega estão bloqueados pela ausência desses módulos. Não foi gerado nem validado um PNG real pelo novo renderizador.

A autorização de instalação abrange Konva 10.9.0, react-konva 19.2.6 e esbuild 0.28.1, com ajuste da permissão específica do script do esbuild. Foi aplicada somente a declaração no manifesto/allowScripts; nenhuma versão instalada foi alterada. Não solicitar novamente autorização para os mesmos pacotes e escopo.

## Dependências e compatibilidade
| Pacote | Versão aprovada/declarada | Estado real |
| --- | --- | --- |
| konva | 10.9.0 | Não instalado |
| react-konva | 19.2.6 | Não instalado |
| esbuild | 0.28.1 | Continua instalado 0.27.7 |
| React / React DOM | Preservados | 19.2.9 |
| Electron | Preservado | 45.2.3, validado pelo usuário na Etapa 1 |
| Vite | Preservado | 8.3.6 |

Requisitos verificados nas fontes oficiais: react-konva 19.2.6 aceita React/React DOM ^19.2.0 e Konva ^10.0.0. O esbuild 0.28.1 exige Node >=18, compatível com Node 22.23.4. O Vite instalado aceita esbuild ^0.27.0 ou ^0.28.0. npm observado: 11.21.2.

O package-lock.json não foi alterado; ainda registra a árvore anterior. SHA-256 preservado: e037ff17cf45f645b2aaea0dff9fa10fbf58e95339bf44f8dc50671fb403345b. package.json e lockfile estão temporariamente divergentes; executar npm install com rede funcional para resolver e registrar os pacotes, antes de usar npm ci. Não inventar entradas de resolução/integridade no lockfile.

## Execuções reais
| Comando/verificação | Resultado |
| --- | --- |
| npm install --save-exact konva@10.9.0 react-konva@19.2.6 | Saída 1, ENOTFOUND registry.npmjs.org ao buscar Konva |
| npm install após declarar também esbuild 0.28.1 | Saída 1, ENOTFOUND ao buscar esbuild; aviso ERESOLVE com árvore instalada antiga, sem force/legacy-peer-deps |
| npm test | **33/33 aprovados, 7 arquivos**, saída 0 |
| npm run typecheck | Saída 2, TS2307: módulos konva/react-konva ausentes |
| tsc --noEmit -p tsconfig.node.json | Saída 2, os mesmos módulos ausentes |
| npm run build | Saída 2, bloqueado na tipagem pelos módulos ausentes |
| npm run check | Saída 2, bloqueado na tipagem pelos módulos ausentes |
| npm run test:smoke | Saída 2, bloqueado no build; não abre janela da Etapa 2 |
| node --check scripts/smoke.mjs e rendering-smoke.mjs | Aprovado |
| npm audit --json | 1 vulnerabilidade baixa em esbuild 0.27.7; 0 moderadas/altas/críticas |

Os 21 testes anteriores continuam cobertos. Foram acrescentados 12 testes/casos de geometria, demonstrações, referências locais, preparação de fontes/imagens, limites e cabeçalhos PNG, contrato de salvamento, cancelamento e rejeição de sobrescrita. Os testes unitários de imagem simulam o decoder; não substituem a verificação visual real no Electron.

Durante o desenvolvimento foram corrigidos tipos de Uint8Array, anotação do parâmetro de preload e narrowing dos elementos de texto. A última execução de cada configuração TypeScript reporta somente os módulos novos ausentes; isso não equivale a tipagem integral aprovada com as bibliotecas instaladas.

## Funcionalidades implementadas em código
- Componente reutilizável CompositionCanvas com Template e manifesto local como entrada.
- Uma única composição para prévia e PNG, incluindo ordem, visibilidade, rotação e opacidade.
- Texto com fonte, peso, tamanho, alinhamento, cor e entrelinha; políticas wrap/shrink/error.
- Retângulos e elipses.
- PNG local, ajuste proporcional contain/cover e ponto focal, sem URLs externas.
- Zoom CSS sem mudar coordenadas, escala Konva ou dimensões do documento.
- Demonstrações Feed e Story acessíveis pela navegação Renderização.
- Exportação pelo Stage em tamanho nativo, fora da interface DOM.
- Salvamento por diálogo nativo e IPC específico, sem receber caminhos do renderer.
- Validação de assinatura/IHDR, dimensões, tamanho máximo e decoder nativo; escrita wx sem sobrescrita.

Nenhum modelo persistente foi modificado. CSV, lote, editor drag-and-drop, marcas e sistema de templates permanecem fora do escopo. As configurações de segurança e a CSP foram preservadas. O preload só ganhou o método explícito savePng, com validação de remetente e dados, mantendo getAppInfo.

## Evidências de dimensões e fidelidade
**Ainda não disponíveis como exportações reais.** Testes de contrato verificam 1080 × 1440 e 1080 × 1920, mas usam fixtures de cabeçalho, explicitamente não decodificáveis; não apresentá-las como PNGs exportados.

O smoke integrado foi ampliado para, após instalação/build:
1. Manter as verificações da Etapa 1 (IPC, isolamento, rede, navegação).
2. Abrir a demo e aguardar a preparação real de imagens/fontes.
3. Exportar Feed e Story em zoom 25% e 100%, pelo handler e filesystem reais; apenas o diálogo nativo é substituído para escolher um destino isolado.
4. Ler os arquivos gerados e conferir assinatura PNG e dimensões de cada IHDR.
5. Decodificar os PNGs no Chromium e comparar todos os canais de todos os pixels com o canvas nativo da prévia.
6. Conferir pixels das formas e imagem local, presença de tinta do título e invariância binária entre zooms.
7. Verificar cancelamento sem gravação.
8. Preservar PNGs, screenshots e rendering-evidence.json em test-results/inlote-smoke-*.

O asset original src/assets/demo-landscape.png tem 800 × 480 e serve de entrada; não é uma exportação Feed/Story. Artefatos de build antigos continuam preservados e não representam a validação da Etapa 2.

## Vulnerabilidade esbuild
GHSA-g7r4-m6w7-qqqr continua no inventário real, pois a atualização não foi instalada. O mecanismo descrito exige o servidor do esbuild com servedir no Windows; o InLote usa Linux e apenas build() nos scripts próprios, sem exposição identificada por esse mecanismo. Isso não elimina a pendência de atualizar.

A correção para 0.28.1 foi aprovada e declarada. Após instalar, confirmar a resolução por npm ls e repetir npm audit. Nenhum audit fix, force, override forçado, desativação de segurança ou alteração de outras versões foi aplicado.

## Arquivos novos
- src/assets/demo-landscape.png
- src/rendering/geometry.ts
- src/rendering/assets.ts
- src/rendering/CompositionCanvas.tsx
- src/shared/png.ts
- src/features/render-demo/compositions.ts
- src/features/render-demo/RenderDemo.tsx
- electron/main/save-png.ts
- tests/png-fixture.ts
- tests/rendering.test.ts
- tests/assets.test.ts
- scripts/rendering-smoke.mjs
- docs/decisions/0004-renderizacao-compartilhada.md

## Arquivos modificados
- package.json: versões aprovadas e permissão específica esbuild 0.28.1.
- electron/ipc/contracts.ts, electron/preload/index.ts, electron/main/index.ts: contrato PNG e salvamento restrito.
- src/app/navigation.ts, src/app/App.tsx, src/app/styles.css: navegação e apresentação da demo.
- tests/preload.test.ts, tests/main.test.ts: whitelist explícita e segurança da nova operação.
- scripts/smoke.mjs: preservação da fundação e chamada dos testes de renderização.
- AGENTS.md, README.md e docs/verification.md: escopo, execução, segurança e resultados reais.

Nenhum commit, push, remoção, permissão elevada ou gravação de exportações fora do projeto ocorreu nesta etapa.

## Pendências e retomada
1. Disponibilizar rede ao registro npm e executar npm install para os três pacotes já aprovados. Revisar a árvore resolvida sem relaxar validações.
2. Executar npm run typecheck, npm test, npm run build, npm run check e npm run test:smoke.
3. Corrigir qualquer diferença revelada pela tipagem real das bibliotecas ou pelos testes de pixels e inspecionar o screenshot da demo.
4. Confirmar dimensões dos quatro arquivos gerados e o relatório de fidelidade; repetir auditoria do esbuild.

Fontes primárias: [peer dependencies react-konva](https://github.com/konvajs/react-konva/blob/v19.2.6/package.json), [Konva](https://github.com/konvajs/konva/blob/10.9.0/package.json), [correção esbuild](https://github.com/evanw/esbuild/releases/tag/v0.28.1). Decisão completa em docs/decisions/0004-renderizacao-compartilhada.md.

---

## Histórico das verificações anteriores

# Verificação da Etapa 1 — correção dos testes

Data: 2026-11-06. Este registro substitui o estado anterior; o relatório original está preservado abaixo como histórico.

## Estado atual
**Tipagem, 21 testes e build aprovados. Abertura real da janela ainda pendente:** o smoke test falhou ao obter o binário do Electron. Nenhuma dependência foi atualizada nesta correção; package.json e package-lock.json foram preservados.

Ambiente confirmado: Linux Mint 22.3, Node.js 22.23.4 e npm 11.21.2. As dependências npm estão instaladas. Versões observadas por `npm ls --depth=0`: React/React DOM 19.2.9, Zustand 5.0.16, Zod 4.6.7, Electron 45.2.3, Vite 8.3.6, TypeScript 5.9.3, esbuild 0.27.7, Vitest 4.1.12, @playwright/test 1.65.0, @types/node 22.20.5 e @types/react/@types/react-dom 19.3.0.

## Causas e correções

### Navegação
A falha foi reproduzida antes da correção. A ação `navigate('about')` atualiza a store corretamente. Em Zustand 5.0.16, `useStore` usa `useSyncExternalStore` com `getState` como snapshot do cliente e `getInitialState` como snapshot do servidor. `renderToStaticMarkup` utiliza esse snapshot inicial e não monta uma subscrição React. Por isso a saída estática continua em Início mesmo quando o estado corrente já é Sobre. Não era defeito na navegação da aplicação.

O teste agora verifica estado corrente e notificações aos subscritores nas transições home → about → home, além de documentar/verificar o comportamento distinto do SSR. A store é restaurada antes e depois de cada teste; a subscrição é removida em finally. A verificação da tela Sobre foi mantida na camada apropriada: o smoke já clicava nos botões reais e agora também exige o texto “Etapa 1” e aria-current nas duas rotas. Essa verificação visual ainda não foi executada até o fim, devido ao bloqueio do runtime descrito abaixo.

### Inicialização do Electron
As duas falhas foram reproduzidas antes da correção. O primeiro import do main executava `app.whenReady().then(...)`, registrando protocolo, IPC e criando a janela. O módulo permanecia em cache nos testes seguintes. `clearMocks: true` apagava as chamadas de `loadURL`, mas não invalidava o cache nem repetia os efeitos de inicialização; por isso a espera pela URL não encontrava chamadas.

Adicionado beforeEach local com `vi.resetModules()`, `vi.resetAllMocks()` e limpeza dos mapas, URL do frame e opções da janela. Cada teste executa seu próprio ciclo de inicialização e continua aguardando `loadURL(APP_ENTRY)` via `vi.waitFor`. Nenhuma espera foi aumentada e nenhuma asserção de segurança foi removida. Protocolo e criação/carregamento da janela estavam corretos no código de produção, que não foi alterado.

## Arquivos modificados
- tests/startup.test.tsx: isolamento da store, notificações de subscrição e distinção entre SSR/cliente.
- tests/main.test.ts: isolamento do cache, mocks e estado de inicialização.
- scripts/smoke.mjs: reforço das verificações da tela Sobre e indicação de rota ativa.
- docs/verification.md: este registro de resultados reais e auditoria.

Artefatos de build foram gerados em dist/ e dist-electron/. Nenhuma implementação da Etapa 2 foi adicionada.

## Verificações executadas
| Comando | Resultado real |
| --- | --- |
| npm test, antes da correção | 18 aprovados e 3 falhas, reproduzindo o relato |
| npm run typecheck | Aprovado, saída 0 |
| npm test, após correção | 21/21 aprovados, 5 arquivos, saída 0 |
| npm run build | Aprovado, interface e bundles main/preload gerados, saída 0 |
| npm run check | Aprovado: tipagem, 21/21 testes e build, saída 0 |
| npm run test:smoke | Build aprovado; execução falhou antes da janela, saída 1 |
| npm audit --json | 1 vulnerabilidade baixa em esbuild; 0 moderadas/altas/críticas; saída 1 |

O smoke informou `Downloading Electron binary...`, `TypeError: fetch failed` e `Electron failed to install correctly`. O pacote Electron está instalado, mas seu runtime não estava disponível e o download automático falhou. Não foi observado erro de sandbox: a janela sequer foi aberta. Não foi seguida a sugestão automática de apagar node_modules/electron.

Perfil reservado pelo smoke: `test-results/inlote-smoke-AytFQG`. Como a abertura falhou, não foi produzido screenshot de sucesso. Nenhum bypass de segurança, atualização, reinstalação, remoção, commit ou push foi realizado.

## Auditoria GHSA-g7r4-m6w7-qqqr
A auditoria confirmou esbuild 0.27.7 como dependência direta, também deduplicada como peer do Vite. O intervalo afetado reportado pelo npm é >=0.27.3 <0.28.1, severidade baixa (CVSS 2.5).

O aviso do mantenedor descreve traversal e leitura indevida pelo servidor de desenvolvimento do esbuild com `servedir`, especificamente no Windows. O projeto roda no Linux e scripts/build-electron.mjs usa apenas `build()`, sem `serve()` ou `servedir`. Assim, não foi identificada exposição pelo mecanismo específico deste aviso no uso atual. A vulnerabilidade continua presente no inventário até atualização.

**Proposta, não aplicada:** atualizar a dependência direta para esbuild **0.28.1**, primeira versão corrigida, fixada explicitamente. Os metadados dessa versão exigem Node >=18, compatível com Node 22.23.4. O Vite instalado aceita `^0.27.0 || ^0.28.0` no peer de esbuild. A faixa atual do projeto, `^0.27.0`, não inclui 0.28.1; portanto a atualização exige alteração explícita autorizada, não apenas uma atualização do lockfile.

Após autorização: revisar as notas da transição 0.27 → 0.28, ajustar package.json/lockfile, revisar a regra específica `allowScripts` atualmente limitada a `esbuild@0.27.7`, permitir somente o script da versão aprovada caso necessário e repetir auditoria, check e smoke. A compatibilidade declarada está confirmada; a compatibilidade prática com 0.28.1 só poderá ser confirmada após a atualização e os testes. Não executar npm audit fix automaticamente.

Fontes primárias:
- Aviso do mantenedor: https://github.com/evanw/esbuild/security/advisories/GHSA-g7r4-m6w7-qqqr
- Correção e notas: https://github.com/evanw/esbuild/releases/tag/v0.28.1
- Requisito Node da versão corrigida: https://github.com/evanw/esbuild/blob/v0.28.1/npm/esbuild/package.json
- Compatibilidade Vite verificada em node_modules/vite/package.json local.
- Comportamento Zustand verificado em node_modules/zustand/esm/react.mjs e vanilla.js locais.

## Pendências para concluir a Etapa 1
1. Disponibilizar o runtime oficial do Electron com conectividade funcional, sem desabilitar TLS ou proteções. Nenhuma permissão elevada é necessária para a correção dos testes.
2. Reexecutar npm run test:smoke em sessão gráfica, confirmar a navegação real e inspecionar a janela/screenshot no Linux Mint.
3. Decidir sobre a proposta de atualização do esbuild; aplicar somente após autorização e repetir as verificações.

---

## Histórico — entrega inicial com instalação bloqueada

# Verificação da Etapa 1

Data: 2026-11-06.

## Resultado
**Fundação preparada em código; etapa ainda não validada integralmente.** Instalação autorizada pelo usuário, tentada sem elevação e bloqueada pela rede. Nenhuma dependência foi instalada; não foi gerado package-lock.json. Não confirmar janela funcional até concluir o smoke test real.

## Ambiente observado
- Diretório: ${PROJECT_ROOT}
- Linux Mint 22.3 (Zena), base Ubuntu noble.
- Node.js v22.23.4; npm 10.9.9; Git 2.43.0.
- Sessão X11, DISPLAY=:0.
- Sem código preexistente, sem AGENTS.md aplicável encontrado na inspeção inicial.

## Execuções
| Verificação | Resultado observado |
| --- | --- |
| Versões de Node, npm e Git | Sucesso |
| Inspeção de diretório e sistema | Sucesso |
| Consulta de metadados ao npm | Falha: ENOTFOUND registry.npmjs.org |
| npm install --cache /tmp/inlote-npm-cache --fetch-retries=0 --fetch-timeout=10000 | Falha: ENOTFOUND registry.npmjs.org, ao consultar @playwright/test |
| node --check nos três scripts .mjs | Sucesso, código de saída 0 |
| Leitura e verificação de nome/versão no package.json | Sucesso, código de saída 0 |
| npm run typecheck | Bloqueado: tsc: not found, saída 127 |
| npm test | Bloqueado: vitest: not found, saída 127 |
| npm run build | Bloqueado na tipagem: tsc: not found |
| npm run test:smoke | Bloqueado no build: tsc: not found; janela não foi aberta |
| npm start | Bloqueado: electron: not found, saída 127 |

Não houve falha de sandbox observada, pois o runtime Electron não chegou a ser instalado/executado. Não foram usados sudo, flags de bypass, commits, pushes ou remoção de arquivos.

## Cobertura preparada, ainda não executada
- Formatos exatos e incompatibilidades.
- Modelos, versões de esquema, geometria, IDs/chaves duplicados e integridade de vínculos.
- Round-trip JSON e rejeição de JSON inválido.
- Tela inicial e navegação por renderização React em memória.
- Contratos IPC, validação de respostas e superfície mínima do preload.
- Inicialização do main com Electron simulado: frame remetente, janela, permissões, protocolo e bloqueio de requisições.
- Smoke real: janela, mensagem inicial, versão, navegação, bridge, isolamento e CSP. Evidências serão preservadas em test-results/ quando executado.

## Retomada
1. Disponibilizar conectividade do ambiente ao registro npm e ao download oficial do Electron, sem desabilitar TLS ou sandbox.
2. Executar npm install; revisar resolução, engines, peer dependencies e lockfile.
3. Executar npm run check.
4. Executar npm run test:smoke e inspecionar a janela/screenshot no Linux Mint.
5. Registrar versões realmente instaladas e atualizar este relatório com resultados reais.

A autorização de instalação já foi concedida nesta sessão; não é necessário solicitá-la novamente para os mesmos pacotes e escopo.

## Inventário
Todos os arquivos abaixo são novos nesta etapa; não havia arquivos de aplicação anteriores a modificar. Os diretórios reservados do ambiente foram preservados.

- `.gitignore`
- `.npmrc`
- `AGENTS.md`
- `README.md`
- `docs/decisions/0001-fundacao-desktop.md`
- `docs/decisions/0002-fronteiras-de-seguranca.md`
- `docs/decisions/0003-documentos-json.md`
- `electron/ipc/contracts.ts`
- `electron/main/index.ts`
- `electron/main/security.ts`
- `electron/preload/index.ts`
- `index.html`
- `package.json`
- `scripts/build-electron.mjs`
- `scripts/dev.mjs`
- `scripts/smoke.mjs`
- `src/app/App.tsx`
- `src/app/main.tsx`
- `src/app/navigation.ts`
- `src/app/styles.css`
- `src/domain/documents.ts`
- `src/features/home/Home.tsx`
- `src/infrastructure/json-document.ts`
- `src/rendering/formats.ts`
- `src/shared/desktop.d.ts`
- `tests/documents.test.ts`
- `tests/fixtures.ts`
- `tests/main.test.ts`
- `tests/preload.test.ts`
- `tests/security.test.ts`
- `tests/startup.test.tsx`
- `tsconfig.json`
- `tsconfig.node.json`
- `vite.config.ts`
- `vitest.config.ts`
- `docs/verification.md`
# Verificação — Etapa 4A.2 (em andamento, 2026-11-06)

## Segurança e ponto de recuperação

- Diretório: `${PROJECT_ROOT}`. A pasta `.git` existe, mas está vazia/inválida: `git status`, `git branch`, `git log` e `git rev-parse` falham; `git ls-files` informa zero arquivos. Branch e último commit não puderam ser identificados, então não foram criados branch ou commit. Os arquivos locais existentes foram preservados.
- Arquivo de recuperação anterior às alterações: `/tmp/inlote-4a1-recovery-20261106.tar.gz`, SHA-256 `256ee716cca5b4589cf016c6ca9aec6e20072ebb76974feef89bcf29faed4e4a`, 11 MiB. Extração validada em `/tmp/inlote-4a1-recovery-check` com comparação recursiva; diferenças apenas nas exclusões documentadas (node_modules e diretórios reservados vazios). Contém os fontes, documentação, `dist`, `dist-electron` e evidências anteriores `test-results`.
- Dados externos do Electron (`app.getPath('userData')`), templates e configurações pessoais não foram lidos, copiados ou alterados. Smoke utiliza perfil temporário isolado.

## Implementado até aqui

- Incremento A: navegação recolhível e acessível por teclado; barra superior agrupada; ferramentas, camadas e propriedades em regiões próprias; propriedades agrupadas por assunto. Rotas e ações anteriores preservadas.
- Incremento B: viewport única com Feed e Story; pan Espaço+arraste; Ctrl+roda ancorado no cursor; zoom de 10% a 200%, zoom 100%, enquadramento conjunto/ativo. Estado da câmera está em Zustand de UI, fora do schema V3, dirty, undo/redo e exportação. As pranchetas continuam 1080×1440 e 1080×1920.
- Incremento C: camadas exibidas da frente para trás; arraste HTML nativo converte explicitamente para a ordem V3 fundo-para-frente; botões individuais de visibilidade e bloqueio; seleção pela linha; operações permitem reorganizar/bloquear/ocultar cada artboard sem tocar o outro. Operação sem efeito não cria revisão nem histórico.
- Não houve atualização de dependências, alteração IPC ou mudança do schema V3. Biblioteca de recursos e lote não iniciados.

## Verificações desta execução

| Verificação | Resultado |
|---|---|
| `npm run typecheck` | Aprovado após B/C |
| `npm test` | Aprovado: 153 testes em 18 arquivos |
| Cobertura nova | Câmera: zoom ancorado e limites; pan/fit/centralização sem mutar documento. Camadas: reorder da camada bloqueada, operação sem efeito, visibilidade, undo/redo, round-trip JSON e isolamento Feed/Story. Smoke adicionado para navegação por teclado, pan/zoom, drag-and-drop, visibilidade e bloqueio. |
| `npm run test:smoke` | Build Vite/Electron e verificação Fontsource aprovados; execução gráfica não iniciada: Playwright reportou `Process failed to launch!` ao chamar Electron. Nenhum teste de janela, gesto, screenshot ou PNG desta execução é declarado aprovado. |
| `npm audit` | Aprovado: zero vulnerabilidades reportadas |
| `npm run check` | Aprovado: TypeScript, 153 testes e build Vite/Electron/fontes |

O smoke mantém `chromiumSandbox: true`; nenhuma flag de segurança foi removida. Para executar a validação gráfica no Linux Mint, use `npm run test:smoke` no terminal gráfico. O script cria perfil isolado em `test-results/inlote-smoke-*` e confere independência das pranchetas, câmera, camadas, histórico, persistência e exportação.

## Estado da validação

- **Aprovado em automação local:** `npm run check`, typecheck e 153 testes unitários/integrados; `npm audit` sem vulnerabilidades.
- **Build aprovado:** Vite, Electron e licenças/fontes incorporadas.
- **Não executado:** abertura gráfica do Electron; smoke completo; validação visual da interface; teste real de DnD e exportação respeitando visibilidade; `npm audit` e `npm run check` finais.
- **Reprovado:** nenhum teste unitário/build conhecido. O smoke foi bloqueado antes de carregar a aplicação pelo erro de lançamento do processo Electron.

## Reversão

Como o repositório não possui metadados Git válidos, use o arquivo de recuperação apenas para extrair uma cópia separada e comparar/repor manualmente após revisão. Não sobrescreva dados de `userData`. O arquivo inicial é preservado em `/tmp` e não foi alterado.

---

# Verificação — Isolamento de userData no smoke (2026-11-06)

## Causa-raiz e evidência

O smoke já passava `--user-data-dir=<perfil>`, e o Electron usava esse diretório como `app.getPath('userData')`. A asserção antiga verificava `userData.startsWith(profile + '/')`, que só aceitaria um diretório *abaixo* do perfil e rejeitava quando o caminho efetivo era exatamente igual ao perfil. O perfil informado pelo usuário, `test-results/inlote-smoke-nS65N3`, contém `inlote-data/assets` e `inlote-data/templates`, ambas vazias. Como `TemplateStorage` constrói seu root diretamente de `app.getPath('userData')/inlote-data`, isso comprova que a inicialização persistente ocorreu dentro do perfil temporário, não dentro do userData padrão. Nenhum documento ou recurso estava no perfil; os templates reais não foram acessados.

## Correção e defesa em profundidade

- Smoke agora resolve o caminho canônico de `test-results`, cria o perfil direto `inlote-smoke-*`, e passa `INLOTE_SMOKE_USER_DATA` junto com `--user-data-dir`.
- No carregamento do main, antes de `whenReady`, lock de instância, `TemplateStorage.initialize` e janela, `configureSmokeUserData` exige opt-in fora de pacote empacotado, caminho absoluto existente, diretório canônico filho direto de `test-results` com o prefixo permitido; então aplica `app.setPath('userData', profile)` e confirma imediatamente que `app.getPath('userData')` resolve para o mesmo caminho. Qualquer divergência interrompe o main antes de leitura/escrita persistente.
- A asserção Playwright compara o caminho efetivo por igualdade canônica (`realpath`) antes dos cenários. Não aceita somente o caminho solicitado, nem um prefixo mais amplo.
- Nenhuma API IPC, persistência, interface, dependência ou proteção foi alterada. `chromiumSandbox: true` permanece habilitado.

## Verificações

- Testes específicos `tests/smoke-profile.test.ts` e `tests/main.test.ts`: **16 aprovados**, incluindo diretório permitido, caminhos inválidos/relativos, pacote de produção, divergência de caminho e ordem `setPath` → `whenReady` → `TemplateStorage.initialize`.
- Os dados reais permanecem intocados: o perfil da execução reportada estava dentro do repositório, e continha somente os diretórios vazios de armazenamento; a investigação não abriu o userData real. A proteção nova acontece antes de qualquer acesso ao armazenamento caso o isolamento não possa ser comprovado.
- `npm run check`: **aprovado** — TypeScript, build renderer/main/preload/fontes e **159 testes em 19 arquivos**.
- Testes focados (`npm test -- tests/smoke-profile.test.ts tests/main.test.ts`): **16 aprovados**. A ordem do main confirma `setPath` antes de `whenReady` e `TemplateStorage.initialize`.
- `node --check scripts/smoke.mjs`: **aprovado**.
- `npm run test:smoke`: build aprovado, Electron bloqueado antes da janela por `Error: Process failed to launch!`. O perfil isolado desta tentativa, `test-results/inlote-smoke-fYrH7K`, foi criado e permaneceu vazio; o guard do main e a confirmação Playwright não chegaram a executar neste host. A asserção e o mecanismo estão cobertos por testes unitários e de inicialização. Sandbox preservado.

---

## Etapa 4A.2 — Pan e diagnóstico do smoke (2026-11-06)

### Git e escopo

- Branch confirmada: `fix/4a2-pan-smoke`; commit de referência: `38b5a5c`. `git status` estava limpo antes da alteração. Nenhuma mudança foi feita em `main`; não houve commit, merge, dependência nova ou modificação em `dist`, `dist-electron`, IPC ou segurança.
- Evidências fornecidas pelo usuário em `test-results/inlote-smoke-nCumzj` confirmam que execução gráfica anterior abriu o Electron e passou inicialização, isolamento, export Feed/Story e igualdade de PNG em 25%/100%; o editor falhou no primeiro gesto de pan.

### Causa-raiz

Depois de clicar na navegação **Editor visual**, o botão continua focado. O handler global de teclado ignora Espaço quando o alvo focado é `button`, `input`, `textarea`, `select` ou elemento editável, para não substituir a ativação nativa por teclado. O script enviava Espaço imediatamente sem desfocar o botão; assim `spaceHeld` permanecia `false`, `beginPan` recusava o gesto e a câmera não mudava. A matemática de `panCamera` e a conversão de coordenadas do Konva não explicam a falha: a translação da câmera é em pixels CSS (`clientX/clientY`), enquanto zoom permanece só no fator de escala do plano de trabalho.

O perfil nCumzj não contém `pan-evidence.json`, screenshot de editor ou log da câmera. Portanto, os valores numéricos `panX/panY/zoom` da execução antiga não são recuperáveis. Com `spaceHeld=false`, o código não aplicou deslocamento; a diferença de pan esperada é zero, mas isso é dedução do fluxo, não medição guardada. O smoke corrigido registra foco inicial/final, zoom, câmera antes/durante/depois, pontos do mouse, delta, revisão/instância, estados de pan e export PNG em `pan-evidence.json` antes de validar as asserções.

### Correção e testes adicionados

- `scripts/editor-smoke.mjs` desfoca o controle após registrar seu alvo, testa Espaço+arraste em 25%, 100% e 30% com elemento selecionado, mantém a asserção de delta de tela, verifica o início/fim do gesto, zoom, revisão e geometria selecionada. O cenário exporta o mesmo Feed antes/depois do pan e exige igualdade byte a byte e dimensões 1080×1440.
- `tests/camera.test.ts` verifica que o mesmo delta em pixels de tela é mantido nos zooms 10%, 25%, 30%, 75%, 100% e 200%.
- `tests/workspace.test.ts` confirma que pan/zoom não modificam documento, undo ou redo.
- Nenhum código de câmera ou `CompositionCanvas` foi alterado; o pan da aplicação continua ignorando foco em controles, comportamento intencional de teclado.

### Resultados desta execução

- Testes direcionados: **21 aprovados** (`camera`, `workspace`, geometria do smoke); sintaxe `node --check scripts/editor-smoke.mjs` aprovada.
- `npm run check`: **160 testes em 19 arquivos aprovados**, typecheck e build Vite/Electron/fontes aprovados.
- `npm run test:smoke`: build aprovado; Playwright/Electron interrompeu antes de abrir a janela com `Error: Process failed to launch!`. Nenhum cenário novo de pan ou os cenários subsequentes do editor foram executados nesta máquina; nenhum valor atualizado de câmera foi produzido aqui. Sandbox mantido.
- Validação gráfica restante: executar `npm run test:smoke` no terminal gráfico do Linux Mint na branch atual. Deve gerar `pan-evidence.json`, `pan-before.png` e `pan-after.png` no perfil temporário e continuar para alinhamento, fontes, camadas, persistência e exports existentes. A Etapa 4A.2 segue pendente até o smoke completo passar.

---

## Etapa 4A.2 — Zoom ancorado no cursor (2026-11-06)

### Estado Git e escopo

- Branch `fix/4a2-pan-smoke`, HEAD de referência `38b5a5c`; `main` não foi alterada. A árvore já continha alterações pendentes da correção anterior do pan; estas foram preservadas. Nenhum commit/merge ou mudança de dependência.
- O usuário relatou que no Linux Mint o Electron/userData, PNGs exatos e testes de pan passaram, antes da asserção do zoom.

### Diagnóstico

`zoomCameraAt` usa `world=(point-pan)/zoom` e recalcula `pan'=point-world*zoom'`, preservando o ponto recebido. O handler do editor transforma o `WheelEvent.clientX/clientY` em viewport-local usando o `getBoundingClientRect()` corrente. `CompositionCanvas` não participa do evento; a composição mantém coordenadas de documento e exporta a camada Konva a 1:1.

O teste antigo capturava `viewportBox` antes dos dois pans e do clique de recentralização, e depois calculava o cursor com esse retângulo antigo. Também não observava `WheelEvent.clientX/clientY`, alvo, `ctrlKey` ou o retângulo no instante do evento. Logo, a coordenada que o teste chamava “sob o cursor” não era comprovadamente a mesma coordenada local usada pelo handler. O perfil `test-results/inlote-smoke-6LC3W0` contém `pan-evidence.json` e PNGs da renderização, mas **não contém zoom-evidence**; não é possível recuperar os `pan/zoom` de antes/depois nem a diferença X/Y da falha original. A falha específica é compatível com referência de viewport obsoleta ou arredondamento do ponto de entrada, mas o perfil antigo não permite distinguir esses efeitos do comportamento do handler.

Pan no perfil fornecido: 25%, câmera `(-84,-34)` → `(-44,-4)`, delta `(40,30)`, revisão 1→1; 100%, `(-779,-652)` → `(-739,-622)`, delta `(40,30)`, revisão 1→1. O gesto terminou com pan e Espaço liberados. Nenhum valor numérico de câmera/cursor do zoom foi capturado naquela execução.

### Correção do smoke e cobertura

- `scripts/editor-smoke.mjs` obtém um `boundingBox` fresco depois de recentralizar Feed, envia o mouse a um ponto inteiro dentro da viewport e registra o evento recebido no próprio nó. `zoom-evidence.json` contém retângulo no início e imediatamente antes do evento, scroll, ponto solicitado/real (`clientX/clientY`), ponto local, alvo, modifiers, `defaultPrevented`, câmeras antes/imediatamente depois/final e coordenadas do espaço de trabalho e Feed sob o cursor.
- A comparação usa a coordenada efetivamente recebida e o retângulo observado no evento para calcular o ponto do documento antes/depois. Permanecem as verificações de Ctrl, prevenção do zoom nativo, mudança de zoom e ancoragem X/Y a `1e-6`; há `expect.poll` apenas para aguardar o estado do zoom realmente atualizar, sem atraso fixo.
- `tests/camera.test.ts` cobre 8 zooms de origem e destino, 4 posições (incluindo fracionárias e bordas), pan e a conversão de coordenada absoluta do cliente para local da viewport.
- Não foi alterada a fórmula/código de câmera, Konva, segurança, IPC, persistência, seleção, guias ou exportação.
- Na revisão da instrumentação, foi removida uma referência JS não definida a `ARTBOARD_BOUNDS`; o script agora registra coordenadas do Feed usando a origem `{x: 0, y: 48}` declarada no modelo de câmera. `node --check` e testes direcionados foram repetidos após essa correção.

### Resultados desta execução

- Testes focados de câmera/workspace/geometria: **23 aprovados**; sintaxe `node --check scripts/editor-smoke.mjs` aprovada após a revisão final.
- `npm run check`: **162 testes em 19 arquivos aprovados**, TypeScript e build Vite/Electron/fontes aprovados.
- `npm run test:smoke`: build aprovado; Electron não iniciou no host atual (`Error: Process failed to launch!`). O perfil desta tentativa, `test-results/inlote-smoke-E1UZ9P`, foi criado antes do lançamento, mas não houve janela/evento de roda; nenhum novo `zoom-evidence.json` ou valores reais de zoom foram produzidos. A interação gráfica não foi validada novamente nesta sessão.
- **Pendência:** executar `npm run test:smoke` no terminal gráfico do Linux Mint. Conferir `zoom-evidence.json`, o delta X/Y do documento sob o cursor e a continuação dos cenários posteriores. A Etapa 4A.2 não está concluída.

---

## Planejamento — Biblioteca Local de Elementos (2026-11-06)

- O usuário confirmou que a Etapa 4A.2 foi concluída e aprovada no Linux Mint. O histórico de smoke bloqueado abaixo registra o ambiente anterior; esta confirmação não altera os resultados históricos.
- Inspeção feita na branch `feat/biblioteca-local`, HEAD `72de709`; a árvore estava limpa antes da documentação. `main` não foi modificada.
- Revisados AGENTS, README, decisões 0001–0010, modelos V3, contratos/preload IPC, TemplateStorage, resolução de recursos, editor, renderização e testes de segurança/asset/persistência.
- Proposta registrada em [decisão 0011](decisions/0011-biblioteca-local-de-elementos.md): índice JSON atômico em `inlote-data/library`, binários imutáveis por assetId em `inlote-data/assets`, thumbnails derivadas e descartáveis, sem SQLite na primeira versão. V3 permanece sem alteração; nome/pasta não são referências do documento.
- A exclusão proposta remove somente a entrada do catálogo e conserva os bytes; renomear/mover altera somente o índice. Favoritos/tags, substituição no mesmo ID, coleta de binários e portabilidade de pacotes ficam posteriores.
- Incrementos propostos: B1 domínio/persistência/contratos; B2 biblioteca visual; B3 integração ao editor; B4 estabilização. A decisão descreve critérios, dependências, riscos, segurança e testes por incremento.
- README atualizado para refletir a confirmação do usuário e apontar o plano. Nenhum código, IPC, dependência, dado local ou schema foi alterado. Não foram executados testes/build porque a mudança nesta execução é somente documentação; `git diff --check` é a verificação documental prevista.
- **Não implementado:** Biblioteca Local, importação JPEG, índice, miniaturas, busca ou novos canais IPC. A execução encerra-se no planejamento; implementação requer autorização separada.

---

## Biblioteca Local — Incremento B1 (2026-11-06)

### Escopo e implementação

- Implementado somente B1 na branch `feat/biblioteca-local`; `main` não foi alterada. A árvore estava limpa no começo do trabalho, no commit-base `f3792dc`. Não houve instalação/atualização de dependências, commit ou merge.
- `LibraryIndex` schemaVersion 1 é persistido como JSON em `inlote-data/library/index.json`, com `index.previous.json`. Pastas são lógicas, permitem 16 níveis e só são excluídas vazias. Nomes são validados/normalizados e IDs independentes dos nomes.
- A identidade da entrada `LibraryItem.id` é separada da identidade binária `assetId`. Entrada usa UUID; asset da biblioteca usa `img-<sha256>` para retry idempotente. Renomear/mover/excluir entrada não altera nem remove os bytes. Remoção é lógica; binários e miniaturas são preservados.
- PNG/JPEG são checados por assinatura, MIME, dimensões e limites; decodificação nativa ocorre no main. PNG antigo continua com manifesto schemaVersion 1. JPEG usa schemaVersion 2 e `original.jpg`. JSON V3 permanece inalterado e o caminho de template continua PNG-only; suporte de JPEG em template/renderização fica para B3.
- Miniatura PNG derivada (máx. 256×256 e 1 MiB) é criada pelo `nativeImage` no main, em cache gerenciado. Ausência/invalidade permite reconstrução do original. Erro recuperável da miniatura não invalida o original importado.
- Operações de índice são serializadas na instância e a publicação compara SHA-256 para detectar mudança concorrente. Arquivo temporário exclusivo, `fsync`, rename e `fsync` do diretório. Índice inválido bloqueia mutações até confirmação explícita. Índices corrompidos atual/anterior são preservados em arquivos de recuperação por hash; importação interrompida entre asset e índice deixa asset recuperável e retry reutiliza seu ID.
- IPC adiciona métodos explícitos e Zod em renderer/preload/main para pastas, listagem/paginação, importação unitária, renomear/mover/remover item, resolver imagem/miniatura, contagem de uso e confirmar recuperação. Não há paths na API, filesystem no renderer ou mudança de sandbox/contextIsolation.
- `scripts/library-smoke.mjs` está ligado ao smoke global e cobre PNG/JPEG, duplicata, recuperação de imagem/miniatura, catálogo e preservação dos binários após remoção, em perfil de usuário isolado.

### Verificações reais

- Testes focados de biblioteca, contratos, TemplateStorage, main e preload: **52 aprovados** após os últimos casos de profundidade e preservação de backup corrompido.
- `npm run check`: **aprovado**; TypeScript, 177 testes em 21 arquivos, build Vite, verificação de licenças de fontes e compilação Electron.
- `npm audit`: zero vulnerabilidades.
- `git diff --check`, `node --check scripts/smoke.mjs` e `node --check scripts/library-smoke.mjs`: aprovados.
- `npm run test:smoke`: build aprovado, mas o Electron não iniciou no host isolado (`Process failed to launch!`). Tentativa final após as mudanças: `test-results/inlote-smoke-sDe2KZ`; o perfil foi criado, mas não houve cenário IPC/gráfico nem artefatos de cenário. Nenhuma proteção foi desabilitada. O smoke real continua pendente no terminal gráfico Linux Mint.
- Os testes de storage usam diretórios `mkdtemp` em `/tmp`; os testes IPC verificam contratos/preload/main. Não foi acessado `userData` real. O smoke não chegou a abrir janela; o diretório de evidências da tentativa não continha artefatos de cenário.

### Limites conhecidos e próximo passo

- B1 oferece importação de uma imagem por chamada; importação múltipla com progresso/cancelamento pertence à interface B2.
- A biblioteca não tem UI, navegação de pastas no aplicativo nem inserção no canvas. JPEG pode ser consultado via API B1, mas não usado como asset de template até B3 adaptar renderer e persistência de documentos, sem reinterpretar V3.
- Resta executar `npm run test:smoke` em uma sessão gráfica Linux Mint e inspecionar a evidência isolada. Próximo incremento autorizado separadamente: B2 (interface); B3/B4 e lote continuam fora de escopo.

### Correção do smoke — revisão do documento (2026-11-06)

- O usuário validou pan e zoom ancorado no Linux Mint, mas o smoke lançou `ReferenceError` ao verificar a revisão: `revisionBeforePan` era usado fora de qualquer declaração. A única variável existente, `revisionBefore`, era local a `panWithSpace` e não abrangia a sequência completa.
- `scripts/editor-smoke.mjs` agora captura `revisionBeforePan` após a ativação do Feed e imediatamente antes do primeiro gesto de pan. A asserção posterior continua comparando a revisão corrente com essa baseline, cobrindo pan e zoom sem enfraquecer o teste. As asserções por gesto de pan continuam verificando suas revisões locais.
- A verificação JS foi incorporada ao `npm run typecheck` com `tsc --allowJs --checkJs ... scripts/editor-smoke.mjs`; antes da correção ela reproduzia `TS2304: Cannot find name 'revisionBeforePan'`. Isso também verifica referências indefinidas nos cenários seguintes do mesmo script. `node --check scripts/editor-smoke.mjs` passou.
- Testes direcionados `tests/main.test.ts`, `tests/preload.test.ts`, `tests/library-contracts.test.ts`: **14 aprovados**. `npm run check`: **177 testes em 21 arquivos aprovados**, tipagem (incluindo smoke JS), build Vite e compilação Electron aprovados. `git diff --check`: aprovado.
- Smoke tentado novamente após a correção. Build aprovado; o Electron não iniciou no ambiente atual (`Process failed to launch!`). Perfil isolado: `test-results/inlote-smoke-XkTUrF`; nenhum cenário gráfico/IPC foi alcançado. Não houve alteração das proteções. O usuário já relatou validação gráfica anterior de pan/zoom, mas a execução completa após essa correção ainda precisa ser repetida no terminal gráfico Linux Mint.

### Auditoria preventiva dos cenários smoke (2026-11-06)

- Auditoria cobriu `smoke.mjs` e todos os cenários chamados: renderização, editor, conteúdos vinculados, persistência e biblioteca. A verificação estática `checkJs` foi ampliada para os seis arquivos e inclui `src/shared/desktop.d.ts`; ela acusa referências globais indefinidas sem instalar dependências. A sintaxe Node foi verificada em todos.
- Corrigido em `editor-smoke.mjs`: a camada de imagem era buscada como “Imagem 1”, embora os nomes contem todos os elementos do documento. O teste agora identifica o único ID novo da lista antes/depois da importação e opera na linha correspondente. A baseline `revisionBeforePan` permanece capturada antes do primeiro gesto e sua comparação pós-zoom continua intacta.
- Corrigido em `persistence-smoke.mjs`: o seletor esperava um botão “Novo template”, mas o editor expõe “Novo”. As trocas de prancheta nos smokes de conteúdo vinculado e persistência agora aguardam `data-active=true` antes de consultar o inspector/exportar.
- Corrigido em `library-smoke.mjs`: a raiz criada era recuperada por `folders[0]`; agora o cenário procura a pasta pelo nome e confirma a existência do ID, sem depender da ordem de serialização do array.
- Corrigido em `smoke.mjs`: o observador de `pageerror` é registrado no evento de novas janelas e também varre páginas já abertas, evitando perder erros emitidos antes de `firstWindow()` retornar. As verificações de navegação agora aguardam os atributos acessíveis com `expect` retrying.
- No editor, a mesma mensagem de sucesso/erro era mostrada em dois `role=status` (feedback superior e aviso da viewport), produzindo texto duplicado e anúncio repetido por leitor de tela. O aviso da viewport agora fica vazio enquanto há feedback persistente/ação; o texto ao usuário continua no único feedback status. Os locators exatos de texto do smoke mantêm a verificação de unicidade.
- Conferido: geometria do pan usa um retângulo novo em cada gesto; o zoom registra clientX/clientY e o retângulo real recebido pelo evento. O cenário já desfoca controles antes de Espaço+arraste; a roda é enviada depois de posicionar o cursor sobre a viewport. Exportações aguardam feedback e/ou arquivo de destino único antes de ler bytes. A ordem do `smoke.mjs` é sequencial e explícita; o editor e o teste de conteúdos vinculados compartilham a sessão intencionalmente, persistência salva essa composição, e o catálogo da biblioteca permanece isolado e vazio até seu próprio cenário.
- Nenhum outro identificador indefinido foi detectado pelo `checkJs`. A limpeza de persistência remove somente `selected-original.png` temporário que o próprio cenário cria; o arquivo gerenciado é verificado após sua remoção. `library-smoke` remove logicamente itens apenas no perfil temporário e confere que os binários continuam lá. Nenhuma limpeza alcança dados reais.
- Validação nesta revisão: `node --check` nos seis scripts e o novo `npm run typecheck` abrangente passaram; o último `npm run check` passou com 177 testes em 21 arquivos e build. `git diff --check` passou. A tentativa de `npm run test:smoke` após as correções compila, mas Electron ainda falha antes de abrir janela (`Process failed to launch!`), perfil `test-results/inlote-smoke-JPWr22`. Não houve validação gráfica dos cenários nesta execução; startup, renderização, pan/zoom, vínculos, persistência e chamadas B1 ainda precisam completar no terminal gráfico Linux Mint.

### Smoke B1 — enquadramento após pan (2026-11-06)

- O perfil fornecido pelo usuário (`test-results/inlote-smoke-CulJbI`) comprova pan funcional: em 25% a câmera terminou em zoom 0.25/pan `(-44, -4)`; em 100% terminou em zoom 1/pan `(-739, -622)`. O segundo deslocamento moveu legitimamente o botão Feed para fora da viewport. A falha em `activate('feed')` era do cenário: ele tentava clicar no controle da prancheta sem restaurar o enquadramento. Não há evidência de defeito da navegação do aplicativo.
- `activate(format)` em `editor-smoke.mjs` agora clica no controle real **Enquadrar ambas**, exige que o botão da prancheta esteja totalmente dentro da viewport e então o ativa; depois confirma a seleção e a visibilidade novamente. Não usa `force`, não altera a câmera internamente e não remove verificações.
- `linked-content-smoke.mjs` e `persistence-smoke.mjs` aplicam a mesma preparação antes das trocas de prancheta/exportações, evitando depender do enquadramento deixado pelo cenário anterior. As caixas/locators de canvas são consultadas depois do enquadramento.
- `node --check` nos três scripts alterados passou. `npm run typecheck` (inclui todos os scripts smoke), `npm test -- tests/camera.test.ts tests/editor-smoke-geometry.test.ts tests/workspace-ui.test.ts` (**11 testes em 2 arquivos**) e `npm run check` (**177 testes em 21 arquivos, build aprovado**) passaram. `git diff --check` passou.
- O smoke foi tentado nesta execução; o build passou, mas o Electron não iniciou no ambiente do agente (`Process failed to launch!`). Perfil isolado: `test-results/inlote-smoke-REZZBW`; nenhum cenário gráfico foi alcançado. Não houve alteração do sandbox ou acesso a dados reais. A validação final ainda depende de executar `npm run test:smoke` no terminal gráfico Linux Mint e confirmar que o smoke passa do ponto de ativação Feed até o cenário da biblioteca.

### Smoke modular e redimensionamento a 30% (2026-11-06)

- `smoke.mjs` agora aceita `--scenario=editor|library|rendering|persistence|linked|all`. Inicialização, validação do `userData` efetivo e verificações de segurança são comuns. Cada execução cria seu próprio diretório `test-results/inlote-smoke-<cenário>-*`; os cenários isolados nunca compartilham perfil. A suíte completa conserva a ordem e a sessão integrada anterior. `linked`/`persistence` abrem o editor explicitamente como preparação. A compilação é feita uma vez pelo orquestrador antes de iniciar Electron; comandos npm independentes encaminham apenas o cenário.
- Comandos: `npm run test:smoke:editor`, `:library`, `:rendering`, `:persistence`, `:linked`; `npm run test:smoke` continua sendo a suíte completa. Todos mantêm sandbox ativo, confirmam o caminho canônico do perfil pelo `app.getPath('userData')`, preservam evidências e retornam falha quando qualquer verificação falha.
- Investigação da execução Linux Mint fornecida (`inlote-smoke-rxhvAY`): retângulo começou em `(180, 180)`, `320×220`, zoom efetivo `0,3`; a entrada de mouse foi `(618,488)` e terminou após `(36,24)` px de tela. A conversão nominal corresponde a `120×80` px do documento e a um retângulo final `440×300`. A largura observada `453,333…` junto de `x=166,666…` manteve a borda direita em `620`, mas deslocou a borda oposta em `-13,333…` px do documento (`-4` px de tela). A altura foi exatamente `300`, `y` permaneceu em `180`, e o pan/zoom não mudaram durante esse gesto.
- O smoke tinha o snap habilitado (padrão da interface) e a trajetória horizontal cruzava o centro vertical da prancheta (`x=540`), um alvo real de guia. Portanto, a medição não isolava o resize geométrico puro; o resultado isolado não basta para atribuir defeito ao Transformer ou para alterar a conversão de coordenadas. O caso de resize agora desativa e verifica explicitamente o snap antes do gesto, captura screenshot anterior e registra zoom, câmera, ponto de entrada/saída, retângulo do frame, delta convertido e alvo oposto esperado no JSON de evidências. As expectativas exatas `440×300` e posição fixa permanecem; nenhuma tolerância foi ampliada. A interação de snap durante redimensionamento segue pendente de validação gráfica separada caso a execução revele desvio sem ambiguidade.
- Verificações finais: `npm run typecheck`, `node --check` nos seis scripts e `git diff --check` aprovados; `npm test -- tests/camera.test.ts tests/alignment.test.ts tests/element-geometry.test.ts tests/editor-smoke-geometry.test.ts`: **20 testes aprovados**; `npm run check`: **177 testes em 21 arquivos, tipagem e build aprovados**. `npm run test:smoke:library` compilou e criou o perfil exclusivo `test-results/inlote-smoke-library-OsYCCW`, cujo `run.json` registra cenário e caminho solicitado. O Electron falhou antes da janela com `Process failed to launch!` (saída 1); o efetivo `userData` e o cenário B1 não puderam ser confirmados nesta máquina. Não se contornou sandbox. A validação do resize sem snap e o smoke gráfico da biblioteca permanecem pendentes no Linux Mint; B1 não está declarado concluído.

### Smoke B1 library e seletor de camada do editor (2026-11-06)

- O usuário confirmou que `npm run test:smoke:library` passou no Linux Mint (`Smoke OK: inicialização/segurança + library.`), cobrindo PNG/JPEG, IPC, IDs estáveis e preservação dos binários. Esse resultado de runtime complementa, mas não substitui, os resultados locais descritos acima.
- A execução posterior de `npm run test:smoke:editor` encontrou seletor Playwright ambíguo. Cada `data-element-id` existe na linha `div[role=listitem]` e no botão de seleção filho. A asserção `aria-pressed` pertence ao botão; agora o localizador usa `button[data-element-id=...]`. A origem de drag-and-drop usa a referência de linha `imageRow` já definida, e o destino também é localizado por `role=listitem`, evitando a mesma ambiguidade.
- Os seletores do mesmo fluxo que verificam ordem continuam apontando para `role=listitem`; contagens e cliques de seleção especificam `button[data-element-id]`. Os controles de visibilidade/bloqueio permanecem localizados dentro da linha. Nenhuma asserção foi removida ou relaxada e nenhum `force` foi adicionado.
- A validação do editor ainda está pendente: executar `npm run test:smoke:editor` no Linux Mint para confirmar essa correção e continuar pelos cenários seguintes. Nesta correção, `npm run check` passou (177 testes/21 arquivos e build); `node --check scripts/editor-smoke.mjs` e `git diff --check` passaram. Não foi necessário adicionar teste textual do seletor: a própria asserção existente do smoke agora localiza o botão específico e funciona como regressão de runtime, sem reduzir cobertura.

### Smoke do editor — ordenação por arrastar camada (2026-11-06)

- No perfil informado (`test-results/inlote-smoke-editor-B4WWnw`), a captura de falha mostra as linhas depois do gesto como `Texto 2`, `Retângulo 1`, `Imagem 3`. A asserção antiga esperava `Retângulo 1` na primeira linha ao arrastar `Imagem 3` sobre a linha inferior de `Retângulo 1`.
- O código confirma que o evento `dragstart` transfere o ID da linha de origem; o `drop` chama `reorderTo` com o índice correspondente à linha-alvo. O painel lista `board.elements` ao contrário para mostrar primeiro a frente; o Konva desenha `board.elements` na ordem original, de modo que a última instância é a frente. Assim, soltar a imagem na linha do retângulo move a imagem para aquela posição: a ordem exibida correta é `Texto 2`, `Retângulo 1`, `Imagem 3`. O alvo não é promovido ao topo. A imagem fica atrás do retângulo, compatível com o empilhamento renderizado. Não foi encontrado defeito na implementação funcional nem no mapeamento da lista.
- Corrigido o smoke, mantendo verificação estrita de ordem: captura e compara a lista completa antes/depois, confirma origem, passagem sobre o destino e ID transferido nos eventos HTML5 `dragstart`/`dragover`/`drop`, verifica que undo restaura e redo reaplica a ordem. Foi acrescentada uma leitura de pixel na sobreposição para comprovar que a ordem do painel corresponde ao render do Konva antes/depois de undo/redo. A expectativa anterior era incompatível com a semântica de arrastar a camada-fonte para a linha-alvo; a nova asserção codifica o comportamento definido pelo handler e pela composição visual.
- A validação gráfica desta correção continua pendente no Linux Mint: executar `npm run test:smoke:editor`. A evidência anterior termina nesse cenário; os testes que vêm depois ainda devem ser observados nessa execução.
- Verificações locais: `npm run check` aprovado (177 testes em 21 arquivos, tipagem e build); `node --check scripts/editor-smoke.mjs` e `git diff --check` aprovados. O runtime do editor não foi executado nesta sessão.

### Encerramento de validação B1 (2026-11-06)

- O usuário confirmou no Linux Mint: `npm run test:smoke:library` — **Smoke OK: inicialização/segurança + library**; `npm run test:smoke:editor` — **Smoke OK**; `npm run check` — **177 testes aprovados em 21 arquivos**, além do build. O B1 está encerrado quanto aos critérios específicos de runtime da biblioteca.
- Essa aprovação posterior supersede as pendências históricas registradas nas seções anteriores sobre os smokes isolados `library` e `editor`. Os commits B1 e de estabilização do smoke serão registrados na branch `feat/biblioteca-local`.
- A suíte completa `npm run test:smoke` não foi executada como uma única sequência nesta validação. Também não há confirmação de execução, nesta validação de encerramento, dos cenários isolados `npm run test:smoke:rendering`, `npm run test:smoke:persistence` e `npm run test:smoke:linked`; eles permanecem como cobertura gráfica a executar antes de considerar toda a suíte smoke validada. Não bloqueiam o encerramento específico de B1 informado pelo usuário.
- Não houve instalação de dependências, alteração de `main`, merge ou push. B2 não foi iniciado.

### Auditoria final dos seletores smoke (2026-11-06)

- O smoke completo executado pelo usuário passou por build/TypeScript, renderização Feed/Story e cenário completo do editor; o smoke isolado da biblioteca B1 também havia passado. A execução completa parou ao iniciar `linked`, pois `selectedId()` consultava `[aria-pressed="true"]` em toda a lista: esse estado também pertence aos controles de visibilidade, produzindo cinco correspondências.
- `linked-content-smoke.mjs` agora limita seleção a `button[data-element-id][aria-pressed="true"]` e exige exatamente uma camada selecionada com ID. Cliques por elemento/conteúdo usam o botão de seleção específico, verificam unicidade e confirmam o estado selecionado. A confirmação de exportação também exige uma única mensagem.
- `persistence-smoke.mjs` não usa mais `.last()` para identificar o retângulo e o texto adicionados. Captura os IDs existentes antes de cada ação e exige que exatamente uma nova camada tenha surgido; depois localiza pelo ID estável. Abertura do cartão e botão do template são contados antes do clique; a mensagem de exportação deve ser única.
- `library-smoke.mjs` não usa seletor Playwright. Consultas de pasta agora verificam que nome raiz e relação pai/filho identificam exatamente um registro. A lista de recursos continua validada por contagem antes de ler o item; fixture e diretório `userData` pertencem exclusivamente à execução isolada.
- `smoke.mjs` agora usa nomes exatos para os títulos iniciais e para o botão de navegação “Sobre”, e confirma que há uma única barra lateral. A suíte completa mantém a ordem sequencial e perfil exclusivo por execução. `linked` usa o documento criado pelo cenário editor apenas na execução completa; em execução isolada, inicia com perfil novo e cria suas próprias instâncias. `persistence` captura o conjunto de camadas presente no início da criação e seleciona apenas os novos IDs, portanto tolera a composição anterior sem depender da ordem. `library` não depende de estado de template/editor e começa com índice próprio vazio.
- O audit encontrou `.last()` no smoke de persistência e o seletor global `[aria-pressed]` em `linked`; ambos foram removidos. Os demais seletores de camadas examinados são limitados a botões de seleção ou linhas `role=listitem`; nenhum `.first()`, `.nth()` ou `force` foi introduzido nesta alteração. Nenhuma asserção funcional foi removida ou relaxada.
- **Validação desta correção:** `npm run check` passou, com TypeScript incluindo os seis scripts smoke, **177 testes em 21 arquivos** e build renderer/Electron aprovados. `node --check` passou para `smoke.mjs`, `rendering-smoke.mjs`, `editor-smoke.mjs`, `linked-content-smoke.mjs`, `persistence-smoke.mjs` e `library-smoke.mjs`; `git diff --check` passou. `npm run test:smoke:linked` construiu corretamente, mas o Electron falhou antes de abrir a janela neste ambiente (`Process failed to launch!`, Node 22.23.4); perfil isolado preservado em `test-results/inlote-smoke-linked-nztovw`. Nenhuma verificação gráfica de linked foi alcançada nesta execução e o sandbox não foi desabilitado.
- A suíte completa continua sem validação gráfica posterior à correção. No terminal gráfico Linux Mint, executar `npm run test:smoke:linked`, `npm run test:smoke:persistence` e `npm run test:smoke`; o comando `npm run test:smoke:library` permanece coberto pela aprovação gráfica B1 informada anteriormente. Não declarar a suíte smoke completa aprovada até que a execução completa termine com sucesso.

### Smoke de persistência — nome do botão Salvar (2026-11-06)

- O perfil Linux Mint fornecido (`inlote-smoke-persistence-YqOZit`) mostra que o fluxo chegou ao editor: a tela de falha exibe navegação Editor visual ativa, nome “Template smoke 4A”, camadas criadas e o grupo Documento. O `failure.json` não contém erros de página; a falha ocorreu no primeiro clique de salvamento.
- A interface real em `Editor.tsx` coloca o botão dentro do grupo acessível `Documento` e seu nome é “Salvar”. `persistence-smoke.mjs` procurava “Salvar template”, nome antigo, causando timeout de seletor; não era falha de navegação, renderização assíncrona ou persistência.
- O smoke agora localiza o grupo Documento e o botão com nome exato “Salvar”, exige unicidade antes de cada uma das duas gravações e preserva as verificações de indicador limpo, listagem, cópia, reabertura V3, igualdade dos documentos e PNGs Feed/Story antes/depois. Os controles restantes foram comparados com a interface atual: “Salvar como cópia”, “Novo”, “Meus templates”, enquadramento, exportação, nome do template e abertura do cartão coincidem; a abertura do cartão já exige unicidade.
- `npm run check`: aprovado, **177 testes em 21 arquivos**, TypeScript (incluindo scripts), build Vite, auditoria das fontes e compilação Electron. `node --check scripts/persistence-smoke.mjs` e `git diff --check` passaram.
- `npm run test:smoke:persistence` foi tentado após a correção: o build passou, mas Electron falhou antes da janela neste ambiente (`Process failed to launch!`). Perfil isolado preservado em `test-results/inlote-smoke-persistence-xB4FGD`; nenhum teste de salvamento foi alcançado nesta tentativa. A validação gráfica da correção permanece pendente no terminal gráfico Linux Mint.

### Smoke de persistência — feedback e validação da exportação PNG (2026-11-06)

- Investigação do perfil Linux Mint `inlote-smoke-persistence-rtdXzM`: a exportação Feed havia escrito `persisted-before-feed.png` (53.210 bytes), com assinatura PNG válida e dimensões 1080×1440. `userData-evidence.json` confirma que o Electron usou exatamente o perfil temporário solicitado; não houve erro de página.
- A interface mantém a mensagem de sessão (`Template salvo.`) separada da mensagem local do editor e renderiza `persistence.message || message`. A sessão não limpava o aviso ao iniciar exportação, por isso a mensagem anterior ocultava o sucesso (ou eventual erro) da exportação. O smoke aguardava corretamente o texto de sucesso, mas não o encontrava. Não era falha de gravação do PNG.
- `Editor.tsx` agora limpa somente o feedback antigo da sessão quando uma exportação válida começa; o resultado da operação PNG (sucesso, cancelamento ou erro) passa a ser o feedback visível. A exportação e seus contratos IPC não foram alterados.
- `persistence-smoke.mjs` mantém a asserção de sucesso visível e, em seguida, valida que o arquivo foi produzido, possui assinatura PNG e dimensões exatas por prancheta. As comparações dos documentos e dos PNGs antes/depois da reabertura permanecem intactas.
- `npm run check`: aprovado — **177 testes em 21 arquivos**, TypeScript incluindo os smoke scripts, build Vite, verificação de fontes e compilação Electron. `node --check scripts/persistence-smoke.mjs` e `git diff --check` passaram.
- `npm run test:smoke:persistence` foi repetido após a correção: build e fontes passaram, mas Electron falhou antes da janela com `Process failed to launch!` (Node 22.23.4). Perfil isolado preservado em `test-results/inlote-smoke-persistence-AIu1bU`; nenhum cenário de persistência foi executado. A nova asserção do smoke atua como regressão: exige a mensagem única de exportação, lê o arquivo criado, confere a assinatura PNG e dimensões por formato e, depois de reabrir, mantém as comparações byte a byte Feed/Story. A validação gráfica da alteração continua pendente no Linux Mint.

### Estabilização estrutural da suíte smoke (2026-11-06)

- Auditoria dos seis cenários encontrou dependência em nomes de ações e mensagens de sucesso sujeitos a mudanças de apresentação; nomes gerados de camadas usados como identidade; seletores `aria-pressed` sem discriminar tipo de controle; alvos repetidos sem checagem sistemática de unicidade; e operações de exportação cuja confirmação dependia de feedback transitório. Os campos de propriedades permanecem por labels semânticos, pois isso também valida acessibilidade.
- Ações críticas agora têm `data-testid` orientados à função: navegação, salvar/cópia/novo, abrir template, exportações, viewport/prancheta, ferramentas, camadas, histórico e ações de camada. Roles, labels, nomes acessíveis e estados ARIA foram preservados. O smoke inicial verifica também o nome acessível e a navegação por teclado do menu recolhível.
- `scripts/smoke-helpers.mjs` centraliza alvo único, navegação, enquadramento/seleção de prancheta, IDs de camada, salvamento/abertura, exportação e captura de evidência. O editor captura IDs ao criar texto, retângulo e imagem; seletores de camada combinam tipo de controle e ID. A biblioteca continua validando IPC e resultados persistidos sem acoplar-se ao DOM.
- Exportação expõe estado semântico e identificador crescente de operação (`pending/success/cancelled/error`). O helper exige nova operação e sucesso, confirma que o destino de evidência está livre, lê o arquivo produzido e valida assinatura PNG e dimensões. Comparações existentes de pixels, bytes e documentos reabertos foram mantidas. Mensagens visíveis não são o único indicador funcional; contratos IPC não mudaram.
- Adicionados testes do leitor de cabeçalho PNG para ambos os formatos, assinatura inválida e cabeçalho truncado. `checkJs` inclui o helper comum. Nenhuma dependência foi adicionada.
- **Validação gráfica pendente:** executar uma única vez `npm run test:smoke` no terminal gráfico Linux Mint após a revisão. O Electron já falhou antes da janela no ambiente isolado Codex (`Process failed to launch!`); não repetir tentativas aqui nem contornar o sandbox.

### Correção pontual do smoke de navegação e proteção visual (2026-11-06)

- A navegação recolhível marca o elemento `<nav>` com o atributo booleano `inert`. Chromium expõe o estado DOM como propriedade `inert` (o atributo serializado pode ser `inert=""`), portanto o smoke agora verifica `navigation.inert === true` após recolher e `false` após expandir. Também confirma `aria-expanded` nos dois estados; não compara a string do atributo booleano.
- A inspeção de diferenças identificou uma linha indevida em `importImage` que marcava o status de exportação como “Exportando PNG…” e avançava o ID da operação. Removida; importar limpa feedback antigo, sem simular uma exportação.
- Os novos estados de exportação agora não ocupam espaço quando `idle`; no editor reutilizam a apresentação de feedback existente e, na demonstração, o feedback voltou para o contêiner visual original. Nenhuma regra CSS foi alterada. Os `data-testid` não são usados por estilos e não mudam o DOM visual.
- Revisão estrutural: navegação, Home, toolbar/ferramentas do editor e elementos de prancheta mantêm classes, handlers, dimensões, estilos e hierarquia funcional; somente atributos de teste foram adicionados nesses controles. A verificação gráfica final segue pendente no Linux Mint; não houve nova tentativa de iniciar Electron neste ambiente isolado.

### Smoke completo — confirmação de Novo e diagnóstico de Story fora da viewport (2026-11-06)

- No perfil Linux Mint `test-results/inlote-smoke-all-95JTMX`, `failure.json` aponta a falha em `activateArtboard` ao validar o botão da prancheta Story. Não há `pageErrors`. A captura mostra o editor com conteúdo vinculado já criado no cenário `linked`; o cenário chegou à edição antes da tentativa de selecionar Story.
- A confirmação aparece quando `Novo` é acionado com o documento anterior sujo. O helper já instalava um listener de diálogo e aceitava a confirmação quando `dirty-indicator` estava em `dirty`; em seguida aguardava o estado `new` e a lista de camadas vazia. Isso, junto ao conteúdo novo visível na captura posterior, demonstra que a troca do documento ocorreu e que o diálogo não bloqueou a navegação. O helper agora verifica explicitamente tipo e mensagem do diálogo, aceita pelo controle real e confirma estado `new`, zero camadas e Feed ativo antes de prosseguir.
- O aplicativo não apresenta evidência de crash: não há erro de página e `scripts/smoke.mjs` chama `application.close()` no `finally` depois de uma falha, explicando o encerramento observado.
- O perfil `test-results/inlote-smoke-all-7yWofn` mede depois do enquadramento: viewport `(428,225.4)` de `404×524`; prancheta Story `(638.1,355.3)` de `144.9×264.1`, totalmente dentro do viewport; botão de título `(638.1,356.3)` de somente `7.76×4.56 px`, também dentro dos retângulos medidos. O zoom da câmera era `0.1342`; a escala CSS aplicada ao mundo encolheu o botão HTML junto com a arte. O log de Playwright informa `intersectionRatio 0`, mas o perfil não guardou `IntersectionObserverEntry.intersectionRect/rootBounds` nem estilos/caixas dos ancestrais. Logo, a geometria gravada não prova um ancestral recortando-o e também não permite atribuir com certeza o zero a um defeito do IntersectionObserver.
- O controle testado era uma pequena ação HTML aninhada no mundo transformado. Em vez dele, `activateArtboard` agora verifica a área visível calculada da prancheta (interseção com viewport da janela e ancestrais que recortam) e usa o seletor Feed/Story em tamanho normal da barra fixa, com verificação de visibilidade, habilitação e clique real. A barra já aciona a seleção/centralização da prancheta. O antigo botão escalado no cabeçalho virou rótulo estático, eliminando um affordance de apenas 8×5 px; o título continua identificado pelo artigo e a seleção acessível permanece na barra fixa e por clique na prancheta.
- O smoke isolado anterior (`inlote-smoke-linked-hjRTV0`) não guardou as dimensões da janela, câmera ou retângulos do botão; não é possível provar por que sua sequência passou enquanto a suíte integrada falhou. Variação de estado/viewport é possível, mas não afirmada como causa. Os próximos diagnósticos de falha agora capturam `IntersectionObserverEntry`, retângulos e dimensões, transformações, overflow, visibilidade e clip-path dos ancestrais.
- Validação local da correção: testes direcionados de câmera/helpers passaram (12 testes); `npm run check` passou (TypeScript, 181 testes em 22 arquivos e build); `node --check` dos scripts alterados e `git diff --check` passaram. O smoke gráfico não foi executado neste ambiente.
- **Pendente no Linux Mint:** executar uma vez `npm run test:smoke`; confirmar Feed/Story pela barra fixa, a área visível de ambas as pranchetas e a continuação de todos os cenários. Se houver falha, usar a entrada IntersectionObserver e a cadeia de clipping incluídas no diagnóstico. Não se declara a validação gráfica concluída sem essa execução.

### Smoke integrado — altura do workspace e enquadramento Feed/Story (2026-11-06)

- Perfil `test-results/inlote-smoke-all-nkZjSP`: `.editor-layout` tinha Y=326,69, altura=421,31 e terminava em 748; `.editor-workspace` tinha a mesma origem mas altura=554, terminando em 880,69; `.editor-viewport` tinha 524 px e ultrapassava a região recortada em cerca de 133 px. O `IntersectionObserver` confirmou a perda: após enquadrar, a Story era cortada no limite inferior e sua razão visível era 0,9884.
- Causa: o grid editorial declarava colunas, mas deixava a única linha como `auto`. O track implícito tinha dimensionamento mínimo intrínseco e crescia conforme o conteúdo flexível do workspace, mesmo com a altura limitada de `.editor-grid`. `overflow:hidden` recortava o excesso; a câmera corretamente usava `clientHeight` da viewport, mas esse viewport estava maior que a região disponível.
- Correção CSS localizada: `.editor-grid.multi-editor-grid` agora declara `grid-template-rows: minmax(0, 1fr)`. O track passa a respeitar a altura flexível disponível e permite que `.editor-workspace` e a viewport encolham dentro do grid. Nenhuma fórmula da câmera, regra de pan/zoom, recorte do canvas ou dimensão real da arte foi alterada.
- A regressão geométrica do smoke agora exige que o workspace esteja dentro do layout, que a viewport esteja dentro do workspace e do layout, e que a viewport termine junto com o workspace. `activateArtboard` exige razão visível mínima de 99,9999% para a prancheta inteira depois de “Enquadrar ambas”; a tolerância cobre apenas arredondamento numérico.
- `npm run check` passou: TypeScript, 181 testes em 22 arquivos, build Vite, verificação das seis famílias/licenças de fontes e compilação Electron. Testes direcionados de câmera e helpers: 12 aprovados. `node --check scripts/smoke.mjs`, `node --check scripts/smoke-helpers.mjs` e `git diff --check` passaram. Electron não foi executado neste ambiente.
- **Validação gráfica pendente no Linux Mint:** executar `npm run test:smoke` e confirmar que os retângulos do layout ficam aninhados, Feed/Story ficam integralmente visíveis após enquadrar, menu aberto/recolhido mantém a geometria e os cenários de editor, linked, persistência e biblioteca continuam passando.

### Smoke do editor — clique em composição após zoom/pan (2026-11-06)

- No perfil `test-results/inlote-smoke-all-qQiGtL`, o clique que falhou era `composition-frame.click({position:{x:5,y:5}})`, executado depois de ativar Feed, definir zoom 30% e concluir pans. A viewport medida no mesmo perfil tinha aproximadamente 391 px de altura; a composição Feed a 30% tem 432 px de altura, portanto uma parte vertical fica legitimamente recortada. O ponto fixo de 5×5 px próximo ao canto superior não era garantidamente visível. Playwright precisou tentar revelar esse ponto e encontrou o aviso/editor-shell no hit-test; o screenshot coloca o aviso acima do viewport, sem evidência de que ele cubra a área útil do canvas. O perfil de falha não registrou os retângulos nem `elementFromPoint` daquela tentativa, então não atribuímos um defeito de overlay ao aplicativo.
- O cenário agora mede o retângulo do frame, viewport, aviso, editor e ancestrais com overflow de recorte; calcula a interseção realmente visível; consulta `document.elementFromPoint()` no centro dessa região e exige que o alvo esteja dentro da composição. Só então envia um clique real do mouse nesse ponto antes de prosseguir com a verificação de seleção e arraste. A câmera não é alterada pelo teste e não há `force` nem tolerância/timeout adicionais.
- `tests/smoke-helpers.test.ts` adiciona casos para interseção parcial e ausência de área visível. `npm run check` passou (183 testes em 22 arquivos, TypeScript e build); testes direcionados de câmera/helpers passaram (14 testes); `node --check scripts/editor-smoke.mjs`, `node --check scripts/smoke-helpers.mjs` e `git diff --check` passaram.
- **Validação gráfica pendente:** executar primeiro `npm run test:smoke:editor` no Linux Mint. Conferir `canvas-hit-evidence.json` para frame/viewport/notice/shell, zoom/pan, área visível e alvo retornado por `elementFromPoint`; confirmar que o clique limpa a seleção e o arraste/redimensionamento posteriores passam. Não executar a suíte completa como primeiro teste desta correção.

### Smoke do editor — dimensões do hit-test em janela Electron (2026-11-06)

- Perfil `test-results/inlote-smoke-editor-lxh41c`: o helper chegou ao ponto de validar `page.viewportSize()` e `layout.frame`. A própria avaliação anterior já exigia que `composition-frame` e `editor-viewport` fossem elementos HTML encontrados, e serializava seu `getBoundingClientRect()`; portanto a consulta do frame existia. A falha era a guarda combinada, não um seletor ausente. Em Electron com tamanho de janela nativo, Playwright pode devolver `null` em `page.viewportSize()` porque não há viewport emulada. O helper confundia esse caso com uma dimensão de composição ausente.
- Corrigido usando `window.innerWidth/innerHeight` obtidos na mesma avaliação DOM dos retângulos. São dimensões CSS da janela, coerentes com `getBoundingClientRect()`, `elementFromPoint()` e as coordenadas passadas ao mouse. Interseção com viewport, clips ancestrais e hit-test permanecem intactos; nenhuma câmera, CSS, componente ou contrato de aplicativo mudou.
- Validações: testes direcionados de geometria/câmera/helpers — 15 aprovados; `npm run check` — 184 testes em 22 arquivos, TypeScript e build aprovados; `node --check` dos scripts alterados e `git diff --check` aprovados. Electron não foi executado neste ambiente.
- **Próxima validação no Linux Mint:** somente `npm run test:smoke:editor`. Verificar `canvas-hit-evidence.json` com as dimensões de janela, frame, viewport, área visível e alvo de `elementFromPoint`, e confirmar o avanço até arraste e redimensionamento.
### Biblioteca Local B2 — interface visual (2026-11-06)

- Implementada a rota Biblioteca com navegação hierárquica e raiz virtual, breadcrumb, busca global, criação/renomeação/movimentação de pastas, importação sequencial múltipla PNG/JPEG, grade paginada e miniaturas carregadas sob demanda, seleção e metadados, renomeação/movimentação de itens e remoção lógica confirmada com contagem informativa de templates. Pastas com subpastas/itens são protegidas; falhas ficam visíveis e não desmontam a tela.
- A UI reutiliza os métodos nominados do preload B1. Nenhum contrato IPC, armazenamento, modelo V3 ou dependência mudou. O renderer recebe somente bytes de miniatura/arquivos escolhidos pelo usuário, nunca caminhos absolutos. Seleção não insere no editor (B3 permanece fora do escopo).
- `npm run check`: **186 testes em 23 arquivos aprovados**; typecheck (incluindo `checkJs` do novo script), build Vite, verificação de fontes e compilação Electron aprovados.
- Testes direcionados `tests/library-ui-model.test.ts`, `tests/library.test.ts`, `tests/library-contracts.test.ts`: **16 testes aprovados**. `node --check scripts/smoke.mjs`, `node --check scripts/library-ui-smoke.mjs` e `git diff --check`: aprovados.
- Novo cenário gráfico `npm run test:smoke:library:b2` foi preparado e executado uma vez. O build passou, o runner criou o perfil isolado `${PROJECT_ROOT}`, mas Electron terminou antes da janela com `Process failed to launch!` no ambiente isolado do Codex. Sandbox permaneceu ativo; nenhum cenário da UI foi observado graficamente nesta execução. O perfil/evidências foram preservados.
- **Validação pendente no terminal gráfico Linux Mint:** `npm run test:smoke:library:b2` (smoke com navegação, CRUD, PNG/JPEG, miniaturas, recarga da interface, remoção lógica e bytes preservados). Verificar também manualmente fechar e abrir o aplicativo para confirmar a organização entre sessões completas. O cenário B1 `npm run test:smoke:library` e a suíte integrada completa permanecem validações separadas.
- A etapa B2 está implementada, mas não deve ser marcada como graficamente validada até o smoke acima passar no Linux Mint. Inserção de imagens no canvas permanece para B3.
