# ADR 0001 — Fundação desktop local

Data: 2026-11-06. Status: decisão arquitetural aceita; execução de dependências pendente por bloqueio de rede.

## Contexto
InLote precisa funcionar localmente no Linux Mint, com dimensões exatas e sem serviços externos. A etapa atual entrega janela, navegação básica, contratos e configuração de testes, sem editor.

## Decisão
Usar Electron, React, TypeScript e Vite. Um único projeto com main, preload e renderer separados. Scripts Node e esbuild empacotam main e preload em CommonJS; Vite gera a interface. Não adicionar framework de integração Electron/Vite nem biblioteca de roteamento para apenas duas telas. Zustand mantém a navegação local.

Konva e react-konva ficam para a etapa que introduzir canvas. Não há motivo funcional para instalá-los na fundação. A combinação de versões deverá respeitar os peer dependencies; a linha react-konva 19.2 acompanha React 19.2. SQLite, empacotador de distribuição, CSV e ZIP também não pertencem a esta etapa.

## Alternativas e consequências
Tauri reduz o tamanho de distribuição, mas acrescenta Rust e WebKitGTK. Um servidor HTTP local acrescenta gestão de porta e ciclo de vida. Electron aumenta tamanho e memória, oferecendo o mesmo motor de renderização junto ao aplicativo.

Não há instalador/AppImage nesta etapa. `npm start` executa o build local pelo runtime Electron. Mudanças no main/preload exigem reiniciar `npm run dev`; a interface tem atualização pelo Vite.

## Compatibilidade e referências
Ambiente inspecionado: Linux Mint 22.3 (Zena), Node 22.23.4, npm 10.9.9, Git 2.43.0, sessão X11, DISPLAY=:0.
- Vite exige Node 20.19+ ou 22.12+: https://vite.dev/guide/
- Compatibilidade React/Konva: https://github.com/konvajs/react-konva/blob/master/docs/react-compatibility.md
- Pré-requisitos Tauri: https://tauri.app/start/prerequisites/

Os intervalos no package.json são candidatos. A consulta ao registry e a instalação falharam com ENOTFOUND; versões efetivamente resolvidas, peer dependencies e lockfile ainda não foram verificados. Não afirmar compatibilidade integral até instalar, compilar e executar os testes.
