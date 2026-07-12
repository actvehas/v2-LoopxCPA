# ADR-0001 — Dashboard local-first vs Vercel

**Status:** Aceito · **Contexto:** SaaS de criativos, cada usuário com conta Flow e Claude próprias.

## Decisão
O dashboard operacional roda **localmente** (CLI serve UI em localhost). Vercel só hospeda portal de conta/billing/download — **não** o painel de trabalho.

## Razão
Os três motores (Flow via Chrome, Claude via CLI, ffmpeg/whisper + mídia) são presos à máquina do usuário. Uma UI na nuvem não toca arquivos/Chrome/CLI locais → exigiria um agente local de qualquer forma, duplicando superfícies. O painel deve viver junto do motor.

## Consequências
- (+) Menos pontos de falha de rede; funciona offline; sem custo de servir mídia.
- (−) Empacotamento/auto-update viram centrais (mitigado: base `bun --compile` já existe).
