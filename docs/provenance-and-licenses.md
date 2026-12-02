# Procedência e licenças de terceiros — OS-05.9 / OS-05.10

Revisão estática em 2026-12-02. Este documento registra evidências e pendências de terceiros. Na OS-05.10, o titular aprovou a licença MIT para o código e os assets sintéticos próprios; a concessão consta em [LICENSE](../LICENSE), com Copyright (c) 2026 4bi04el. Não foram encontrados avisos conflitantes de titularidade no código próprio examinado. Essa identificação pública segue a autorização do titular, sem atribuir ao InLote direitos sobre material de terceiros.

## Procedência dos três recursos gráficos — substituição OS-05.9

Em 2026-12-02, os três binários sem procedência comprovada foram substituídos por resultados do [gerador local](../scripts/generate-synthetic-assets.py). O gerador calcula todos os pixels por fórmulas e formas geométricas definidas em código. Não lê imagens de entrada, não copia pixels antigos e não utiliza material externo, marcas ou pessoas. A origem dos novos bytes pode ser comprovada pela reprodução; isso não estabelece a origem dos binários anteriores.

### Reprodução

Executar na raiz da cópia pública:

```bash
python3 scripts/generate-synthetic-assets.py
python3 scripts/generate-synthetic-assets.py --check
```

O primeiro comando sobrescreve somente os três recursos listados abaixo. O segundo regenera os bytes em memória, compara com os arquivos e não grava. Ambos geram duas vezes em memória e exigem resultados idênticos.

Ferramentas já disponíveis usadas nesta geração: Python 3.12.3, zlib 1.3, Pillow 10.2.0, codec JPEG 8.0 / libjpeg-turbo 2.1.5. Nenhuma ferramenta foi instalada ou adicionada às dependências de execução do InLote. A identidade binária dos PNGs exige a mesma versão zlib e parâmetros. A identidade binária do JPEG exige a mesma implementação e versão do encoder, além dos parâmetros abaixo; outra versão pode produzir hashes diferentes. O PNG é montado pelo script: RGB8, filtro 0, sem entrelaçamento, DEFLATE com level=9, wbits=15, memLevel=8 e estratégia Z_FIXED, chunks IHDR/IDAT/IEND, CRC32 e Adler32. Não depende de heurísticas de compressão do Pillow.

| Recurso | Dimensões e parâmetros | SHA-256 |
| --- | --- | --- |
| `src/assets/demo-landscape.png` | 800×480, RGB PNG | `50950a4bd51e1a5891bbdca66d8609f25fbe0dbd25d2e93594578b8e030be31c` |
| `tests/fixtures/library-test.png` | 8×4, RGB PNG | `17c29417d0de246b5b15f8e4ce610ddda0eecd1032f23c86742abbdef8f704ba` |
| `tests/fixtures/library-test.jpg` | 8×4, RGB JPEG; qualidade 95, subsampling 0, optimize false, progressive false | `2bab6717332ca8a5840b06f5504b8081113bd4f8dfd93aba7af196157f5f27cc` |

A demo usa fundo azul claro RGB(184,216,232), faixa inferior RGB(80,144,104), círculo RGB(232,176,64) e retângulo central RGB(48,112,144), com limites inteiros definidos no gerador. As fixtures usam R=32+24x, G=48+40y, B=64+12((x+y) mod 8). O JPEG é a codificação dessa matriz original, não uma conversão do PNG antigo.

### Referência independente de renderização

O smoke amostra x=540 e y=540+(altura−870)/2. A caixa da imagem começa em (80,540), mede 920×(altura−870) e usa cover com ponto focal (0.5,0.5). Para Feed a escala é 1.1875, com deslocamento horizontal −15; para Story é 2.1875, com deslocamento horizontal −415. Em ambos os casos o centro da caixa corresponde ao centro da fonte (400,240), dentro do retângulo uniforme (160≤x<640, 120≤y<360). Os vizinhos usados pela interpolação também estão nesse retângulo. A fonte é opaca e a opacidade da camada é 1; source-over conserva RGB(48,112,144) e alfa 255. Por isso a referência é [48,112,144,255], calculada sem usar o pixel de uma execução gráfica. A igualdade integral entre prévia e exportação continua sendo verificada.

