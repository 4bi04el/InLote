# Limitações conhecidas

Esta lista reflete o código e os registros de verificação disponíveis. A homologação no Linux Mint foi informada pelo titular na OS-05.10; nenhuma suíte funcional foi reexecutada nesta revisão documental.

- Não há importação de linhas CSV/JSON nem produção automatizada de peças em lote.
- A Biblioteca Local aceita PNG e JPEG, mas templates e renderizador atualmente usam PNG. Inserir recursos da biblioteca no canvas não está disponível.
- Não há instalador/AppImage, sincronização remota, backup guiado ou importação de arquivos de documento por caminho externo.
- Histórico, seleção e zoom são estados de sessão; não são persistidos. Há uma cópia anterior por template, sem histórico completo em disco.
- Remover um item da biblioteca retira sua entrada do catálogo sem apagar o binário. Recursos não utilizados e temporários podem permanecer no armazenamento; não há coleta automática.
- Limites de entrada implementados incluem imagem de até 20 MiB, 8192 pixels por lado e orçamento de 128 MiB decodificados. A biblioteca limita o índice a 10 MiB, até 5.000 itens e 1.000 pastas.
- A exportação de PNG não salva o template.
- A homologação informada se limita ao Linux Mint. Há registros históricos de falhas de inicialização do Electron no ambiente isolado, que não constituem resultados desta etapa.
- O código próprio está sob [MIT](../LICENSE). A revisão dos componentes e avisos de futuros instaladores ainda é necessária; veja [procedência e licenças](provenance-and-licenses.md).

Não interprete a presença de cenários smoke como prova de que foram executados com sucesso nesta cópia.
