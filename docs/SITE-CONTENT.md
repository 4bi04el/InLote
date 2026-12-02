# Conteúdo para a página do projeto

## Descrição curta para o card

Editor desktop local para criar e exportar templates gráficos em formatos Feed e Story, com conteúdo reutilizável e biblioteca local de imagens.

## Apresentação

InLote é um aplicativo desktop Alpha para criar composições gráficas no computador. O editor reúne duas pranchetas — Feed e Story — no mesmo documento, permitindo manter layouts próprios e compartilhar texto ou imagem quando isso for útil. Templates e imagens são armazenados localmente pelo aplicativo.

A proposta é reunir edição, reutilização de conteúdo e organização de recursos em um fluxo local. A versão atual permite editar composições, guardar templates, exportar PNG e organizar imagens na Biblioteca Local. A integração de imagens da biblioteca diretamente ao editor ainda está pendente.

## Funcionalidades

- Editor de texto, imagens PNG, retângulos e elipses.
- Pranchetas Feed (1080 × 1440) e Story (1080 × 1920), com geometria independente.
- Conteúdo de texto e imagem vinculado entre pranchetas e campos dinâmicos.
- Camadas, alinhamento, guias, zoom e histórico de edição.
- Salvamento e reabertura local de templates JSON V3.
- Exportação de composições PNG.
- Biblioteca local com importação PNG/JPEG, pastas, busca e miniaturas.

Essas funções estão presentes no código. A homologação no Linux Mint foi informada pelo titular na OS-05.10; não se declara suporte homologado a outros sistemas. Instaladores ainda dependem de preparação e revisão de distribuição.

## Arquitetura

Aplicativo Electron com interface React e TypeScript. O renderer concentra as interfaces; operações privilegiadas passam por uma API preload e contratos IPC validados no processo principal. Documentos são JSON e os assets são arquivos gerenciados por ID sob o armazenamento local de Electron. A prévia e a exportação compartilham a mesma composição.

## Benefícios

- Mantém Feed e Story no mesmo documento sem forçar geometrias iguais.
- Permite sincronizar conteúdo mantendo tipografia, posição e recorte independentes.
- Mantém documentos e imagens no armazenamento local, sem serviço remoto exigido pelo fluxo documentado.
- Organiza imagens antes de sua integração ao canvas.

## Limitações

InLote é Alpha funcional. Não oferece produção em lote, importação CSV/JSON de registros ou inserção da Biblioteca Local no editor. A biblioteca aceita JPEG, mas a composição de templates atualmente usa PNG. Não há instalador/AppImage. A geração em lote permanece planejada. O código e os assets sintéticos próprios estão sob [MIT](../LICENSE), com Copyright (c) 2026 4bi04el; fontes e código de terceiros mantêm suas próprias licenças. Avisos consolidados de futuros instaladores e habilitação do canal privado de segurança permanecem pendentes.

## Planos futuros

- Inserir imagens da Biblioteca Local em pranchetas do editor.
- Avaliar suporte JPEG no renderizador de templates.
- Avaliar fluxos de dados tabulares e geração de várias peças em etapa futura.

Os planos não representam funcionalidades disponíveis ou marcos concluídos. CSV/JSON e produção automatizada em lote ainda não existem.
