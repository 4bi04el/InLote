# Segurança

## Estado de divulgação

O procedimento previsto é o **Private vulnerability reporting do GitHub** no futuro repositório oficial. **Pendente:** o responsável deverá habilitar o recurso, verificar o recebimento e as notificações e definir a triagem antes da divulgação pública. O canal ainda não está disponível nesta cópia; nenhum endereço pessoal é publicado.

Após a habilitação, abra **Security → Advisories → Report a vulnerability** no repositório oficial e envie o relato privado. Inclua versão afetada, ambiente, impacto e passos de reprodução com dados sintéticos. O responsável deverá analisar o relato e coordenar a correção e a divulgação com quem reportou; não há prazo de resposta estabelecido nesta etapa.

Se o botão não estiver disponível, não publique detalhes em issues, discussões ou comentários públicos. Aguarde a disponibilização do canal privado indicado nesta política. A habilitação e a verificação de recebimento são pendências da futura publicação, não ações realizadas nesta etapa.

Referência: [configuração oficial do GitHub](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository).

## Escopo técnico conhecido

O aplicativo foi concebido para uso local. O processo Electron principal gerencia documentos e imagens sob o diretório `userData`; IPC usa contratos validados; a interface é executada com fronteiras de segurança Electron descritas em `docs/ARCHITECTURE.md`. Essas propriedades não substituem uma auditoria de segurança completa.

Não envie arquivos de usuário, documentos de templates, imagens privadas, credenciais, tokens, logs locais ou caminhos pessoais em relatos ou exemplos. Para reprodução, use dados sintéticos e remova metadados identificadores.

## Dependências

A revisão estática de licenças está em [procedência e licenças](docs/provenance-and-licenses.md); a revisão dos futuros instaladores permanece pendente. A documentação não declara uma auditoria atual de vulnerabilidades das dependências.
