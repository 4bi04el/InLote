# ADR 0006 — Template com duas pranchetas, fontes locais e campos de conteúdo

Data: 2026-11-06. Status: modelo, interface e testes implementados; binários de fontes aguardam autorização; smoke gráfico bloqueado no host do Codex. Não iniciar persistência ou lote.

## Documento canônico V2
Workspace usa schemaVersion=2, metadados/revisão do template, artboards.feed e artboards.story, e dynamicFields globais. Cada prancheta tem id/formato fixos, canvas próprio e array próprio de elementos. As dimensões continuam Feed 1080 × 1440 e Story 1080 × 1920. Não há operação de alternar formato no editor V2: ambos os canvases estão montados simultaneamente.

Seleção e zoom são mapas por prancheta em um estado de UI separado. O histórico é global e cronológico, com snapshots do template inteiro, para desfazer atomicamente alterações de conteúdo compartilhado. Edições de posição, tamanho, rotação, ordem ou exclusão afetam somente a prancheta indicada. Não existe espelhamento automático de geometria ou elementos.

Os comandos de elementos aprovados na Etapa 3 são reutilizados por uma projeção temporária de prancheta. O store antigo e seus testes permanecem como contratos V1/diagnóstico. O histórico canônico novo é somente o V2; o estado temporário dos comandos não é persistido.

## Conversão explícita
Template V1 continua válido como contrato legado de composição. migrateTemplateV1 valida a entrada e cria V2 sem alterar o arquivo de origem. ID do documento, IDs de elementos/campos, posições, dimensões e valores são preservados. O conteúdo antigo fica apenas na prancheta do formato original; a outra nasce vazia. Campos antigos recebem escopo exclusivo desse formato. Pesos normal/bold são convertidos para 400/700 e o estilo ausente vira normal; o nome de família não é substituído.

parseWorkspace/parseWorkspaceJson aceitam V2 ou chamam explicitamente a conversão de V1. Versões desconhecidas são rejeitadas. O codec JSON suporta V2 em memória; não foi criado salvar/reabrir em disco.

boardTemplate é um adaptador interno para o renderizador de uma composição. Seu formato de composição V1 não deve ser salvo como documento canônico novo. Exportar o template completo futuramente deve serializar o Workspace V2.

## Campos separados da representação
Cada campo tem id imutável, key editável/única, nome, dataType text/image, defaultValue, required e scope shared/feed/story. Texto admite maxLength positivo opcional, contado em pontos de código Unicode. O schema rejeita padrões que ultrapassem esse limite, IDs/chaves duplicados e vínculos com tipos/escopos incompatíveis.

Cada elemento de texto/imagem guarda apenas binding.fieldId/target junto às suas propriedades visuais. Dois elementos em pranchetas diferentes podem apontar para o mesmo campo shared e manter fontes, coordenadas e dimensões diferentes. Campos exclusivos não podem ser vinculados na outra prancheta.

Alterar conteúdo pelo painel de um elemento vinculado altera o valor padrão do campo. Editar propriedades visuais continua local. Desvincular congela o conteúdo atual no elemento e preserva a definição para reutilização; a identidade do campo não muda ao renomear ou desfazer/refazer. Formas geométricas são fixas, pois os tipos de dados desta etapa são somente texto/imagem.

O resolvedor aplica os padrões a uma cópia de cada composição, sem modificar a representação visual armazenada. Campos obrigatórios usados sem padrão bloqueiam a exportação da prancheta afetada. Imagens opcionais sem padrão ficam ausentes da composição resolvida. Não há CSV, linhas de dados ou geração em lote.

## Visualização
A área central contém dois cards lado a lado, com rolagem horizontal/vertical e controles de zoom por prancheta. ResizeObserver enquadra as pranchetas em modo automático; zoom manual de uma prancheta é preservado. Enquadrar ambas restaura ajuste automático nas duas. O tamanho mínimo de prévia é 10%; quando necessário, a rolagem continua disponível.

Clicar em uma prancheta ativa suas ferramentas/propriedades sem desmontar a outra. A seleção da outra é preservada. Campos com rascunho são confirmados antes de trocar a prancheta por pointer down, evitando perder edições ao mudar de contexto.

## Fontes
Catálogo: Inter, Manrope, DM Sans, Playfair Display, Cormorant Garamond e Lora. Pesos numéricos 100–900 no contrato visual (mais normal/bold para compatibilidade) e fontStyle normal/italic. A UI oferece somente os pesos/estilos publicados para a família. Manrope não recebe itálico sintético.

Fontsource-variable 5.3.0 foi verificado no repositório oficial, com OFL-1.1 nos seis pacotes. Instalação/download depende da autorização solicitada; nenhum binário foi incorporado ainda. A consulta ao registry npm falhou por ENOTFOUND, portanto a publicação/resolução no registro deverá ser confirmada após autorização. Ver docs/font-licenses.md.

A carga local está preparada para CSS normal/itálico e WOFF2 dos pacotes em node_modules. O build copia os arquivos LICENSE originais dos pacotes presentes para dist/licenses/fonts e registra versão/licença/ausência em manifest.json. Sem os pacotes, o build informa a ausência; isso não satisfaz a entrega da biblioteca offline.

A família armazenada usa o nome amigável; o adaptador de fonte resolve a família CSS Variable publicada pelo Fontsource. Fonte requerida deve retornar FontFaces carregadas da família, peso e estilo corretos. Ausência ou variação incompatível bloqueia a prévia/exportação, sem fallback silencioso. Somente os genéricos explícitos sans-serif/serif/monospace de documentos anteriores seguem suportados como tais; famílias antigas arbitrárias não são renomeadas silenciosamente.

## Segurança e diagnóstico
CSP e sandbox mantidos. O protocolo local ganhou somente MIME font/woff2, com a mesma restrição ao diretório dist; nenhum caminho livre, permissão ou canal IPC foi adicionado. savePng permanece inalterado.

A demonstração “Uma ideia, dois formatos” sai da navegação principal. O smoke a abre pelo evento interno inlote:diagnostic-render, que apenas muda a tela de diagnóstico. Não usar hash/URL nova, pois a origem e URL exata do remetente IPC devem permanecer as mesmas.

## Verificação
71 testes aprovados no check, mantendo os 52 anteriores. Novos casos: independência das pranchetas, seleção/zoom, histórico, migração/round-trip V2, padrões compartilhados/exclusivos, tipos/IDs/limites e contrato de fontes. Testes de FontFaceSet usam dublês; não comprovam arquivos WOFF2 instalados.

O smoke foi ampliado, preservando cenários anteriores de seleção/arraste/alças/propriedades/camadas/histórico/exportação. Acrescenta pranchetas simultâneas, carregamento real de seis famílias, itálico e pesos, campos compartilhados/exclusivos e screenshot das duas pranchetas. Neste host, o Electron não iniciou por EPERM de sandbox. A etapa continua pendente da autorização/incorporação das fontes e validação gráfica no Linux Mint.
