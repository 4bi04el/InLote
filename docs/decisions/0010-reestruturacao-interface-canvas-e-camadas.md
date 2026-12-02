# Decisão 0010 — Reestruturação da interface, canvas e camadas (4A.2)

## Estado e ponto de recuperação

Planejada em 2026-11-06; implementação autorizada nesta etapa. A 4A.1 foi declarada aprovada pelo usuário em ambiente gráfico.

O diretório contém uma pasta `.git` vazia, não um repositório: `git status`, consulta de branch, `git log` e `git rev-parse` falham; `git ls-files` informa zero arquivos. Não há branch/commit que possa servir de referência, então nenhum commit ou branch foi criado. Todos os arquivos existentes foram tratados como trabalho local a preservar.

Cópia de recuperação pré-implementação: `/tmp/inlote-4a1-recovery-20261106.tar.gz`. SHA-256: `256ee716cca5b4589cf016c6ca9aec6e20072ebb76974feef89bcf29faed4e4a`. A cópia contém fontes, documentação, artefatos dist e `test-results`; exclui somente `node_modules` (441 MiB, reconstruível pelo lockfile) e diretórios reservados vazios. Foi extraída em `/tmp/inlote-4a1-recovery-check` e comparada recursivamente com o workspace, sem diferenças fora das exclusões. Dados do Electron em `app.getPath('userData')`, imagens pessoais e configurações externas não foram acessados nem incluídos; continuam intactos.

## Estado e problemas observados

- A navegação global é uma coluna fixa de 232 px.
- O editor ocupa uma grelha estreita: ferramentas, camadas e alinhamento compartilham a lateral esquerda; propriedades ficam à direita.
- A barra do editor separa título, persistência, histórico, seleção de prancheta, zoom por prancheta e exportação em linhas diferentes.
- Feed e Story são dois cartões independentes dentro de um strip que depende de scroll; cada composição tem zoom próprio. Não há pan, zoom ancorado no cursor nem câmera compartilhada.
- A lista mostra frente para trás (`elements.reverse()`), mas a ordem canônica/renderização está de trás para frente. Só há comandos de subir/descer; não há painel próprio, drag-and-drop, botão rápido de visibilidade ou bloqueio na lista.
- Elementos ocultos continuam no documento e são filtrados pela projeção/renderização. Bloqueados continuam selecionáveis para inspeção, mas não arrastáveis/redimensionáveis; o Transformer os exclui.
- O inspetor contextual já possui todas as propriedades, mas apresenta campos em sequência sem grupos visuais.

## Decisão

Reorganizar a tela em navegação recolhível, barra superior agrupada, ferramentas à esquerda, área de trabalho central e dock direito com camadas e propriedades. A navegação mantém as rotas existentes e controle acessível por teclado.

Um único viewport terá uma superfície contínua de coordenadas de UI. Os artboards ocupam posições de apresentação fixas: Feed em `(0, 48)` e Story em `(1200, 48)`; essa disposição não é dado do template. Uma câmera `panX/panY/zoom`, mantida exclusivamente em Zustand de UI, transforma o contêiner DOM da superfície. Zoom ancorado usa `pan' = cursor - (cursor - pan) * zoom'/zoom`. Enquadramento calcula escala por limites e dimensões do viewport; redimensionamentos não reajustam automaticamente uma câmera já manipulada.

Konva continua usando dimensões lógicas nativas por prancheta. Os canvas são apenas descendentes visuais da superfície transformada por CSS; eventos Konva convertem o bounding rect transformado para coordenadas locais. O snap recebe a escala atual da câmera para manter o limiar de 6 px de tela. Exportação continua chamando `toCanvas` na camada lógica de conteúdo, sem exportar a superfície, câmera, guias, seleção ou controles.

O painel de camadas exibe primeiro o elemento frontal. Drag-and-drop nativo move a instância na lista visual; a ação converte explicitamente entre a lista frontal-para-trás e o array canônico traseiro-para-frente e gera um commit V3. Não é adicionada biblioteca. Operações sem mudança não criam revisão ou snapshot. Botões separados alternam `visible` e `locked`: visibilidade e reordenação são permitidas mesmo para item bloqueado. A política de bloqueio permite selecionar via canvas/camada para inspecionar/desbloquear; impede transformações e edição de propriedades até o desbloqueio. Camadas ocultas continuam no documento e não recebem eventos no canvas; podem ser reativadas pelo painel.

