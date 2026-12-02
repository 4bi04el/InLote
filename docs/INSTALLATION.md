# Instalação e desenvolvimento

## Requisitos declarados

`package.json` restringe Node.js a `>=22.12.0 <23 || >=24.0.0`. Não há faixa de npm declarada. O projeto é um aplicativo desktop Electron desenvolvido para Linux; a homologação foi realizada no Linux Mint, conforme informado pelo titular na OS-05.10. Não se declara suporte a outro sistema operacional.

É necessário obter o código e ter acesso ao npm e às dependências declaradas no lockfile. O código próprio está sob [MIT](../LICENSE). Consulte [procedência e licenças de terceiros](provenance-and-licenses.md); a distribuição de instaladores exige revisão adicional.

## Instalar dependências

Na raiz do projeto:

```bash
npm install
```

## Executar em desenvolvimento

```bash
npm run dev
```

O script `scripts/dev.mjs` prepara o processo principal, inicia o servidor Vite e abre Electron. O Vite está configurado para loopback local.

## Build e execução

```bash
npm run build
npm start
```

O build executa typecheck, build Vite, cópia dos avisos de fontes e empacotamento do processo principal/preload. `npm start` inicia Electron sobre o build. Não há script de criação de instalador/AppImage no `package.json`.

## Homologação manual com perfil isolado no Linux

Para testar a cópia pública no mesmo computador de outra instalação do InLote, use um diretório de configuração novo e exclusivo. Após preparar o build, execute na raiz desta cópia:

```bash
(
  manual_profile=$(mktemp -d /tmp/inlote-public-manual-XXXXXX) || exit 1
  env -u INLOTE_SMOKE_USER_DATA XDG_CONFIG_HOME="$manual_profile" npm start
)
```

A criação do diretório deve concluir com sucesso antes da inicialização. Cada execução desse bloco cria um perfil vazio diferente. A variável vale somente para o processo iniciado e seus filhos; o subshell não altera o ambiente do terminal. O diretório temporário permanece após fechar o aplicativo e não é removido por esse procedimento; dados de homologação em `/tmp` podem ser descartados pelo sistema.

No Linux, o Electron usa `XDG_CONFIG_HOME` como `appData` e deriva dele o `userData` pelo nome da aplicação ([documentação do Electron](https://www.electronjs.org/docs/latest/api/app#appgetpathname)). Neste projeto, `TemplateStorage` recebe esse `userData` e cria nele `inlote-data`. Não há migração automática do perfil habitual. A variável `INLOTE_SMOKE_USER_DATA` é removida somente dessa execução para não substituir o perfil manual pelo mecanismo exclusivo dos smokes.

Este procedimento isola o perfil e o armazenamento do aplicativo, mas não restringe o acesso do usuário a arquivos escolhidos em diálogos. Use somente dados sintéticos e destinos de exportação exclusivos durante a homologação. Não importe projetos ou recursos particulares.

O mecanismo foi confirmado por revisão estática. A homologação do aplicativo no Linux Mint foi informada pelo titular na OS-05.10; não se atribui a essa informação uma execução específica deste bloco de isolamento, que não foi realizada nesta etapa documental. A execução normal sem esse ambiente continua usando o perfil padrão e pode reutilizar dados de outra instalação com a mesma identidade.

## Validações disponíveis

`npm run typecheck`, `npm test` e `npm run check` são comandos definidos no pacote. `npm run check` encadeia typecheck, Vitest e build. Os comandos `npm run test:smoke` e cenários nomeados iniciam Playwright/Electron e requerem ambiente gráfico. Não executar smokes em perfis de usuário que contenham dados importantes: os scripts definem perfil isolado em `test-results`.

Os comandos são transcritos dos scripts do projeto; não foram executados durante a produção desta documentação.
