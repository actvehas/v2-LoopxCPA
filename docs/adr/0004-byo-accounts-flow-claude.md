# ADR-0004 — BYO accounts (Flow + Claude) com execução local

**Status:** Aceito

## Decisão
Usuário conecta a própria conta Flow e a própria conta Claude. Execução 100% local. Nenhuma credencial no servidor. LLM Provider plugável: `claude -p` (default, $0) ou Anthropic API key.

## Razão
Mantém sessão/cookies/reCAPTCHA (Flow) e login (Claude) na máquina do dono. Risco de ToS e dependência de conta ficam com o usuário, não na infra do SaaS.

## Consequências
- (+) Zero custo de LLM/vídeo pra plataforma; sem passivo de credenciais.
- (−) Onboarding exige o usuário configurar duas contas locais.
