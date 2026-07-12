# ADR-0005 — Licença por token assinado com validade offline

**Status:** Aceito

## Decisão
Licença/billing na nuvem (portal Vercel). App recebe um **JWT assinado com validade offline** (ex.: N dias). Revalida em background; expira só se ficar offline além da janela.

## Razão
Num app local-first, a checagem de licença é o único ponto que exige a nuvem. Token com validade offline evita que um blip da nuvem tranque quem já pagou — confiável e tolerante a queda.

## Consequências
- (+) Cliente pago nunca é bloqueado por instabilidade da nuvem.
- (−) Janela offline permite uso curto após cancelamento (aceitável).
