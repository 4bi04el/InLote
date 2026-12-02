# 0008 — Templates JSON V3 e recursos gerenciados (Etapa 4A)

Data: 2026-11-06. Etapa 3.2 aprovada pelo usuário no Linux Mint. Esta decisão implementa exclusivamente 4A; a Biblioteca Local de Elementos é 4B futura, ainda sem implementação.

## Contrato e armazenamento
Workspace permanece schemaVersion=3. Dados de template são salvos integralmente como JSON, sem árvores Konva, bitmaps ou caminhos externos. Pasta raiz: app.getPath('userData')/inlote-data. Documentos e binários separados:

```text
inlote-data/
  templates/<template-id>/document.json
  templates/<template-id>/previous.json
  assets/<asset-id>/original.png
  assets/<asset-id>/metadata.json
```

Metadados de PNG têm schemaVersion=1, ID, dimensões, tamanho e SHA-256. Pastas físicas usam somente IDs restritos, nunca nomes ou caminhos selecionados. Template V3 continua separando instância → conteúdo → valor fixo/fieldId; referência de imagem é assetId. Incluem-se os padrões de imagem de todos os campos, inclusive sem instância atual. Recurso de demonstração é copiado do recurso empacotado no main ao salvar, mantendo seu ID conhecido.

Não há SQLite, índice persistente, miniaturas, favoritos ou navegação por pastas de recursos. A lista de templates é derivada dos registros e inclui nome/datas/status. Reutilização de binários entre cópias usa o mesmo assetId, sem propagar layouts ou valores de conteúdo entre documentos diferentes.

## Escrita e recuperação
Antes de gravar, validar documento Zod, IDs e recursos completos. Importações PNG são copiadas para armazenamento gerenciado pelo main, com validação de assinatura/limites, decoder nativo, hash e metadados. ID existente com bytes diferentes nunca é sobrescrito; interrupção entre original e metadados pode ser reparada repetindo os mesmos bytes. Recurso só é utilizável com o par íntegro.

Gravação: criar temporário exclusivo no mesmo diretório (0600), escrever e fsync, validar destino, rename e fsync do diretório. Pastas novas usam 0700 e sincronizam seu pai. Documento atual válido é preservado por publicação atômica em previous.json antes de publicar candidato. Atual inválido nunca substitui backup válido. Salvar bytes iguais não substitui previous útil. Temporários interrompidos são conservados e ignorados na leitura.

Leitura tenta document.json; se conteúdo/esquema/recursos falharem, tenta previous.json. JSON excessivo não é carregado: token derivado de metadados de arquivo permite recuperar backup e confirmar substituição explicitamente. Symlinks/diretórios inseguros são recusados. Se nenhum candidato for válido, item fica indisponível sem substituir a sessão.

Recuperação não grava silenciosamente: editor mostra aviso e dirty até salvar. V1/V2 são convertidos explicitamente em memória para V3 e preservados no disco até save; formatos desconhecidos falham (ou recuperam backup anterior válido). Compatibilidade abrange leitura gerenciada; importação/exportação de pacote JSON externo não pertence a esta entrega.

Versão de armazenamento é um token SHA-256 dos bytes atuais (ou sentinela para atual ausente/maior que limite). expectedVersion impede sobrepor estado divergente do aberto; rechecagem antes de publicar detecta mudanças durante a operação. Fila de operações main e lock de instância única por userData evitam escritores concorrentes do aplicativo. Não há garantia de comparação-e-troca contra software externo malicioso alterando diretórios entre syscalls; o armazenamento deve permanecer privado ao usuário/aplicativo.

## Segurança e fronteiras
Renderer lê PNG explicitamente selecionado pela File API, valida/decodifica para preview e envia bytes/ID por putAsset. Todas as operações em diretórios gerenciados são feitas pelo main. A origem pode depois ser movida/apagada sem afetar o documento. PNGs reabertos são devolvidos por ID e decodificados em ImageBitmap; nenhum protocolo de filesystem, URL externa ou caminho arbitrário é exposto.

APIs explícitas adicionais: listTemplates, openTemplate, saveTemplate, putAsset, getAsset e setEditorState. Entradas/saídas Zod e verificação do mesmo webContents, frame principal e URL exata do app. Lista não aceita argumentos. Operações por ID não aceitam path. Erros inesperados de disco são sanitizados antes de chegar ao renderer. IPC preexistente getAppInfo/savePng, sandbox/contextIsolation/webSecurity, CSP e bloqueio de rede permanecem.

Proteção de diretórios/arquivos rejeita symlinks; leitura e criação usam O_NOFOLLOW e arquivos temporários O_EXCL. Limites: documento 10 MiB; PNG 20 MiB, dimensões até 8192 por lado; 128 MiB decodificados por template, até 256 referências distintas; lista limitada a 1000 entradas. A listagem valida recursos e pode ser custosa para acervos grandes; um índice pertence à evolução futura.

## Sessão e interação
Nome é propriedade do documento; Salvar cria/atualiza o registro. Salvar como cópia gera template ID novo, nome com sufixo, revisão inicial e datas novas; IDs internos, geometria, conteúdo/campos e assetIds permanecem. A cópia é aberta limpa, sem modificar a origem. Se houver edição posterior durante save-copy, manter sessão atual e informar cópia salva, evitando descartá-la.

Dirty usa baseline do snapshot efetivamente salvo; edições posteriores continuam pendentes. Reabrir/novo resetam histórico/seleção/zoom; save normal não elimina histórico. A troca com alterações pendentes pede confirmação de descarte; cancelar permite salvar primeiro. Abrir só troca documento após validar/carregar todos os recursos; erro preserva sessão.

Estado dirty/busy acompanha a sessão mesmo fora do editor. Fechamento durante operações é impedido; dirty exige diálogo nativo Continuar editando/Descartar e fechar, com cancelar como padrão. Salvar ao fechar deve ser feito explicitamente pelo editor nesta entrega. PNG exportado é independente de salvar template.

## Limites e alternativas
Não há exclusão de templates/recursos ou limpeza automática. Recursos sem uso e temporários de falhas podem acumular; a futura 4B deverá adotar tratamento explícito de referências antes de exclusão. Há apenas um previous por template, sem histórico de versões em disco. Backup completo externo deve copiar conjuntamente templates/assets; empacotamento/restauração guiada são futuros.

JSON foi mantido para documentos e metadados simples; SQLite agora acrescentaria dependência/migração antes da necessidade de biblioteca. A 4B poderá indexar os mesmos IDs e arquivos sem mudar o contrato V3. Fsync/rename são usados no sistema de arquivos local Linux; não prometer durabilidade em hardware ou volumes que não honrem sincronização.

Testes de falha simulam pontos antes da publicação, corrupção, arquivo excessivo, ausência e mudança externa; não simulam corte físico de energia. Smoke usa perfil XDG/userData isolado e compara os PNGs antes/depois de reabrir com original temporário já removido. Nenhuma proteção de Electron pode ser desativada para validar.
