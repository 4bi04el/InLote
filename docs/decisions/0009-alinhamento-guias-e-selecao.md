# Decisão 0009 — Alinhamento, seleção múltipla e guias

## Estado

Implementado na Etapa 4A.1.

## Contexto e decisão

As coordenadas do documento permanecem em pixels nativos. A geometria visual para alinhar e distribuir é a caixa delimitadora axis-aligned derivada dos quatro cantos após a rotação; `x` e `y` continuam sendo a origem local usada pelo renderizador. Alinhamentos aplicam apenas translação e distribuição igualmente espaça as lacunas entre limites visuais. Uma seleção de uma prancheta não pode incluir instâncias de outra.

Shift+clique alterna elementos na seleção de sua prancheta. Seleção, zoom, snap e guias continuam sendo estado de interface, nunca JSON persistido. Operações de alinhamento/distribuição chamam uma única mutação V3, que valida todas as instâncias e produz um snapshot no histórico. Distribuição exige ao menos três elementos e espaço suficiente.

Guias comparam bordas e centros do elemento em movimento com bordas e centros da prancheta e elementos fora da seleção. O limiar é 6 pixels de tela convertido por `1 / zoom`; quando snap está ligado, a translação resultante é gravada somente ao fim do gesto. As linhas vivem numa camada Konva distinta da camada exportada. Arrastar um grupo selecionado move suas instâncias como uma ação atômica. Rotação é respeitada pela caixa delimitadora, sem alterar ângulo durante alinhamento.

## Alternativas consideradas

- Alinhar os retângulos não rotacionados: rejeitado porque as bordas visuais deixam de coincidir após rotação.
- Salvar guias/snap no documento: rejeitado, pois são preferências de edição e não parte da composição.
- Criar histórico por elemento ao alinhar um conjunto: rejeitado, porque undo deve reverter o comando inteiro.

## Limitações

O alinhamento usa limites visuais retangulares de elementos rotacionados. Distribuição preserva os extremos selecionados e uniformiza os intervalos; não distribui centros nem considera contornos alfa de imagens. Ajustes visuais precisam de validação gráfica no Linux Mint.
