# ADR 0002 — Fronteiras de segurança Electron

Data: 2026-11-06. Status: implementado em código; validação de runtime pendente.

## Decisão
Renderer sem Node, com isolamento de contexto, sandbox habilitado explicitamente e webSecurity ativo. Preload empacotado em CommonJS, com Zod incluído no bundle e somente Electron como dependência externa. Preloads sandboxed não podem importar módulos Node arbitrários ou ESM.

A única API inicial é `window.inlote.getAppInfo()`. Ela retorna nome, versão e plataforma, sem aceitar argumentos. O main verifica identidade do webContents, identidade do frame principal, URL exata e ausência de argumentos. A resposta é validada no main e no preload. Sem acesso a arquivos pelo IPC nesta etapa.

Produção carrega `inlote://app/index.html`, por protocolo que limita leitura ao diretório dist e a extensões permitidas. A política CSP proíbe código inline e conexões em produção. Uma allowlist de requisições bloqueia recursos externos. Permissões, downloads, navegação e novas janelas são negados.

Desenvolvimento aceita apenas HTTP/WS em 127.0.0.1:5173. A exceção `style-src 'unsafe-inline'` é exclusiva de desenvolvimento, para o CSS injetado pelo Vite; scripts inline e eval continuam proibidos. O servidor não faz parte da execução de produção.

## Consequências
Novos recursos precisam de contratos específicos e revisão das permissões. Não liberar APIs genéricas como `invoke(channel, payload)` ou `readFile(path)` no preload. Nunca contornar falhas da sandbox com flags ou alterações no host. Falhas de inicialização devem ser registradas e corrigidas preservando as proteções.

## Referências
- https://www.electronjs.org/docs/latest/tutorial/security/
- https://www.electronjs.org/docs/latest/tutorial/sandbox/
- https://www.electronjs.org/docs/latest/tutorial/esm
