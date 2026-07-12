# Project Brief — LoopX CPA (SaaS local-first)

> Entrada para o PM (aiox-pm). Captura as decisões tomadas com o Architect (Aria) antes do PRD.
> Leia junto com `docs/architecture.md` e os ADRs em `docs/adr/`.

---

## 1. O que é

Transformar o **LoopX-CPA** (pipeline local existente de criativos de venda em vídeo) num **produto SaaS**. Fluxo do produto:

```
VSL → copy (multi-ângulo) → prompts de cena → vídeo no Google Flow (Veo 3.1 r2v)
    → edição automática (trim de silêncio + legendas + áudio) → agendar/publicar
```

Base de código existente: `~/Documents/LoopX-CPA` (dashboard `cpa-server.js` em localhost:4445, `cpa-sync.js` como camada de dados sobre vault Obsidian, `cpa-flow-submit-api.js` para o Flow).

## 2. Cliente-alvo e modelo

- Cada usuário opera com a **própria conta** do Google Flow (Ultra) e a **própria conta** do Claude.
- Produto pago (SaaS). Custo de LLM e de vídeo é do usuário (BYO account) → margem alta pra plataforma.

## 3. Decisões de arquitetura JÁ TOMADAS (não reabrir sem motivo)

1. **Local-first.** O app operacional roda na máquina do usuário (CLI que serve UI em localhost). Vercel só hospeda portal de conta/billing/download — não o painel. Motivo: os três motores (Flow, Claude, ffmpeg/whisper+mídia) são presos à máquina; a UI na nuvem não os toca. [ADR-0001]
2. **Motor Flow local, sem AdsPower/M1.** Chrome local com `--remote-debugging-port` (CDP), logado na conta Flow do usuário. reCAPTCHA preservado (roda na página). Contrato de fronteira: produz `Cenas/(Cena_NNN).mp4|jpg`. [ADR-0003]
3. **BYO accounts (Flow + Claude), execução 100% local.** LLM Provider plugável: `claude -p` (default, $0) ou Anthropic API key. Nenhuma credencial no servidor. [ADR-0004]
4. **Dados: SQLite local como fonte de verdade + espelho Supabase (metadados).** Mídia (vídeos/áudios) **nunca** sobe pra nuvem — só caminho local. RLS por usuário na nuvem. Fase do criativo vira **estado explícito** (hoje é inferida por arquivo). [ADR-0002]
5. **Licença por token assinado com validade offline.** Um blip da nuvem não tranca quem já pagou. [ADR-0005]

## 3-bis. Inventário COMPLETO do LoopX-CPA (8 abas do dashboard) — escopo v1 vs backlog

O dashboard atual (`cpa-server.js`, nav `['producao','agendar','perfis','vsls','copys','workbench','banco','copychief']`) tem 8 módulos. Para o SaaS ter "o LoopX inteiro, do dashboard ao final", o PRD deve cobrir **cada aba** com destino explícito. Decisão do dono:

| Aba | Função (scripts) | Destino v1 |
|---|---|---|
| 🎬 **Produção** | esteira do criativo (fases 0–7) | ✅ **v1** (espinha) |
| 👤 **Perfis** | criar perfil: espionar reels de referência → **extrair essência** (`extract-essence.sh`) → **gerar skill** (`gerar-skill-perfil.sh`); **setup de avatar/personagem** (`gerar-prompt-avatar.sh`, `sugerir-avatares.sh`) + vincular projeto Flow + personagem (nome = perfil) | ✅ **v1** — é a origem do personagem do r2v; sem isso o Flow Worker não roda |
| 📅 **Agendar** | agendar/publicar criativos prontos (`cpa-agendar.sh`) → fase 7 Publicado | ✅ **v1** — é o "final" da esteira ponta a ponta |
| 📄 **VSLs** | ingerir/transcrever VSL (`cpa-transcrever-ref.sh`), analisar (`cpa-vsl-analyze.sh`, `cpa-sugestoes-vsl.sh`) | ✅ **v1** — entrada da esteira |
| ✍️ **Copys** | gerar copy multi-ângulo (`gerar-copys.sh`) e **promover copy boa → Produção** | ✅ **v1** |
| 🧠 **Copy Chief** | **o MÉTODO de copy** (playbook Amanda: 7 alavancas, Método 25, disparo de dopamina, CTA) — `copychief-ui.js` + `config/conhecimento-base-*.md`. IA pesquisa/analisa/QA; frase final é humana. | ✅ **v1** — é o motor da etapa Copy (reclassificado de backlog) |
| 🏦 **Banco** | swipe file: espionar reels (`espionar-reels.sh`) → extrair estrutura (`cpa-extrair-estrutura.sh`, `cpa-blueprint.sh`) → guardar (`cpa-banco-add.sh`) | 🔵 **backlog** |
| 🔁 **Workbench** | protótipo/experimentação (`workbench-proto-server.js`) | 🔵 **backlog** |