### Escopo de direitos e privacidade

A evidência comprova a criação dos novos bytes a partir do código desta tarefa, independentemente dos recursos antigos. A reprodução não identifica titular jurídico; a autorização da MIT para o código próprio e esses recursos foi fornecida pelo titular na OS-05.10 e formalizada em [LICENSE](../LICENSE). Nenhum direito sobre fontes, bibliotecas ou materiais de terceiros é atribuído ao InLote. O gerador não insere nomes, caminhos, comentários, EXIF, XMP, IPTC ou GPS; o JPEG contém somente os marcadores técnicos necessários, incluindo JFIF.

## Inventário de dependências

Fonte: [package-lock.json](../package-lock.json), metadados e textos legais dos pacotes instalados. São 135 entradas de pacotes (incluindo variantes opcionais), 85 instaladas. Nenhuma divergência entre a licença declarada no lockfile e no package.json instalado foi encontrada. Classificação aplicação/desenvolvimento segue o campo dev do lockfile; não determina sozinha o conteúdo de uma distribuição.

Contagens: aplicação: MIT 13 e OFL-1.1 6; desenvolvimento: MIT 92, Apache-2.0 7, ISC 4, BSD-3-Clause 1 e MPL-2.0 12.

Foram inspecionados os textos legais existentes, com identificação da licença correspondente. Não é uma auditoria individual de todo o código ou de componentes nativos embutidos. As 50 entradas não instaladas têm apenas sua declaração no lockfile verificada. Três pacotes instalados não fornecem texto separado: @esbuild/linux-x64, @rolldown/binding-linux-x64-gnu e stackback. A ausência deve ser resolvida com textos e atribuições do upstream da versão exata antes de redistribuir esses pacotes; não se inventam avisos substitutos.

