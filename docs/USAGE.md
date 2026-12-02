# Guia de utilização

InLote está em Alpha funcional, com homologação no Linux Mint informada pelo titular na OS-05.10. A geração automatizada em lote permanece planejada; este guia descreve a edição e exportação de composições individuais.

## Criar uma composição

Na página inicial, abra o editor. Feed (1080 × 1440) e Story (1080 × 1920) são exibidos como pranchetas distintas. Adicione texto, retângulos, elipses ou imagens PNG locais. Selecione itens na prancheta e ajuste propriedades no inspetor.

As ferramentas incluem camadas, reordenação, visibilidade, bloqueio, alinhamento, distribuição, guias e zoom. Desfazer e refazer acompanham alterações documentais; seleção e câmera não entram no histórico.

## Reutilizar conteúdo

Texto e imagem podem ter conteúdo vinculado entre as pranchetas. Editar esse conteúdo atualiza suas instâncias; posição, dimensões, tipografia e recorte permanecem independentes por layout. Campos dinâmicos de texto ou imagem permitem configurar valor padrão, tipo, escopo e obrigatoriedade. Um campo obrigatório sem valor padrão impede exportar a prancheta correspondente.

## Salvar e abrir

Use **Salvar template** para gravar o documento V3, **Salvar como cópia** para criar outra entrada e **Meus templates** para listar e abrir documentos existentes. A sessão de edição não equivale a persistência; salve antes de fechar para preservar alterações. A exportação PNG não salva o template.

## Exportar

Escolha a ação de exportação para a prancheta desejada. A saída é PNG nas dimensões do formato: Feed 1080 × 1440 e Story 1080 × 1920. Guias e controles de edição não fazem parte da composição exportada.

## Biblioteca Local

Na página **Biblioteca**, importe imagens PNG ou JPEG, organize itens em pastas, pesquise, renomeie ou mova itens e pastas, e visualize miniaturas. Remover um item do catálogo é uma remoção lógica: o binário gerenciado é preservado. A seleção de um item não o insere no canvas; essa integração está planejada.

## Dados e cópias de segurança

Os dados ficam sob o diretório `userData` gerenciado pelo Electron, não junto ao código do projeto. Para cópia externa, feche o aplicativo e preserve juntos os diretórios de templates e assets. Não mova, edite ou remova manualmente arquivos gerenciados. O aplicativo guarda uma versão anterior por template, não um histórico completo nem um backup externo.
