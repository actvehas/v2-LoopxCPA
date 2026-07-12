# Arquitetura — LoopX CPA (SaaS local-first)

> Autor: Aria (Architect, AIOX) · Status: **Draft para revisão** · Base: LoopX-CPA (pipeline local existente)
> Produto: SaaS de criativos de venda em vídeo — VSL → copy → prompts → Flow → edição → agendar.

---

## 1. Princípio arquitetural (a decisão-mãe)

**Local-first com nuvem fina.** O dashboard mora onde o motor mora.

Três motores estão presos à máquina do usuário por natureza (conta própria + dados locais):

1. **Flow** — automação de navegador, conta Flow do usuário, reCAPTCHA gerado na página viva.
2. **Claude** — motor de copy/prompts via `claude -p` (assinatura do usuário) — BYO account.
3. **Mídia + ffmpeg/whisper** — vídeo e edição ficam na máquina; mídia nunca sobe pra nuvem.

Com os três motores locais, **a nuvem não executa nada operacional** — ela cuida de identidade, licença e sincronia de metadados. Colocar o painel na Vercel exigiria um agente local de qualquer forma (a UI cloud não toca arquivos/Chrome/CLI locais), duplicando superfícies. Logo: **app local serve o dashboard; a nuvem é fina.**

---

## 2. Visão de contexto (C4 nível 1)

```
┌──────────────────────────────────────────────────────────────┐
│                      MÁQUINA DO USUÁRIO                       │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │  APP LOCAL (CLI → serve UI em localhost)                │  │
│  │                                                        │  │
│  │   Dashboard (localhost:4445)                           │  │
│  │   ├─ Flow Worker  ── CDP ──▶  Chrome (conta Flow BYO)  │  │
│  │   ├─ LLM Provider ── exec ──▶  claude -p (conta BYO)   │  │
│  │   ├─ Media Engine ── exec ──▶  ffmpeg / whisper        │  │
│  │   └─ Repository   ── r/w ───▶  SQLite (fonte de verdade)│  │
│  └───────────────┬────────────────────────────────────────┘  │
└──────────────────┼───────────────────────────────────────────┘
                   │ (sync assíncrono — só METADADOS, nunca mídia)
                   ▼
┌──────────────────────────────────────────────────────────────┐
│                   NUVEM FINA (control plane)                 │
│   Supabase: Auth · Postgres (espelho de metadados, RLS)      │
│             Storage (assets compartilhados: swipe/banco)      │
│   Vercel:   Portal de conta + download + billing             │
│   Extras:   Licença (token assinado offline) · Sentry · updates│
└──────────────────────────────────────────────────────────────┘
```

**Regra de ouro do dado:** metadados sincronizam; **mídia (vídeos, áudios, `final.mp4`) nunca sai da máquina.**

---

## 3. Componentes do app local

| Componente | Responsabilidade | Origem no LoopX-CPA |
|---|---|---|
| **Dashboard server** | Serve a UI em `localhost`, orquestra jobs, status | `cpa-server.js` (reaproveitável) |
| **Repository** | CRUD de perfis, criativos, fila, VSLs, banco; estado de fase **explícito** | refatorar `cpa-sync.js` → interface |
| **Flow Worker** | Submit r2v (personagem + reCAPTCHA) + download, contra Chrome local via CDP | `cpa-flow-submit-api.js` (tirar AdsPower/M1) |
| **LLM Provider** | Gera copy/prompts; plugável: Claude CLI (default) ou Anthropic API | `spawn('claude', ['-p'...])` no server |
| **Media Engine** | Trim de silêncio, legendas (whisper), corte, montagem (ffmpeg) | `cpa-edit*.sh`, `cpa-transcrever-ref.sh` |
| **Sync Agent** | Espelha metadados SQLite ↔ Supabase; last-write-wins | novo |
| **License Client** | Valida token de licença assinado, com validade offline | novo |
| **Updater** | Auto-update do app/worker (crítico: Flow quebra junto) | novo |

---

## 4. Arquitetura de dados

### 4.1 Fonte de verdade: SQLite local
Motivo (confiabilidade): o app **nunca para** sem rede; escritas locais instantâneas; outage da nuvem não perde dado nem bloqueia ação. Ver [ADR-0002](adr/0002-sqlite-source-of-truth.md).

### 4.2 Da inferência-por-arquivo para estado explícito
Hoje a *fase* de um criativo é inferida por "existe o arquivo X?" (`detectPhase`). Migrar para **coluna/evento de fase explícito** — mais confiável, habilita histórico, retry idempotente e webhook.

Fases (mantidas): `0 Fila · 1 Copy · 2 TTS · 3 Cenas · 4 Prompts · 5 Visual · 6 Editado · 7 Publicado`.

### 4.3 Esboço de schema (SQLite local = Postgres nuvem)
```
users        (id, email, ...)                         -- nuvem; local guarda o próprio
profiles     (id, user_id, name, format, lang,
              flow_project_id, flow_character,
              media_type, edit_style, ...)
creatives    (id, profile_id, ep, titulo, phase,
              cat, published, updated_at)
queue        (id, profile_id, ep, titulo, copy, added_at)
vsls         (id, user_id, nicho, name, content_ref)
banco        (id, user_id, nicho, slug, meta_json, engajamento_pct)
media_refs   (id, creative_id, kind, local_path)      -- SÓ caminho local, nunca o binário
sync_state   (entity, id, updated_at, dirty)
```
**Mídia:** `media_refs` guarda **caminho local**; o binário vive no disco do usuário. Supabase Storage só pra **assets compartilhados** (swipe file/banco), se desejado.

