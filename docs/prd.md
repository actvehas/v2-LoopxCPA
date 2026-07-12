# PRD — LoopX CPA (SaaS local-first)

> Autor: Morgan (PM, AIOX) · Status: **Draft para validação (@po)** · Data: 2026-07-11
> Fontes: `docs/project-brief.md`, `docs/architecture.md`, ADRs `docs/adr/0001..0005`.
> Próximo passo no fluxo AIOX: @data-engineer (schema Supabase + RLS) → @sm (stories).

---

## 1. Objetivo

Transformar o pipeline local **LoopX-CPA** num **produto SaaS** que permite a um criador operar a esteira completa de criativos de venda em vídeo — **VSL → copy multi-ângulo → prompts de cena → vídeo (Google Flow / Veo 3.1 r2v) → edição automática → agendar/publicar** — a partir da própria máquina, com as próprias contas (BYO Flow + Claude).

**Proposta de valor:** a plataforma vende a ferramenta e a orquestração; o usuário traz e paga suas contas de LLM e vídeo (BYO), o que dá **margem alta** à plataforma e mantém **zero credencial no servidor**.

**Princípio-mãe (não reabrir):** *local-first com nuvem fina* — o dashboard mora onde o motor mora; a nuvem só cuida de identidade, licença e sincronia de metadados. [ADR-0001]

---

## 2. Personas

| Persona | Descrição | Necessidade central |
|---|---|---|
| **Operador solo (primário)** | Criador/afiliado que roda vários canais/nichos de VSL em vídeo. Já tem conta Google Flow (Ultra) e Claude. | Produzir muitos criativos com pouco atrito, sem gerenciar infra, mantendo mídia na própria máquina. |
| **Dono da plataforma (secundário)** | Nós — quem opera o SaaS. | Distribuir/atualizar o app, licenciar, detectar quebra do Flow em massa, sem tocar em mídia/credenciais do usuário. |

Fora de persona na v1: equipes multi-usuário colaborando no mesmo criativo (multi-device é secundário, resolvido por last-write-wins).

---

## 3. Escopo do MVP (v1)

> Cobertura das abas do dashboard (brief §3-bis + domain-model §6): v1 = **Biblioteca de Essências (VSLs), Perfis, Criativo (com CopyChief embutido), Produção, Agendar**; backlog consciente = **Banco, Workbench**.

### 3.0 Modelo de domínio (base do redesenho — domain-model.md)
O produto se organiza em torno de **5 entidades**, desfazendo a "salada" atual (referência de copy vs referência visual no mesmo lugar):

| # | Entidade | Onde vive | Regra-chave |
|---|---|---|---|
| 1 | **Essência da VSL** | Biblioteca de Essências (asset nomeado, próprio) | **sanitizada** (zero produto/marca/doutor/pessoas) · **reusável sem reler a VSL** (extrai 1×, guarda) |
| 2 | **Perfil (Persona)** | no Perfil | persona fixa (identidade + mundo visual + personagem Flow + palavra-chave do CTA). **Alvo da transposição.** Sem referência visual aqui. |
| 3 | **Referência visual** | por Criativo | é pra **transpor**, nunca clonar |
| 4 | **Copy** | por Criativo | feita com Essência + Persona + método **CopyChief** + CTA; passa por **aprovação** |
| 5 | **Cenas** | por Criativo | transpõe a referência visual → mundo da persona, guiada pela copy; passa por **aprovação** |

**O "casamento" = o Criativo**, que liga: uma Essência (da biblioteca) + um Perfil + uma Referência visual + a Copy aprovada → gera prompts de cena → Flow r2v (personagem = persona).

