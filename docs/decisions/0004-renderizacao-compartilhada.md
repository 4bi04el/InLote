# ADR 0004 — Renderização compartilhada e PNG individual

Data: 2026-11-06. Status: código implementado; validação integrada pendente da instalação das dependências aprovadas.

## Decisão
Usar Konva 10.9.0 e react-konva 19.2.6, mantendo React/React DOM 19.2.9, Electron 45.2.3 e os modelos de documento existentes. A combinação satisfaz os peer dependencies publicados para react-konva 19.2.6. O usuário autorizou esses pacotes e esbuild 0.28.1. A instalação no ambiente falhou por DNS; as versões estão declaradas em package.json, sem simular um lockfile resolvido.

## Composição única
`CompositionCanvas` recebe um Template já validável, um manifesto controlado de imagens e zoom. A composição de nodes Konva é única para apresentação e PNG. Mantém posições, medidas e transformações nos pixels originais do documento. A ordem dos elementos determina camadas; invisíveis não são desenhados. Não há seleção, arraste, resize, handles ou editor nesta etapa.

O Stage tem 1080 × 1440 ou 1080 × 1920 e pixelRatio=1, inclusive em telas HiDPI. O zoom utiliza transformação CSS em um contêiner externo, com espaço de layout correspondente. O snapshot é feito pelo próprio Stage com recorte nativo e pixelRatio=1; elementos DOM como botões, feedback e navegação não entram no PNG. Não capturar screenshots da interface para exportar.

Textos usam fonte, peso, cor, tamanho, alinhamento e entrelinha do documento. wrap mantém tamanho com quebra na caixa; shrink reduz até o mínimo e rejeita se não couber; error rejeita transbordamento. Fontes nesta etapa são as disponíveis no sistema; não há gerenciador de fontes ou downloads. Retângulos e elipses respeitam preenchimento, contorno, rotação e opacidade. Elipses usam a mesma origem superior esquerda dos demais elementos.

Imagens têm ajuste proporcional contain ou cover, ponto focal e recorte pela caixa do elemento. Antes de liberar exportação, aguardar decode de todas as imagens visíveis e carregamento das fontes. Falhas são apresentadas e bloqueiam a exportação. Mudanças no template invalidam a preparação anterior. Uma imagem referenciada por vários elementos é decodificada uma vez por preparação.

## Recursos locais
A demo usa um PNG original do projeto (800 × 480), gerado proceduralmente, sem downloads, serviços ou licenças externas. O ID `demo-landscape` é resolvido por manifesto para um asset empacotado pelo Vite. Aceitar somente PNGs do mesmo protocolo/host, em /assets/ ou /src/assets/ no desenvolvimento; rejeitar URLs externas, file:, data: e blob:. O protocolo principal continua limitado ao build, com CSP e bloqueio de rede preservados. Não foi introduzido acesso a imagens arbitrárias do usuário; seleção/importação de recursos fica para etapa própria.

## Exportação segura
A API explícita `savePng({ format, png })` é adicionada ao preload; não existe canal genérico ou entrada de caminho. A validação ocorre no preload e no main. O main mantém as mesmas verificações de identidade do webContents, frame principal e URL exata, além de limitar exportações concorrentes.

Validar tipo binário, limite de 20 MiB, assinatura/IHDR, dimensões exatas e decodificação pelo nativeImage antes de solicitar destino. O usuário escolhe o arquivo pelo diálogo nativo. Usar escrita exclusiva wx, sem sobrescrever arquivos existentes. Cancelamento não grava nada. Mensagens de erro de escrita são sanitizadas. Não liberar downloads gerais nem alterar CSP, sandbox, webSecurity ou contextIsolation.

A permissão para escolher o destino é a própria ação de exportar; nenhum acesso irrestrito ao filesystem chega ao renderer. Nos testes integrados, substituir apenas o diálogo para apontar a uma pasta isolada do projeto. O handler, a renderização, o decoder e a escrita continuam reais.

## Dados dinâmicos futuros
A fronteira é o Template concreto recebido pelo renderizador. Um futuro resolvedor poderá aplicar dados dos blocos a uma cópia do documento antes da renderização. O motor não conhece CSV, nichos, marcas ou produção em lote e não modifica o template. Essa resolução ainda não foi implementada; a demo usa elementos fixos.

## Verificação
Testes unitários cobrem geometria, modelos, URLs, preparação de recursos e contratos. O smoke mantém a fundação e exporta Feed/Story em zoom 25% e 100%; valida cabeçalho, pixels, texto, formas, imagem local, dimensões e identidade do PNG entre zooms. Compara todos os canais RGBA com o canvas da prévia e preserva arquivos/evidências no diretório isolado. Esses testes de pixels só podem ser considerados aprovados após executar o Electron com os novos pacotes instalados.

## Alternativas
Dois renderizadores (React-Konva para prévia e Konva imperativo para exportação) duplicariam regras e aumentariam divergências. Escalar as coordenadas pelo zoom tornaria a exportação dependente do estado da interface. Capturar o DOM misturaria controles e conteúdo. Um Stage em resolução nativa com apresentação CSS evita esses problemas, ao custo de manter um bitmap nativo em memória.

## Referências
- Peer dependencies: https://github.com/konvajs/react-konva/blob/v19.2.6/package.json
- Konva: https://github.com/konvajs/konva/blob/10.9.0/package.json
- Exportação: https://konvajs.org/docs/react/Canvas_Export.html
- Esbuild corrigido: https://github.com/evanw/esbuild/releases/tag/v0.28.1
