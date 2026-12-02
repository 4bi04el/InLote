# Contribuir

InLote está em Alpha funcional e sua distribuição pública ainda está em preparação. Contribuições devem manter a documentação e as afirmações de produto alinhadas ao comportamento verificável no código.

## Antes de propor uma mudança

- Consulte o README, [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md) e as decisões em `docs/decisions/`.
- Descreva o comportamento observado, a mudança proposta e como ela pode ser verificada.
- Para mudanças que alterem armazenamento, IPC, esquema de documento ou limites de segurança, explique migração e compatibilidade.
- Não inclua dados reais de usuários, caminhos pessoais, credenciais, tokens, logs privados ou screenshots de perfis antigos. Use fixtures sintéticas.

## Desenvolvimento local

Os comandos são os declarados em `package.json`. Com Node.js dentro da faixa de `engines` e dependências instaladas:

```bash
npm run dev
npm run typecheck
npm test
npm run build
```

Os cenários smoke e o comando agregado `npm run check` estão listados no README. Smokes Electron/Playwright dependem de ambiente gráfico; descreva claramente quando essa validação não puder ser feita. Os comandos acima são instruções de contribuição e não representam testes executados nesta etapa.

## Dependências, conteúdo e licenças

Não adicione dependências nem recursos de terceiros sem registrar origem, versão e licença para revisão. Preserve avisos legais existentes. O código próprio está sob a [licença MIT](LICENSE), aprovada pelo titular. Ao propor uma contribuição própria, confirme que tem direito de disponibilizá-la sob MIT. Fontes OFL e código de terceiros conservam suas licenças; não remova copyrights ou atribuições. Veja [procedência e licenças](docs/provenance-and-licenses.md).

## Revisão

Uma proposta deve incluir resumo, motivação, arquivos afetados e evidência proporcional à mudança. Não marque uma funcionalidade como validada apenas por compilar: informe se a cobertura é de teste automatizado, smoke ou homologação gráfica.