### 3.1 Dentro do escopo
1. **Perfil / onboarding** (aba Perfis): definir a persona — identidade + mundo visual + setup de avatar/personagem + vínculo projeto Flow + **palavra-chave do CTA (padrão)**; nome do personagem = nome do perfil. **Pré-requisito do Flow r2v. A referência visual NÃO vive aqui** (é do Criativo).
2. **Biblioteca de Essências** (aba VSLs): ingerir/transcrever a VSL → **extrair + sanitizar** → guardar a **Essência nomeada e reusável** (sem reler a VSL a cada uso).
3. **Criativo — o casamento** (tela central): escolher Essência + Perfil, colar a **Referência visual**, gerar **Copy via CopyChief** → aprovar → gerar **Cenas transpostas** → aprovar → Produção.
4. **CopyChief como método (v1)**: playbook (7 alavancas, Método 25, disparo de dopamina, estrutura invisível, CTA). A IA pesquisa/analisa/faz QA; a frase psicológica final é do humano. É o **motor da etapa Copy** dentro do Criativo, não uma aba isolada de conhecimento.
5. **Motor Flow local** via CDP (Chrome logado na conta do usuário, `--remote-debugging-port`), sem AdsPower/M1, reCAPTCHA preservado. Contrato de fronteira: produz `Cenas/(Cena_NNN).mp4|jpg`. [ADR-0003]
6. **Edição automática** (aba Produção): trim de silêncio + legendas (whisper) + montagem (ffmpeg) → `final.mp4` local.
7. **Agendar / publicar** (aba Agendar): agendar criativos prontos e publicar → transição para fase `7 Publicado`. É o "final" da esteira ponta a ponta.
8. **LLM Provider plugável**: `claude -p` (default, $0) ou Anthropic API key. BYO, execução local. [ADR-0004]
9. **Repository + SQLite** como fonte de verdade, com **estado de fase explícito** (substituindo `detectPhase` por arquivo). [ADR-0002]
10. **App empacotado** (CLI que sobe servidor local e abre o navegador) via `bun --compile`, multi-plataforma, com trava de máquina e **auto-update**.
11. **Nuvem fina**: Supabase Auth + espelho de **metadados** (RLS por `user_id`) + Sync Agent. **Mídia nunca sobe.**
12. **Licença + portal**: token JWT assinado com **validade offline**, portal Vercel (cadastro, pagamento, download). [ADR-0005]
13. **Endurecimento de risco**: telemetria de quebra do Flow (Sentry), update forçado, versão mínima suportada.

### 3.2 Fora do escopo v1 — Backlog (decisão consciente, não omissão)
- **Banco / swipe file** (aba Banco): espionar reels → extrair estrutura/blueprint → guardar. Backlog.
- **Workbench** (aba Workbench): protótipo/experimentação. Backlog.
- **TTS (fase 2 do pipeline)** — não entra na v1. Prioridade é copy → prompts → Flow → edição.
- **Veo API oficial** como modo "limpo" alternativo — backlog (mitigação futura de R1).
- **Desktop nativo (Tauri / "janela própria")** — só se virar requisito; v1 é CLI-serve-localhost.
- **Colaboração multi-usuário / resolução de conflito avançada** — v1 é ~single-user, last-write-wins.
- **Supabase Storage para banco/swipe compartilhado** — opcional, decidir depois (Pendência §12 da arquitetura).

### 3.3 Não-objetivos
- A nuvem **não executa** nada operacional (nem Flow, nem Claude, nem ffmpeg).
- **Mídia (vídeos/áudios/`final.mp4`) nunca sai da máquina do usuário** — a nuvem guarda só `media_refs` (caminho local).
- Nenhuma credencial de Flow/Claude no servidor.

---

## 4. Épicos (sequência = roadmap de fatias verticais da arquitetura §11 + as 2 fatias novas)

> A ordem é intencional: cada épico entrega uma fatia utilizável e destrava a próxima. Épicos 1–10 = v1.
> **Restrições de ordem (brief §8):** Perfil e Essência precisam vir **antes** do Criativo (sem persona/personagem não há r2v); Agendar **fecha** a esteira.

### Épico 1 — Motor Flow local
Extrair o Flow Worker do LoopX-CPA, desacoplado de AdsPower/M1, conectando a Chrome local via CDP. **Semente literal:** partir do pacote `veo-generator` já compilado (não do zero).
- Submit r2v íntegro (token + `grecaptcha.enterprise.execute` + `referenceEntities`, personagem por nome).
- Download autenticado dentro da página → `Cenas/(Cena_NNN).mp4|jpg`.
- Contrato de fronteira estável (o resto do pipeline só lê a pasta).

### Épico 2 — Repository + SQLite
Refatorar `cpa-sync.js` para uma interface `Repository`; implementar `SqliteRepo` (prod) e manter `VaultRepo` (dev). Migrar fase inferida-por-arquivo → **coluna/evento de fase explícito** (habilita histórico, retry idempotente, webhook).

### Épico 3 — Perfil / persona *(aba Perfis)*
A origem do personagem do r2v: sem perfil, o Flow Worker não roda. **Precede a Produção.**
- Definir persona: identidade + **mundo visual dela** + setup de avatar/personagem (`gerar-prompt-avatar.sh`, `sugerir-avatares.sh`).
- **Palavra-chave do CTA (padrão)** — geralmente do mecanismo da solução (editável por Copy).
- **Vincular projeto Flow + personagem** (nome do personagem = nome do perfil), consumido pelo `referenceEntities` do Épico 1.
- **Correção estrutural:** referência visual **não** vive no Perfil (passa a ser do Criativo).

### Épico 4 — Biblioteca de Essências de VSL *(aba VSLs)*
Extração da VSL como asset reusável — desfaz a releitura por token.
- Ingerir/transcrever VSL (`cpa-transcrever-ref.sh`) e analisar (`cpa-vsl-analyze.sh`, `cpa-sugestoes-vsl.sh`).
- **Extrair + sanitizar** (público, mecanismo do problema/solução, provas, objeções, ângulos) — **zero produto/marca/doutor/pessoas**, revisável.
- **Guardar Essência nomeada** na biblioteca; reusável em N copies **sem reler a VSL**.