Não há mudança no documento V3, contratos IPC, persistência em disco ou dimensões. Câmera, painéis, modo de navegação temporário e seleção não entram no dirty, no histórico ou em PNG.

## Incrementos e aceitação

1. **A — Estrutura:** menu lateral expansível/recolhível com rótulos acessíveis e seção atual; toolbar compacta em grupos de documento, histórico, zoom e exportação; ferramentas agrupadas; camadas separadas; inspetor em seções contextualizadas. Todas as ações existentes mantêm os mesmos handlers/semântica.
2. **B — Canvas livre:** duas pranchetas no mesmo plano, pan com Espaço+arraste, cursor de mão, Ctrl+roda ancorada no ponteiro, controles de zoom/100%, enquadramento de ambas/ativa, limites 10–200%. Perda de foco solta Espaço/captura. O resize do window não move a câmera depois do enquadramento inicial. Testar hit-testing, drag/resize, guias/snap e exportação nas coordenadas originais.
3. **C — Camadas:** drag-and-drop dentro da prancheta ativa, visibilidade, bloqueio rápido e seleção bidirecional. Uma ordem sem mudança não cria snapshot. Undo/redo e JSON reaberto devem preservar ordem/visibilidade/bloqueio.
4. **D — Estabilização:** automação de UI/câmera, regressões de domínio/persistência/exportação, documentação, `check`, `audit`, smoke e validação gráfica se o ambiente iniciar Electron.

Critérios: navegação acessível e reversível; ambas as pranchetas navegáveis por câmera compartilhada; zoom/pan sem mudança de JSON/dirty/histórico; alinhamento/snap mantêm tolerância visual; export PNG continua exatamente Feed 1080×1440/Story 1080×1920 e ignora a câmera; seleção e operações são sempre confinadas à prancheta ativa; camada superior é a primeira/frente; ocultação omite preview/PNG; bloqueio impede mutação no canvas; persistência V3 e migrações existentes permanecem iguais.

## Plano de testes e riscos

- Unidade: zoom ancorado e inversão tela↔mundo; limites e enquadramento; estado de câmera puro de documento; reorder e no-op; visibilidade/bloqueio com histórico; conversão visual/canônica da ordem.
- UI smoke: abrir/fechar navegação por botão e teclado; toolbar; pan e perda de foco; Ctrl+wheel com ponto sob o cursor preservado; controles e enquadramento; seleção/arraste/resize/guias/snap após pan/zoom; arrastar camadas; ocultar/mostrar e bloquear/desbloquear; ativações sem cruzar pranchetas.
- Persistência/exportação: salvar/reabrir confirma geometria/ordem/visibilidade/lock; PNG nos formatos mantém pixels/dimensões e respeita visibilidade, apesar de câmera, seleção, guias e painéis.
- Risco principal: transformações CSS aninhadas alterarem conversão de ponteiro/Transformer. Manter coordenadas lógicas no Stage, câmera apenas no wrapper, teste gráfico em zoom 25–200%, rotação e offsets.
- Risco de exportação: `toCanvas` não deve receber transformações visuais; camada/Stage continuam dimensionados nativamente e o teste verifica pixels após pan/zoom.
- Risco de ordem: UI é inversa ao array V3; funções de movimentação testam fronteiras, direção e no-op e round-trip de JSON.
- Risco de layout/acessibilidade: painel pode comprimir o viewport; usar colunas flexíveis, scroll só nos docks, controles rotulados e foco visível; smoke em tamanho reduzido.
- Risco de conteúdo pessoal: nunca limpar/copiar/migrar `userData` real; persistência smoke mantém perfil isolado.

## Reversão

Não usar Git enquanto `.git` continuar ausente/inválido. Antes de qualquer alteração incremental relevante, manter a cópia inicial íntegra. Para reverter, parar o app, preservar qualquer artefato posterior e extrair a cópia para uma pasta de recuperação separada para comparação; só substituir manualmente após revisão, sem comandos destrutivos. Não sobrescrever os dados externos de `userData`.

## Limites e planejamento posterior

4A.2 não inclui pastas/favoritos/busca/SQLite, lote, atalhos avançados, menus contextuais ou painéis redimensionáveis. Registrar 4A.3 para esses refinamentos. Etapas futuras de Biblioteca Local e produção em lote continuam planejadas, não implementadas.
