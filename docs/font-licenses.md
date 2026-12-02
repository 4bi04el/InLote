# Biblioteca de fontes — revisão e incorporação

Revisão: 2026-11-06. **Seis pacotes @fontsource-variable 5.3.0 instalados e verificados localmente.** A instalação das cinco famílias antes pendentes foi concluída pelo usuário no Linux Mint.

## Incorporação efetivamente verificada
- Todas as versões e licenças OFL-1.1 conferidas nos pacotes instalados; seis LICENSE originais copiados para dist/licenses/fonts, sem alteração.
- Metadados reais confirmam os pesos e estilos da tabela abaixo. Todas oferecem Regular 400, Medium 500, Semibold 600 e Bold 700. Apenas Manrope não oferece itálico; nenhuma síntese foi adicionada.
- 56 WOFF2 referenciados pelos CSS index.css/wght-italic.css foram conferidos por cabeçalho, comprimento e SHA-256 contra os assets emitidos. Quantidades: Inter 14, Manrope 6, DM Sans 4, Playfair Display 8, Cormorant Garamond 10 e Lora 14.
- Manifesto real: dist/licenses/fonts/manifest.json, seis entradas incorporated:true, com arquivos, tamanhos, variantes e hashes.
- Manrope Cyrillic Extended tem 2.552 bytes: o Vite antes incorporava seu conteúdo íntegro como data URI no CSS por estar abaixo de 4 KiB. O auditor exigia arquivo separado. assetsInlineLimit:0 agora garante emissão física de todos os recursos, preservando a auditoria sem exceções ou exclusões de subconjuntos.
- Fontes servidas localmente; nenhum download em execução. O registro original deixava a confirmação gráfica de texto/PNG dependente do smoke no Linux Mint. Na OS-05.10, o titular informou a homologação no Linux Mint; não foram executados novos smokes nesta revisão.

| Família | Pacote @fontsource-variable/ | Versão instalada | Pesos oferecidos | Itálico | Licença declarada |
| --- | --- | --- | --- | --- | --- |
| Inter | inter | 5.3.0 | 100–900 | Sim | OFL-1.1 |
| Manrope | manrope | 5.3.0 | 200–800 | Não | OFL-1.1 |
| DM Sans | dm-sans | 5.3.0 | 100–900 | Sim | OFL-1.1 |
| Playfair Display | playfair-display | 5.3.0 | 400–900 | Sim | OFL-1.1 |
| Cormorant Garamond | cormorant-garamond | 5.3.0 | 300–700 | Sim | OFL-1.1 |
| Lora | lora | 5.3.0 | 400–700 | Sim | OFL-1.1 |

Pesos oferecidos em passos de 100. O itálico usa face própria, sem síntese. Versão do pacote Fontsource não equivale ao número de revisão interna do arquivo original da fonte.

## Fontes primárias revisadas
- [Inter: versão/licença](https://github.com/fontsource/font-files/blob/main/fonts/variable/inter/package.json), [LICENSE](https://github.com/fontsource/font-files/blob/main/fonts/variable/inter/LICENSE).
- [Manrope: versão/licença](https://github.com/fontsource/font-files/blob/main/fonts/variable/manrope/package.json), [metadados de estilos](https://github.com/fontsource/font-files/blob/main/fonts/variable/manrope/metadata.json).
- [DM Sans: versão/licença](https://github.com/fontsource/font-files/blob/main/fonts/variable/dm-sans/package.json), [projeto original](https://github.com/googlefonts/dm-fonts).
- [Playfair Display: versão/licença](https://github.com/fontsource/font-files/blob/main/fonts/variable/playfair-display/package.json), [metadados](https://github.com/fontsource/font-files/blob/main/fonts/variable/playfair-display/metadata.json).
- [Cormorant Garamond: versão/licença](https://github.com/fontsource/font-files/blob/main/fonts/variable/cormorant-garamond/package.json), [metadados](https://github.com/fontsource/font-files/blob/main/fonts/variable/cormorant-garamond/metadata.json).
- [Lora: versão/licença](https://github.com/fontsource/font-files/blob/main/fonts/variable/lora/package.json), [metadados](https://github.com/fontsource/font-files/blob/main/fonts/variable/lora/metadata.json).

## Processo preparado
A instalação já está autorizada: instalar somente os seis pacotes, fixando as versões revisadas e atualizando o lockfile real. Não instalar fontes globalmente no Linux. CSS/WOFF2 devem entrar no build e funcionar sem rede durante o uso.

scripts/font-licenses.mjs valida a versão/licença dos pacotes presentes, copia seu LICENSE original (com copyright e condições) para dist/licenses/fonts e gera manifest.json. Ausências são registradas como incorporated:false; não criar um LICENSE fictício nem marcar fonte ausente como incorporada. Os binários não serão modificados ou renomeados por esta aplicação.

Antes de distribuir uma compilação com fontes, conferir os seis LICENSE originais copiados, os pesos/itálicos realmente disponíveis e a resolução/integridade registrada no package-lock.json. Fontes ausentes/variações erradas bloqueiam a exportação em vez de substituir sua aparência.
