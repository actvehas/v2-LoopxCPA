# Tech Stack — LoopX CPA (SaaS local-first)

> Decisões de stack concretas, ancoradas em `docs/prd.md` §6 e `docs/architecture.md` §9.
> Princípio: **primitivas nativas do runtime** para evitar escolhas de biblioteca desnecessárias (No Invention).

## App local

| Camada | Escolha | Motivo |
|---|---|---|
| Runtime | **Bun** (≥ 1.3) | PRD/arquitetura já fixam Bun; `bun --compile` para empacotar multi-plataforma |
| Linguagem | **TypeScript** | tipos ajudam no contrato das 5 entidades; Bun executa `.ts` nativamente |
| Banco local | **SQLite via `bun:sqlite`** | fonte de verdade (ADR-0002); driver nativo do Bun, zero dependência externa |
| Servidor/UI | **`Bun.serve`** (HTTP em localhost) | app = CLI que serve UI local (ADR-0001); sem framework web externo na fundação |
| Testes | **`bun test`** | runner nativo, zero config |
| Lint/format | **`bun` + tsc `--noEmit`** (typecheck) | typecheck como gate; formatador a decidir se necessário |

## Nuvem (fina — épicos posteriores)

- **Supabase** (Auth + Postgres + RLS + Storage) — espelho de metadados.
- **Vercel** — portal/billing.
- **Sentry** — telemetria de quebra do Flow.

## Motores externos (BYO, local)

- **Google Flow (Veo 3.1 r2v)** via Chrome CDP local (Épico 1).
- **Claude CLI** (`claude -p`) ou Anthropic API key — LLM Provider plugável (ADR-0004).
- **ffmpeg / whisper** — Media Engine.

## Não-decidido ainda (evitar invenção)

- Framework de UI rica (se/quando a UI passar de HTML servido simples) → decisão do @architect/@ux.
- Driver/ORM de Postgres na nuvem → definido no Épico 8 (Sync Agent).
- Provedor de pagamento (Stripe?) → Épico 8, pendência do PRD.
