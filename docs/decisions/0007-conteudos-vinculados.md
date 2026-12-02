# 0007 — Conteúdos canônicos e instâncias visuais (V3)

Data: 2026-11-06. Etapa 3.2. Substitui o contrato canônico V2 da decisão 0006; mantém sua segurança, formatos e independência de layouts. Sem persistência completa ou lote.

## Problema e decisão
V2 vinculava elementos diretamente aos campos dinâmicos. Compartilhar um valor fixo exigia transformá-lo em campo, enquanto cada elemento ainda guardava um valor local redundante. V3 separa contents (dados) de instâncias (representações) e usa uma única cadeia de resolução: instância → conteúdo → valor fixo OU campo dinâmico.

Workspace schemaVersion=3 mantém metadados, revision, artboards e dynamicFields e adiciona contents. Cada texto/imagem referencia contentId e declara boardId; não contém content, assetId ou binding. Formas permanecem instâncias locais sem contentId. Array de elementos define a ordem das camadas.

Conteúdo tem id estável, name, type text/image e source estritamente exclusiva:

```json
{"id":"conteudo-titulo","name":"Título principal","type":"text","source":{"kind":"fixed","value":"Novo lançamento"}}
```

Ou source = {"kind":"field","fieldId":"campo-existente"}; nesse caso não há value duplicado. Imagem fixa usa value = ID do recurso local ou null, nunca bitmap/caminho/URL. Logos usam o mesmo tipo de conteúdo de imagem e propriedades visuais já existentes. O campo mantém defaultValue como valor de prévia nesta etapa; não existe conjunto de dados/lote.

## Operações e invariantes
- Adicionar comum só insere na prancheta ativa. Adicionar vinculado insere duas instâncias e um conteúdo numa única ação. Criar versão vinculada insere explicitamente uma instância na outra prancheta, copiando inicialmente a aparência e ajustando sua caixa aos limites do destino; mudanças posteriores não propagam layout.
- Vincular existentes usa o conteúdo da origem escolhida para o destino selecionado. O valor anterior do destino deixa de ser usado por ele; outras instâncias do conteúdo anterior não mudam. UI explica a direção antes da ação; undo recupera todo o estado.
- Duplicar comum cria instância e conteúdo fixo novos com valor resolvido atual (inclusive se a origem usa campo). Formas só permitem cópia explícita independente.
- Desvincular cria conteúdo fixo novo para uma instância, preservando valor e aparência; demais vínculos/campos permanecem. Fixo/Dinâmico no painel de dados altera a fonte do conteúdo inteiro, claramente indicado no painel.
- Um campo em uso tem um único conteúdo canônico. Vincular conteúdo a campo já usado reúne as referências nesse conteúdo; não cria dois mecanismos para o mesmo dado. Escopo exclusivo impede qualquer uso fora da prancheta declarada; ampliar o escopo exige ação explícita do usuário.
- Apagar uma instância não apaga dados de outras. Conteúdo sem instâncias é recolhido no commit; campos são conservados para reutilização. Snapshots e recursos da sessão preservam undo/redo. Sem referências órfãs, IDs de instâncias/conteúdos/campos duplicados, tipos incompatíveis ou fontes de valor concorrentes.
- Bloqueio protege operações sobre a instância selecionada; ela continua recebendo atualizações do conteúdo por outra instância. Geometria/estilos/bloqueio não mudam por receber dados.
- Alterações de documento são atômicas, validadas por Zod e entram no histórico cronológico global de até 100 ações. Seleção/zoom continuam fora do documento/histórico. Tentativa inválida não muda estado nem histórico.

## Renderização e compatibilidade
boardTemplate resolve conteúdos uma única vez e produz o contrato Template V1 existente, consumido pelo mesmo CompositionCanvas em prévia e exportação. binding é somente projeção para o painel/contrato legado. Não serializar essa projeção como template canônico V3. IPC, formatos, assets, carregamento offline de fontes e sandbox inalterados.

workspace-v2.ts congela o contrato anterior, usado na validação de entrada e como referência nos testes de equivalência. migrateWorkspaceV2 valida V2 e produz V3 determinístico: IDs de elementos/campos e metadados permanecem; conteúdos fixos nascem independentes e elementos já vinculados ao mesmo campo compartilham um conteúdo. O valor dinâmico efetivo permanece defaultValue, como antes; o antigo valor local redundante de um elemento vinculado não era a fonte ativa e não passa a competir com o campo. Aparência e valores efetivos das duas composições devem ser idênticos antes/depois. Conteúdos de imagem preservam IDs dos recursos, fit, focalPoint e brandSlot.

migrateTemplateV1 aplica V1→V2→V3 (a outra prancheta continua vazia). parseWorkspace/parseWorkspaceJson despacham a conversão explicitamente por versão; versões desconhecidas falham. serializeDocument continua aceitando os contratos V1/V2/V3, sem converter o argumento silenciosamente. Nenhum arquivo do usuário é lido ou regravado automaticamente.

## Alternativas e limites
Manter valor/fieldId também nos elementos criaria fontes concorrentes e sincronização frágil; foi rejeitado. Usar sempre um campo para compartilhar conteúdo misturaria dados variáveis com reutilização fixa; foi rejeitado. Compartilhar grupos de propriedades visuais exigiria outro contrato e não foi implementado.

Sessão e imagens permanecem somente em memória. Recursos conservados para histórico contam no limite de 128 MiB. Persistência V3/recursos, salvamento atômico e recuperação pertencem à Etapa 4. Validação real de PNG/fontes/integração exige smoke em sessão gráfica com sandbox habilitado.