| Pacote/caminho no lockfile | Versão | Licença declarada | Uso no lockfile | Texto local no diretório do pacote |
| --- | --- | --- | --- | --- |
| @electron-internal/extract-zip | 1.0.8 | MIT | desenvolvimento | LICENSE |
| @electron/get | 5.1.0 | MIT | desenvolvimento | LICENSE |
| @esbuild/aix-ppc64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/android-arm | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/android-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/android-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/darwin-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/darwin-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/freebsd-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/freebsd-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-arm | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-ia32 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-loong64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-mips64el | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-ppc64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-riscv64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-s390x | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/linux-x64 | 0.28.1 | MIT | desenvolvimento | sem texto separado; declaração apenas |
| @esbuild/netbsd-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/netbsd-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/openbsd-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/openbsd-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/openharmony-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/sunos-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/win32-arm64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/win32-ia32 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @esbuild/win32-x64 | 0.28.1 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @fontsource-variable/cormorant-garamond | 5.3.0 | OFL-1.1 | aplicação | LICENSE |
| @fontsource-variable/dm-sans | 5.3.0 | OFL-1.1 | aplicação | LICENSE |
| @fontsource-variable/inter | 5.3.0 | OFL-1.1 | aplicação | LICENSE |
| @fontsource-variable/lora | 5.3.0 | OFL-1.1 | aplicação | LICENSE |
| @fontsource-variable/manrope | 5.3.0 | OFL-1.1 | aplicação | LICENSE |
| @fontsource-variable/playfair-display | 5.3.0 | OFL-1.1 | aplicação | LICENSE |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT | desenvolvimento | LICENSE |
| @oxc-project/types | 0.156.0 | MIT | desenvolvimento | LICENSE |
| @playwright/test | 1.65.0 | Apache-2.0 | desenvolvimento | LICENSE, NOTICE |
| @rolldown/binding-android-arm-eabi | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-android-arm64 | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-darwin-arm64 | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-darwin-x64 | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-freebsd-x64 | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-linux-arm-gnueabihf | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-linux-arm64-gnu | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-linux-arm64-musl | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-linux-ppc64-gnu | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-linux-s390x-gnu | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-linux-x64-gnu | 1.2.16 | MIT | desenvolvimento | sem texto separado; declaração apenas |
| @rolldown/binding-linux-x64-musl | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-openharmony-arm64 | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-win32-arm64-msvc | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/binding-win32-x64-msvc | 1.2.16 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| @rolldown/pluginutils | 1.0.1 | MIT | desenvolvimento | LICENSE |
| @standard-schema/spec | 1.1.0 | MIT | desenvolvimento | LICENSE |
| @types/chai | 5.2.3 | MIT | desenvolvimento | LICENSE |
| @types/deep-eql | 4.0.2 | MIT | desenvolvimento | LICENSE |
| @types/estree | 1.0.10 | MIT | desenvolvimento | LICENSE |
| @types/node | 22.20.5 | MIT | desenvolvimento | LICENSE |
| @types/react | 19.3.0 | MIT | aplicação | LICENSE |
| @types/react-dom | 19.3.0 | MIT | desenvolvimento | LICENSE |
| @types/react-reconciler | 0.33.1 | MIT | aplicação | LICENSE |
| @vitest/expect | 4.1.12 | MIT | desenvolvimento | LICENSE |
| @vitest/mocker | 4.1.12 | MIT | desenvolvimento | LICENSE |
| @vitest/pretty-format | 4.1.12 | MIT | desenvolvimento | LICENSE |
| @vitest/runner | 4.1.12 | MIT | desenvolvimento | LICENSE |
| @vitest/snapshot | 4.1.12 | MIT | desenvolvimento | LICENSE |
| @vitest/spy | 4.1.12 | MIT | desenvolvimento | LICENSE |
| @vitest/utils | 4.1.12 | MIT | desenvolvimento | LICENSE |
| assertion-error | 2.0.1 | MIT | desenvolvimento | LICENSE |
| chai | 6.3.0 | MIT | desenvolvimento | LICENSE |
| convert-source-map | 2.0.0 | MIT | desenvolvimento | LICENSE |
| csstype | 3.2.3 | MIT | aplicação | LICENSE |
| debug | 4.4.3 | MIT | desenvolvimento | LICENSE |
| detect-libc | 2.1.2 | Apache-2.0 | desenvolvimento | LICENSE |
| electron | 45.2.3 | MIT | desenvolvimento | LICENSE |
| electron/node_modules/@types/node | 24.19.2 | MIT | desenvolvimento | LICENSE |
| electron/node_modules/undici-types | 7.24.6 | MIT | desenvolvimento | LICENSE |
| env-paths | 3.0.0 | MIT | desenvolvimento | license |
| es-module-lexer | 2.3.2 | MIT | desenvolvimento | LICENSE |
| esbuild | 0.28.1 | MIT | desenvolvimento | LICENSE.md |
| estree-walker | 3.0.3 | MIT | desenvolvimento | LICENSE |
| expect-type | 1.4.0 | Apache-2.0 | desenvolvimento | LICENSE |
| fdir | 6.5.0 | MIT | desenvolvimento | LICENSE |
| fsevents | 2.3.3 | MIT | desenvolvimento | variante não instalada; declaração apenas |
| graceful-fs | 4.2.11 | ISC | desenvolvimento | LICENSE |
| its-fine | 2.1.1 | MIT | aplicação | LICENSE |
| its-fine/node_modules/@types/react-reconciler | 0.28.9 | MIT | aplicação | LICENSE |
| konva | 10.9.0 | MIT | aplicação | LICENSE |
| lightningcss | 1.33.0 | MPL-2.0 | desenvolvimento | LICENSE |
| lightningcss-android-arm64 | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-darwin-arm64 | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-darwin-x64 | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-freebsd-x64 | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-linux-arm-gnueabihf | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-linux-arm64-gnu | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-linux-arm64-musl | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-linux-x64-gnu | 1.33.0 | MPL-2.0 | desenvolvimento | LICENSE |
| lightningcss-linux-x64-musl | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-win32-arm64-msvc | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 | desenvolvimento | variante não instalada; declaração apenas |
| magic-string | 0.30.21 | MIT | desenvolvimento | LICENSE |
| ms | 2.1.3 | MIT | desenvolvimento | license.md |
| nanoid | 3.3.20 | MIT | desenvolvimento | LICENSE |
| obug | 2.2.1 | MIT | desenvolvimento | LICENSE |
| pathe | 2.0.3 | MIT | desenvolvimento | LICENSE |
| picocolors | 1.1.1 | ISC | desenvolvimento | LICENSE |
| picomatch | 4.0.7 | MIT | desenvolvimento | LICENSE |
| playwright | 1.65.0 | Apache-2.0 | desenvolvimento | LICENSE, NOTICE |
| playwright-core | 1.65.0 | Apache-2.0 | desenvolvimento | LICENSE, NOTICE |
| postcss | 8.5.32 | MIT | desenvolvimento | LICENSE |
| progress | 2.0.3 | MIT | desenvolvimento | LICENSE |
| react | 19.2.9 | MIT | aplicação | LICENSE |
| react-dom | 19.2.9 | MIT | aplicação | LICENSE |
| react-konva | 19.2.6 | MIT | aplicação | LICENSE |
| react-reconciler | 0.33.0 | MIT | aplicação | LICENSE |
| rolldown | 1.2.16 | MIT | desenvolvimento | LICENSE |
| scheduler | 0.27.0 | MIT | aplicação | LICENSE |
| semver | 7.8.6 | ISC | desenvolvimento | LICENSE |
| siginfo | 2.0.0 | ISC | desenvolvimento | LICENSE |
| source-map-js | 1.2.2 | BSD-3-Clause | desenvolvimento | LICENSE |
| stackback | 0.0.2 | MIT | desenvolvimento | sem texto separado; declaração apenas |
| std-env | 4.3.0 | MIT | desenvolvimento | LICENCE |
| sumchecker | 3.0.1 | Apache-2.0 | desenvolvimento | LICENSE |
| tinybench | 2.9.0 | MIT | desenvolvimento | LICENSE |
| tinyexec | 1.3.1 | MIT | desenvolvimento | LICENSE |
| tinyglobby | 0.2.17 | MIT | desenvolvimento | LICENSE |
| tinyrainbow | 3.2.0 | MIT | desenvolvimento | LICENCE |
| typescript | 5.9.3 | Apache-2.0 | desenvolvimento | LICENSE.txt |
| undici | 7.30.2 | MIT | desenvolvimento | LICENSE |
| undici-types | 6.21.0 | MIT | desenvolvimento | LICENSE |
| vite | 8.3.6 | MIT | desenvolvimento | LICENSE.md |
| vitest | 4.1.12 | MIT | desenvolvimento | LICENSE.md |
| why-is-node-running | 2.3.0 | MIT | desenvolvimento | LICENSE |
| zod | 4.6.7 | MIT | aplicação | LICENSE |
| zustand | 5.0.16 | MIT | aplicação | LICENSE |

