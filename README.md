# LoopX CPA — SaaS (workspace AIOX)

Projeto do SaaS local-first de criativos de venda em vídeo, derivado do LoopX-CPA.
Este repositório é um **workspace AIOX**: os agentes de desenvolvimento (PM, Architect, Dev, QA...) vivem aqui e leem/escrevem em `docs/`.

---

## Como dar andamento (fluxo AIOX)

Abra uma sessão do Claude **dentro desta pasta** (é obrigatório — os agentes só carregam a partir daqui):

```bash
cd ~/Documents/LoopX-CPA-SaaS
claude
```

Na sessão, digite `/` e escolha o agente (ex.: `/AIOX:agents:pm`). Ordem do fluxo:

| Passo | Agente | Produz |
|---|---|---|
| 1 | `pm` | `docs/prd.md` (PRD) |
| 2 | `data-engineer` | schema Supabase + RLS + migrations |
| 3 | `sm` | `docs/stories/*` |
| 4 | `dev` | código |
| 5 | `qa` | quality gate |
| 6 | `devops` | repo, CI/CD, releases |

**Próximo passo agora = PM.** Peça a ele:

> "Leia `docs/project-brief.md` e `docs/architecture.md` e crie o PRD (`docs/prd.md`), respeitando os limites v1 do brief."

---

## Mapa do repositório

```
LoopX-CPA-SaaS/
├── .aiox-core/       Framework AIOX (agentes, tasks, templates) — não editar à mão
├── .claude/          Agentes/comandos Claude (aiox-pm, aiox-architect, ...)
├── core-config.yaml  Paths que os agentes leem (docs/prd.md, docs/architecture.md)
├── AGENTS.md         Regras do projeto para agentes CLI
└── docs/
    ├── project-brief.md   ★ Decisões da fase de descoberta (ler primeiro)
    ├── architecture.md    Arquitetura do sistema (Aria)
    ├── adr/0001..0005     Decisões arquiteturais registradas
    └── prd.md             (a ser criado pelo PM)
```

## O que já foi decidido (resumo)

Produto **local-first**: app local (CLI serve UI em localhost) faz Flow + Claude + edição; nuvem fina (Supabase) só guarda **metadados** (mídia nunca sobe); cada usuário usa **conta própria** de Flow e Claude (BYO); banco **SQLite** local como fonte de verdade + espelho Supabase com RLS; licença por token offline; Vercel só como portal.

Detalhes e justificativas: `docs/architecture.md` + `docs/adr/`. Contexto completo da discussão: `docs/project-brief.md`.

## Ativo reaproveitável

O Flow Worker parte do pacote **`veo-generator`** já compilado (Flow via CDP local, sem AdsPower/M1, com trava de máquina e binários multi-plataforma via `bun --compile`) — `~/Desktop/veo-generator-*.zip`. É a fatia 1 do roadmap, não parte do zero.

## Risco assumido

Automatizar o Google Flow viola os termos do Google. O dono decidiu prosseguir ciente. O produto precisa de auto-update rápido do worker e telemetria (mudança no Flow quebra todos os clientes juntos). Ver `docs/architecture.md` §8 (registro de riscos).
