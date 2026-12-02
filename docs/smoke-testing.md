# Estratégia dos testes smoke

Os smokes continuam exercitando Electron, interface, IPC, persistência e arquivos reais de saída. Cada execução passa pelas verificações comuns de inicialização/segurança, cria um perfil `userData` exclusivo em `test-results/` e preserva suas evidências. A suíte completa compartilha a sessão apenas para cenários integrados; cenários individuais criam perfil e estado próprios.

## Seletores

- Primeiro use role, label e nome acessível quando esses atributos descrevem o comportamento de usuário ou constituem requisito de acessibilidade.
- Use `data-testid` para identificar ações críticas cujo rótulo pode mudar sem alterar a função: navegação, salvar, exportar, ferramentas, camadas, enquadramento e lista de templates.
- Para controles repetidos, combine o tipo do controle com o ID real (`layer-select` + `data-element-id`) ou o formato (`artboard` + `data-format`). O helper `unique` exige um único alvo antes de uma ação exclusiva.
- `aria-pressed` representa estados diferentes (seleção, visibilidade e bloqueio); não consulte esse atributo globalmente. Restrinja-o ao botão de seleção, ao controle semântico ou ao item por ID.
- Evite seletores por classe visual, índices de posição, `.first()`, `.last()`, `.nth()`, `force` e esperas fixas. Quando uma ação altera a lista, compare IDs antes/depois e exija exatamente o novo item esperado.

## Helpers e resultados

`scripts/smoke-helpers.mjs` centraliza: unicidade, navegação ao editor, seleção de prancheta com enquadramento, enquadramento conjunto, localização de camada por ID, captura de IDs, salvamento/abertura pela interface, exportação PNG e captura de evidência. O helper de exportação confirma que o destino está livre, associa o feedback a um novo ID de operação, aguarda `success`, lê o arquivo criado e valida assinatura e dimensões. Os cenários preservam verificações de pixels e igualdade byte a byte quando são parte do contrato.

Editor, linked e persistence iniciam uma composição vazia pela ação **Novo** da interface. Se houver alterações pendentes, o helper aceita explicitamente o diálogo dessa transição e confirma que a lista de camadas ficou vazia. Assim, esses cenários podem rodar isolados ou em sequência sem usar elementos deixados pelo anterior; persistence continua testando o cancelamento da troca em seu cenário próprio.

O estado `data-state` da exportação (`idle`, `pending`, `success`, `cancelled`, `error`) e seu `data-operation-id` são indicadores técnicos semânticos. Eles não substituem a validação do resultado persistido, documento reaberto, imagem e dimensões. Mensagens visíveis são verificadas quando são requisito de UX; não são o único sinal de conclusão funcional.

`library-smoke.mjs` usa os métodos IPC públicos de ponta a ponta e valida respostas, IDs, bytes, miniaturas, remoção lógica e persistência no perfil isolado. Ele não usa seletores DOM para as operações de domínio. Os rótulos de campos do inspetor continuam localizados por labels e escopo acessíveis, de modo que regressões de acessibilidade não fiquem ocultas pelos test IDs.

`library-ui-smoke.mjs` valida pela interface B2 a árvore/breadcrumb, criação de pastas, rejeição visível de duplicata, importação PNG/JPEG, miniaturas carregadas, renomeação/movimentação, filtros de destinos que causariam ciclo, recarga do renderer, confirmação de remoção lógica e preservação dos bytes no perfil isolado. Usa IDs obtidos pelos contratos B1, sem depender da ordem dos registros.

## Execução

- `npm run test:smoke:editor`
- `npm run test:smoke:rendering`
- `npm run test:smoke:persistence`
- `npm run test:smoke:linked`
- `npm run test:smoke:library`
- `npm run test:smoke:library:b2`
- `npm run test:smoke` (todos, sequência integrada)

Cada comando smoke executa seu próprio build pelo orquestrador. O comando isolado testa apenas o cenário solicitado depois das verificações de inicialização/segurança; o completo também testa a interação entre cenários na ordem registrada em `scripts/smoke.mjs`. Não copie perfis entre execuções nem direcione `userData` para o perfil normal.

## Checagens estáticas

`npm run typecheck` checa TypeScript e `checkJs` dos seis cenários e dos helpers. `npm run check` acrescenta os testes unitários, build Vite/Electron e validação de fontes. `node --check` nos scripts verifica sintaxe; `git diff --check` detecta whitespace inválido. A suíte automatizada dos helpers valida assinatura/cabeçalho PNG Feed e Story, além de rejeitar cabeçalho truncado e assinatura inválida.

## Evidências e limites

Os perfis e arquivos de evidência são preservados em `test-results/inlote-smoke-<cenário>-*`; essa pasta está fora do commit. Um teste só é descrito como smoke gráfico aprovado após o Electron executar o cenário no ambiente gráfico. Falha de inicialização do Electron no ambiente isolado não conta como aprovação nem deve ser contornada desativando sandbox.