### Épico 5 — Criativo (o casamento) + CopyChief + Cenas *(tela central)*
A espinha do produto: liga as entidades e vai até `final.mp4`.
- Casar **Essência (da biblioteca) + Perfil + Referência visual** (link colado no Criativo).
- **Copy via CopyChief** (7 alavancas, Método 25, disparo de dopamina, estrutura invisível, CTA): IA pesquisa/analisa/faz QA, humano dá a frase final → **aprovação**.
- **Cenas transpostas**: referência visual → mundo da persona, guiada pela copy (modo `adaptar`/`estrutura` de `gerar-copys.sh`) → **aprovação**.
- Prompts de cena → Flow Worker (Épico 1) → edição automática → `final.mp4`.

### Épico 6 — Agendar / publicar *(aba Agendar)*
Fecha a esteira: agendar criativos prontos e publicar (`cpa-agendar.sh`) → transição para fase `7 Publicado`.

### Épico 7 — App local empacotado + auto-update
Dashboard atual (`cpa-server.js`) servido por CLI em `localhost`, empacotado com `bun --compile` multi-plataforma, trava de máquina, e **canal de auto-update** (crítico: quando o Flow muda, todos atualizam juntos).

### Épico 8 — Nuvem fina (Supabase)
Supabase Auth + Postgres como espelho de metadados, **RLS por `user_id`**, e **Sync Agent** (SQLite ↔ Supabase, last-write-wins por `updated_at`). Mídia excluída do sync por design.

### Épico 9 — Licença + Portal
Portal Vercel (cadastro, pagamento, download do app) + **License Client**: valida JWT assinado com validade offline; revalida em background; expira só se ficar offline além da janela.

### Épico 10 — Endurecimento
Telemetria de quebra do Flow (Sentry) para detectar falha em massa, **update forçado**, e **versão mínima suportada** checada no boot.

---

## 5. Requisitos funcionais (FR)

- **FR-1** O usuário conecta o app à sua conta Flow via Chrome local logado (CDP); nenhuma credencial sai da máquina.
- **FR-2 (Perfil)** O usuário define uma persona: identidade + **mundo visual** + setup de avatar/personagem (sugestão + prompt de avatar) + **palavra-chave do CTA (padrão)**.
- **FR-3 (Perfil)** O usuário **vincula projeto Flow + personagem**, com **nome do personagem = nome do perfil**; esse vínculo alimenta o `referenceEntities` do r2v. *(Pré-requisito do Flow Worker.)* A referência visual **não** é armazenada no Perfil.
- **FR-4 (Essência)** O app ingere e transcreve uma VSL, **extrai a Essência** (público, mecanismo do problema/solução, provas, objeções, ângulos) e a **sanitiza** — removendo produto/marca/oferta/doutor/nomes de pessoas, de forma revisável.
- **FR-5 (Essência)** A Essência é **guardada como asset nomeado** na Biblioteca de Essências e **reusável em N copies sem reler a VSL**.
- **FR-6 (Criativo)** O usuário cria um Criativo casando **Essência (da biblioteca) + Perfil + Referência visual** (link do vídeo colado no Criativo).
- **FR-7 (Copy/CopyChief)** O app gera a Copy via método CopyChief (7 alavancas, Método 25, disparo de dopamina, estrutura invisível, CTA) usando Essência + Persona; a IA pesquisa/analisa/faz QA e o humano define a frase psicológica final. A Copy passa por **aprovação** antes de seguir.
- **FR-8 (CTA)** A palavra-chave do CTA vem por padrão do Perfil e é **editável por Copy** (sobrescreve quando necessário).
- **FR-9 (Cenas)** O app gera **Cenas transpondo** a referência visual para o mundo da persona, guiado pela Copy (modo `adaptar`/`estrutura`); as Cenas passam por **aprovação**.
- **FR-10** O app gera prompts de cena a partir das Cenas aprovadas.
- **FR-11** O Flow Worker submete r2v e baixa `Cenas/(Cena_NNN).mp4|jpg` respeitando o contrato de fronteira.
- **FR-12** O Media Engine executa trim de silêncio, legendas (whisper) e montagem (ffmpeg) produzindo `final.mp4` local.
- **FR-13 (Agendar/publicar)** O usuário agenda um criativo pronto e publica, promovendo-o à fase `7 Publicado` — fechando a esteira ponta a ponta.
- **FR-14** Cada criativo tem **fase explícita** persistida (`0 Fila · 1 Copy · 2 TTS · 3 Cenas · 4 Prompts · 5 Visual · 6 Editado · 7 Publicado`); transições geram histórico e permitem retry idempotente.
- **FR-15** O Repository faz CRUD das entidades (`profiles`, `essencias`, `creatives`, `queue`, `media_refs`, …) em SQLite local.
- **FR-16** O Sync Agent espelha **apenas metadados** para o Supabase; `media_refs` guarda só caminho local.
- **FR-17** O portal permite cadastro, pagamento e download do app empacotado.
- **FR-18** O app valida licença por token offline e continua operando dentro da janela de validade sem rede.
- **FR-19** O app se auto-atualiza e checa versão mínima suportada no boot.