**Consequência p/ o PRD:** adicionar FRs para **Perfil/onboarding** (persona + mundo visual + personagem Flow + palavra-chave), **Agendar/publicar** (fase 7), **Copy Chief** (método de copy, v1) e a **Biblioteca de Essências de VSL** (asset guardado e reusável). Banco e Workbench entram na §3.2 (backlog). **Ver `docs/domain-model.md`** — modelo das 5 entidades (Essência da VSL · Perfil/Persona · Referência visual · Copy · Cenas) que desfaz a confusão atual de "referência de copy vs referência visual". O PRD deve refletir esse modelo.

## 4. Restrições e não-objetivos (v1)

- **Mídia fica na máquina do usuário.** A nuvem só guarda metadados. (Decisão do dono.)
- **App = CLI que sobe servidor local e abre o navegador** (não desktop nativo por ora).
- **TTS (fase 2) fora do escopo da v1** — priorizar copy → prompts → Flow → edição.
- **Backlog consciente (não é omissão):** Banco/swipe, Copy Chief, Workbench, Veo API oficial, desktop nativo, colaboração multi-usuário.
- Multi-device é secundário (tool ~single-user); sync por last-write-wins basta.

## 5. Risco assumido (decisão do dono: seguir sabendo)

Automatizar o Google Flow **viola os termos** do Google, independente de a conta ser do usuário. Num SaaS, a plataforma **vende** a ferramenta que induz a violação. O dono decidiu **prosseguir ciente do risco**. Implicações que o PRD deve endereçar:
- BYO account move o risco operacional (banimento) pro usuário.
- **Fragilidade:** mudança de DOM/endpoint do Flow quebra todos os clientes juntos → o produto precisa de **auto-update rápido do worker** e telemetria de quebra.
- Considerar (backlog, não v1): Veo API oficial como modo "limpo" alternativo.

## 6. Stack decidida

- App local: Node/Bun, UI web servida em localhost, empacotado com `bun --compile` (multi-plataforma), com trava de máquina (já prototipada).
- Banco local: SQLite. Nuvem: Supabase (Auth + Postgres + RLS + Storage), Vercel (portal), Sentry (erros).
- Motor vídeo: Google Flow (Veo 3.1 r2v) via CDP local. Motor texto: Claude CLI ou Anthropic API (BYO).

## 7. Ativo reaproveitável (importante pro roadmap)

Já existe um pacote **`veo-generator`** compilado (Flow via CDP local, sem AdsPower/M1, com trava de máquina e binários multi-plataforma via `bun --compile`). É a **semente literal** do Flow Worker — a fatia 1 do roadmap parte dele, não do zero. Fica em `~/Desktop/veo-generator-*.zip` e no scratchpad da sessão.

## 8. O que o PM deve produzir

- `docs/prd.md` — PRD com: objetivo, personas, escopo do MVP, épicos, critérios de sucesso, e o **limite v1 vs backlog**.
- **Cobrir as 8 abas do §3-bis** com destino explícito. Em especial, adicionar FRs que faltavam:
  - **Perfil/onboarding (v1):** espionar reels de referência → extrair essência → gerar skill do perfil → setup de avatar/personagem → vincular projeto Flow + personagem (nome do personagem = nome do perfil). É pré-requisito do Flow r2v.
  - **Agendar/publicar (v1):** agendar criativos prontos e publicar → transição para fase 7 Publicado (o "final" da esteira ponta a ponta).
  - **VSL ingest/transcrição (v1)** e **promover copy → Produção (v1):** tornar explícitos.
  - **Banco/swipe, Copy Chief, Workbench (backlog):** registrar em §3.2 como decisão consciente.
- Sequência de épicos revista (roadmap da arquitetura §11 + as 2 fatias novas). Sugestão de ordem:
  (1) motor Flow local → (2) Repository+SQLite → (**novo**) Perfil/onboarding (essência→skill→avatar→vínculo Flow) → esteira Produção (copy→prompts→Flow→edição) → (**novo**) Agendar/publicar → (3) app empacotado+auto-update → (4) nuvem fina Supabase → (5) licença+portal → (6) endurecimento.
  *O @po/@architect podem reordenar, mas Perfil precisa vir ANTES da Produção (sem personagem não há r2v), e Agendar fecha a esteira.*
- Endereçar explicitamente o risco R1/R2 (ToS + fragilidade) como requisito não-funcional (auto-update, versão mínima, telemetria).

## 9. Fluxo de trabalho AIOX a partir daqui

pm (este passo, PRD) → data-engineer (schema Supabase + RLS) → sm (stories) → dev → qa → devops.
