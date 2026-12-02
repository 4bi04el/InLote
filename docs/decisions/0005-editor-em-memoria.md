# ADR 0005 — Editor visual em memória

Data: 2026-11-06. Status: implementado, tipagem/testes/build aprovados; smoke gráfico pendente no ambiente do Codex. Etapa 2 confirmada como validada pelo usuário no Linux Mint.

## Estado e histórico
O documento usa os mesmos contratos Template/VisualElement e schemaVersion=1. Zustand mantém dois estados separados:
- document-store: documento e snapshots past/future, ações validadas e dirty.
- ui-store: ID selecionado, zoom e manifesto de recursos da sessão.

Não existem objetos Konva, nós DOM ou bitmaps dentro do documento. Selecionar e alterar zoom não geram histórico nem sujam o documento. Campos numéricos/textuais são confirmados ao sair do campo; arraste e transformação geram um único commit ao terminar o gesto. Cores e famílias de fonte também são confirmadas ao sair do campo; selects aplicam imediatamente.

Cada commit passa por Zod, atualiza revisão/data e conserva os IDs existentes. Duplicação cria apenas um ID novo para o elemento e preserva eventuais vínculos dinâmicos. Não é possível editar IDs/tipo/vínculos pelo patch de propriedades. Elementos bloqueados podem ser selecionados/desbloqueados, mas não alterados, duplicados, removidos ou reordenados diretamente.

O histórico conserva os últimos 100 commits. Undo restaura snapshots com seus IDs e revisões, sem gerar novos IDs; nova edição descarta redo. Dirty compara o documento com o estado inicial da sessão. Exportar PNG não equivale a salvar um template e não limpa dirty. Navegar para outra tela preserva a sessão em memória; fechar/recarregar o aplicativo perde a sessão.

## Geometria
A origem é o canto superior esquerdo, com rotação ao redor dessa origem. Geometria pura calcula a caixa rotacionada e ajusta tamanho/posição para caber nas dimensões conhecidas. O zoom não entra nesses cálculos. Na redução do formato, todos os elementos são ajustados aos novos limites, inclusive bloqueados, por ser uma operação global do documento; isso pode ser desfeito. Redimensionamento preserva fonte do texto (ajusta a caixa); políticas de texto do renderizador continuam válidas.

A intenção mínima de tamanho é 16 px; ao ajustar elementos muito grandes/rotacionados ao canvas, prevalece a contenção do conjunto. Reflexões por escala negativa ficam desabilitadas no Transformer.

## Um renderizador
CompositionCanvas recebe opcionalmente CanvasInteraction com seleção e callbacks de geometria. A mesma função Composition desenha elementos tanto em modo estático quanto editável. Groups com IDs estáveis permitem seleção/arraste. Ao terminar uma transformação, escala transitória Konva é convertida em largura/altura do documento e normalizada para 1.

A camada de conteúdo é separada da camada de Transformer. A exportação usa exclusivamente contentLayer.toCanvas em 1080 × 1440 ou 1080 × 1920, pixelRatio=1. Nunca ocultar temporariamente alças para capturar o Stage inteiro, nem duplicar a composição em outro motor. A camada de interação não é exportada.

Preparação de recursos é identificada por fontes/conteúdo textual/imagens e manifesto. Posição, cor e dimensões não provocam novo download/decodificação. Medição de texto é recalculada com o documento; exportação só é liberada quando recursos e layout estão válidos.

## Imagens escolhidas pelo usuário
File input recebe um PNG escolhido explicitamente, sem caminhos ou acesso Node. O renderer verifica cabeçalho/tamanho, limita arquivo a 20 MiB, lado a 8192 px e orçamento decodificado total a 128 MiB. createImageBitmap faz a decodificação real; o manifesto da sessão guarda o bitmap e o documento guarda somente seu ID.

Não usar file:, blob:, data: ou URLs externas para os novos recursos. Bitmaps não precisam de mudança em CSP ou protocolo. Os assets empacotados da Etapa 2 continuam restritos à origem local. Recursos importados permanecem vivos até fechar/recarregar a aplicação, para manter undo/redo; excluir um elemento não libera esse orçamento imediatamente. A etapa de persistência deverá definir armazenamento, recuperação e coleta de recursos sem referências.

## Interface e limites
Editor com ferramentas/camadas à esquerda, canvas central e propriedades à direita. Texto é editado no painel. Fontes são famílias disponíveis no sistema, sujeitas ao fallback do Chromium se ausentes. PNG é o formato de imagem aceito nesta etapa. Seleção simples; sem agrupamento, seleção múltipla, snapping ou edição inline. Não há salvar/reabrir documentos, CSV, lote ou gerenciador de marcas.

Nenhuma dependência, canal IPC, preload ou configuração de segurança Electron foi alterada. A exportação reutiliza savePng aprovado na Etapa 2.

## Verificação
52 testes cobrem os 33 casos anteriores e operações do editor, geometria/IDs, seleção/zoom independentes, undo/redo e recursos em memória. O smoke mantém as etapas anteriores e acrescenta mouse real para seleção/arraste/alça, edição de propriedades, imagem via File API, bloqueio, camadas, duplicação/exclusão, histórico e exportação após edição. Deve comparar todos os pixels com a camada de conteúdo e preservar a seleção ativa, provando que controles não entram no PNG.

No ambiente isolado, o smoke não abriu o Electron por EPERM de sandbox do host. Executar no terminal gráfico do Linux Mint, sem bypass: npm run test:smoke. Evidências previstas: editor-interface.png, quatro editor-*.png e editor-evidence.json em uma pasta nova test-results/inlote-smoke-*.