> **Nota (fase 2, backlog):** `2 TTS` permanece como fase reservada no modelo de dados (FR-14), mas **sem implementação na v1**.

---

## 6. Requisitos não-funcionais (NFR) — inclui mitigação de R1/R2

- **NFR-1 (Confiabilidade / offline-first):** o app nunca para sem rede; escritas locais instantâneas; outage da nuvem não perde dado nem bloqueia ação. [ADR-0002]
- **NFR-2 (Privacidade de mídia):** vídeos/áudios/`final.mp4` **nunca** sobem para a nuvem — invariante de arquitetura, testável.
- **NFR-3 (Segurança BYO):** zero credencial de Flow/Claude no servidor; sessão/cookies/reCAPTCHA nunca tocam a nuvem.
- **NFR-4 (Isolamento multi-tenant):** RLS por `user_id` é a fronteira na nuvem.
- **NFR-5 — Mitigação R2 (fragilidade do Flow):** seletores/endpoints do Flow isolados num único módulo; **canal de auto-update rápido do worker**; **telemetria de quebra** (Sentry) para detectar falha em massa; **update forçado** + **versão mínima** no boot.
- **NFR-6 — Endereçamento R1 (ToS do Google):** BYO account move o risco operacional (banimento) para o usuário; documentar o risco no onboarding/termos; manter **Veo API oficial como modo "limpo" no backlog** como rota de mitigação futura. *(Decisão do dono: prosseguir ciente do risco — R1 é aceito, não resolvido nesta v1.)*
- **NFR-7 (Distribuição):** empacotamento `bun --compile` multi-plataforma com trava de máquina (base já validada — R5).
- **NFR-8 (reCAPTCHA / display):** Flow roda em Chrome com janela real ou display virtual (Xvfb no Linux), evitando headless puro (R3).
- **NFR-9 (Sanitização da Essência — invariante de domínio):** toda Essência guardada é livre de dados proprietários da VSL de origem (produto, marca, oferta, nome de doutores/pessoas). A extração é **revisável** antes de salvar; criativos vendem pelo **mecanismo**, nunca citam o produto.
- **NFR-10 (Reuso sem releitura):** gerar uma Copy a partir de uma Essência existente **não relê a VSL** — a extração é feita 1× e reusada, contendo custo de token.

---

## 7. Critérios de sucesso

**Do produto (validação da v1):**
- Um usuário instala o app empacotado, conecta a conta Flow e produz um `final.mp4` **de ponta a ponta** (VSL → copy → prompts → Flow → edição) sem intervenção manual fora dos gates previstos.
- Zero byte de mídia observado saindo para a nuvem (verificável por auditoria de rede/sync).
- App permanece operante com a nuvem offline por toda a janela de licença.

**De resiliência (R1/R2):**
- Quando o Flow muda de DOM/endpoint, a telemetria detecta a quebra e um update é distribuído — meta: **worker atualizável sem novo build completo do app**.
- Versão mínima suportada bloqueia clientes desatualizados no boot.

**De negócio:**
- Custo marginal de LLM/vídeo por usuário ≈ $0 para a plataforma (BYO), preservando margem alta.

---

## 8. Dependências e sequência AIOX

```
pm (este PRD) → data-engineer (schema SQLite/Supabase + RLS) → sm (stories) → dev → qa → devops
```

- **Ativo reaproveitável:** pacote `veo-generator` compilado é a semente do Épico 1 (`~/Desktop/veo-generator-*.zip` + scratchpad).
- **Reuso de código:** `cpa-server.js` (dashboard), `cpa-sync.js` (→ Repository), `cpa-flow-submit-api.js` (→ Flow Worker), `cpa-edit*.sh` / `cpa-transcrever-ref.sh` (→ Media Engine).

---

## 9. Pendências a resolver antes/durante implementação

Herdadas da arquitetura §12 (não bloqueiam o PRD, mas o @po/@architect devem fechar):
- Escopo do "banco/swipe" compartilhado (usa Supabase Storage ou fica 100% local?).
- Provedor de pagamento (Stripe? já usado em outros projetos LoopX).
- Estratégia de TTS no contexto SaaS — **explicitamente fase 2, fora desta v1**.