## Repositório de código-fonte

O conjunto candidato não inclui node_modules, dist ou dist-electron. Referências no manifesto/lockfile não são cópias do código das dependências. Preservar os avisos já existentes nos arquivos de terceiros efetivamente incluídos e manter as seis licenças em [licenses/fonts](../licenses/fonts/). Não há necessidade de copiar integralmente node_modules ou inventar copyrights para o repositório. Este inventário não substitui textos legais quando código de terceiros for copiado ou redistribuído.

A MIT foi aprovada pelo titular na OS-05.10 e formalizada no LICENSE da raiz para o código e os assets sintéticos próprios. Fontes e código de terceiros conservam suas licenças e atribuições; a MIT da raiz não os relicencia.

## Fontsource e OFL-1.1

Inter, Manrope, DM Sans, Playfair Display, Cormorant Garamond e Lora: seis pacotes @fontsource-variable 5.3.0, todos OFL-1.1. As seis licenças preservadas em licenses/fonts são byte a byte idênticas às dos pacotes instalados. Consultar os textos originais para copyrights e nomes reservados; não os substituir por um aviso do InLote.

O [script de build](../scripts/font-licenses.mjs) copia os textos para dist/licenses/fonts e registra os WOFF2 incorporados. Ao distribuir fontes, incluir licença e copyrights; não vender a fonte isoladamente; respeitar nomes reservados em versões modificadas e manter as fontes sob OFL. Documentos e imagens criados com as fontes não passam automaticamente à OFL. Referência: [texto oficial OFL-1.1](https://openfontlicense.org/open-font-license-official-text/).

## Futura distribuição binária e instaladores

Antes de publicar instaladores, inventariar o conteúdo efetivo do pacote e seus bundles, incluindo componentes nativos; a classificação devDependency não exclui Electron quando seu runtime é distribuído.

- MIT e ISC: preservar copyrights e avisos de permissão aplicáveis, inclusive nos componentes incorporados aos bundles.
- BSD-3-Clause: preservar copyright, condições e isenção de responsabilidade; cumprir a restrição de endosso.
- Apache-2.0: fornecer a licença e preservar avisos aplicáveis; incluir atribuições de NOTICE quando fornecidas e pertinentes; sinalizar modificações. Referência: [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).
- MPL-2.0: se componentes cobertos forem redistribuídos, cumprir as condições dos arquivos cobertos, inclusive disponibilidade da forma fonte e informação para obtê-la. Lightning CSS e variantes são ferramentas de desenvolvimento neste lockfile; seu uso no build, por si só, não relicencia o aplicativo. Referência: [FAQ oficial MPL](https://www.mozilla.org/en-US/MPL/2.0/FAQ/).
- Electron: preservar node_modules/electron/dist/LICENSE e LICENSES.chromium.html, além dos demais avisos exigidos pelos componentes efetivamente empacotados. A licença MIT do pacote npm não resume todas as licenças do runtime Chromium.
- Fontes: incluir os seis textos OFL, copyrights e manifesto de incorporação. Os avisos de fontes não cobrem bibliotecas JavaScript.

Os avisos consolidados do futuro instalador e a revisão dos componentes embutidos ainda estão pendentes. Este documento não declara instaladores aptos à distribuição.

## Avaliação da MIT para o código próprio

MIT é a licença aprovada pelo titular para o código próprio, sem incompatibilidade identificada no inventário declarado nesta revisão e com preservação dos avisos independentes de terceiros. Exige conservar copyright e permissão nas cópias ou porções substanciais; não contém concessão expressa de patentes. Não transforma fontes OFL, componentes MPL ou qualquer outro conteúdo de terceiros em MIT. Referência: [texto oficial MIT](https://opensource.org/license/mit).

## Pendências

1. Procedência técnica dos três assets resolvida pela geração OS-05.9; MIT aprovada pelo titular e formalizada na OS-05.10 juntamente com o código próprio.
2. LICENSE criado com Copyright (c) 2026 4bi04el; preservar este aviso e as licenças de terceiros nas distribuições correspondentes.
3. Resolver textos ausentes e variantes de dependências caso sejam redistribuídas.
4. Preparar avisos e revisão do conteúdo efetivo antes de distribuir binários Electron.

A revisão de licenças não substitui auditoria de segurança. O resultado do scanner especializado de segredos e da revisão dos candidatos está em [distribution-review.txt](distribution-review.txt). Testes funcionais e smokes não foram repetidos na OS-05.10.