### 4.4 Sync (metadados)
- Espelho assíncrono SQLite → Supabase (Postgres) com `updated_at` + last-write-wins.
- **RLS por `user_id`** é a fronteira multi-tenant na nuvem.
- Conflitos multi-device: raros (tool ~single-user); resolvidos por timestamp.

---

## 5. O motor Flow (desacoplado de AdsPower/M1)

### Antes (LoopX-CPA)
`cpa-gerar-e-submeter.sh` → `scp`/`ssh` pro host `m1` → AdsPower + `cpa-flow-submit-api.js` → download via `ssh` + `rsync`.

### Depois (SaaS local)
- **Sem M1, sem ssh, sem AdsPower.** O Flow Worker conecta num **Chrome local** com `--remote-debugging-port` (perfil dedicado, logado na conta Flow do usuário).
- **Submit r2v mantido integralmente** — token + `grecaptcha.enterprise.execute` + `referenceEntities:[{entityId}]`, resolvendo o personagem pelo nome. reCAPTCHA **preservado** (roda no contexto da página).
- **Download local** — `fetch` autenticado dentro da página escreve `Cenas/(Cena_NNN).mp4`.
- **Contrato de fronteira:** o motor produz `Cenas/(Cena_NNN).mp4|jpg`. Todo o resto (edição, montagem) só lê a pasta → o motor é trocável sem tocar no pipeline.

---

## 6. BYO accounts (Flow + Claude)

Mesmo padrão pros dois: **conta do usuário, execução local, zero credencial no servidor.**

- **Flow:** Chrome logado + CDP. Sessão/cookies/reCAPTCHA nunca tocam a nuvem.
- **Claude:** `LLM Provider` plugável — `claude -p` (assinatura, $0, default) **ou** Anthropic API key (opcional). Igual ao que já roda hoje.

Consequência: o risco de ToS e a dependência de conta ficam **na máquina do dono da conta**, não na infra do SaaS.

---

## 7. Licença / billing (o único ponto que a nuvem precisa garantir)

- Portal Vercel: cadastro, pagamento, download do app.
- **Token de licença assinado (JWT) com validade offline** (ex.: N dias). Um blip da nuvem **não tranca** quem já pagou.
- App revalida em background; expira só se ficar offline além da janela.

---

## 8. Riscos (registro honesto)

| # | Risco | Severidade | Mitigação |
|---|---|---|---|
| R1 | **ToS do Google Flow** — automação viola termos; SaaS *vende* a ferramenta que induz a violação | Alta (jurídico/negócio) | Decisão do dono tomada (seguir sabendo). BYO account move risco operacional pro usuário; considerar Veo API oficial como modo "limpo" futuro |
| R2 | **Fragilidade do Flow** — mudança de DOM/endpoint quebra **todos os clientes juntos** | Alta | Seletores/endpoints isolados; **canal de auto-update rápido** do worker; telemetria (Sentry) pra detectar quebra em massa |
| R3 | reCAPTCHA + headless — Flow implica com headless puro | Média | Chrome com display virtual (Xvfb no Linux) ou janela real |
| R4 | Conflito de sync multi-device | Baixa | last-write-wins + `updated_at`; tool ~single-user |
| R5 | Distribuição/empacotamento vira o coração do produto | Média | Base já existe (`bun --compile` + trava de máquina validados) |
| R6 | Suporte quando Flow muda | Média | Update forçado + versão mínima suportada checada no boot |

---

## 9. Stack proposta

- **App local:** Node/Bun, servidor `localhost` servindo a UI web atual; empacotado com `bun --compile` (multi-plataforma). *Desktop nativo (Tauri) só se "janela própria" virar requisito.*
- **Banco local:** SQLite.
- **Nuvem:** Supabase (Auth + Postgres + RLS + Storage), Vercel (portal/billing), Sentry (erros), canal de update.
- **Motor vídeo:** Google Flow (Veo 3.1 r2v) via CDP local. *Futuro opcional:* Veo API oficial (BYO key) como modo alternativo.
- **Motor texto:** Claude CLI (BYO) ou Anthropic API (BYO key).

---

## 10. Decisões registradas (ADRs)

- [ADR-0001](adr/0001-local-first-vs-cloud-dashboard.md) — Dashboard local-first vs Vercel
- [ADR-0002](adr/0002-sqlite-source-of-truth.md) — SQLite como fonte de verdade + espelho Supabase
- [ADR-0003](adr/0003-flow-worker-cdp-local.md) — Flow via Chrome local (CDP), sem AdsPower/M1
- [ADR-0004](adr/0004-byo-accounts-flow-claude.md) — BYO accounts (Flow + Claude) com execução local
- [ADR-0005](adr/0005-licenca-token-offline.md) — Licença por token assinado com validade offline

---

## 11. Roadmap sugerido (fatias verticais)

1. **Extrair o motor Flow local** (do LoopX-CPA, sem M1) — reusa o pacote `veo-generator` que já compilamos como base.
2. **Repository + SQLite** — refatorar `cpa-sync.js` para interface; `VaultRepo` (dev) e `SqliteRepo` (prod).
3. **App local empacotado** — dashboard atual servido por CLI, `bun --compile`, auto-update.
4. **Nuvem fina** — Supabase Auth + espelho de metadados (RLS) + Sync Agent.
5. **Licença + portal** — token offline, portal Vercel, billing.
6. **Endurecimento** — telemetria de quebra do Flow, update forçado, versão mínima.

---

## 12. Pendências para as próximas decisões

- Formato final do app: CLI-serve-localhost (recomendado) vs desktop nativo.
- Escopo do "banco/swipe" compartilhado entre usuários (usa Supabase Storage?).
- Provedor de pagamento (Stripe? já usado em outros projetos LoopX).
- Estratégia de TTS (fase 2) no contexto SaaS — fora do escopo desta v1.
