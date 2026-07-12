# Modelo de Domínio — LoopX CPA (esteira de copy + criativo)

> Autor: Aria (Architect) · Input para PM/UX (redesenho do dashboard) e para o PRD.
> Objetivo: desfazer a "salada" atual, onde entradas diferentes ("referência de copy" vs
> "referência visual") ocupam o mesmo lugar e se confundem. Grounded no código real do
> LoopX-CPA (`cpa-vsl-analyze.sh`, `gerar-copys.sh`, `copychief-ui.js`).

---

## 1. O problema atual (a salada)

- **"Referência" significa duas coisas** e elas estão misturadas no mesmo espaço:
  - referência de **copy** (o que se diz) → vem da **VSL**;
  - referência **visual** (como se mostra) → vem de um **vídeo de referência**.
- Hoje os **links de referência vivem dentro do Perfil**, dando a impressão de que se deve fazer um criativo **igual** ao da referência. Errado: a referência visual é pra **transpor**, não clonar.
- A **VSL é relida** a cada uso (custo de token), em vez de ter a extração guardada e reusável.

---

## 2. As 5 entidades (o "casamento")

| # | Entidade | O que é | Onde vive | Regra-chave |
|---|---|---|---|---|
| 1 | **Essência da VSL** | extração da VSL: público, **mecanismo do problema**, **mecanismo da solução**, provas, objeções, ângulos | **Biblioteca de Essências** (asset nomeado, próprio) | **sanitizada** — zero nome de produto/marca/oferta/doutor/pessoas · **reusável sem reler a VSL** (extrai 1×, guarda) |
| 2 | **Perfil (Persona)** | a persona (ex.: *Maria, abuela da roça*): identidade + **mundo visual dela** + **personagem no Flow** + **palavra-chave do CTA (padrão)** | no **Perfil** | persona **fixa**; é o **alvo da transposição** |
| 3 | **Referência visual** | um vídeo achado (ex.: *doutor asiático no consultório*) → estrutura de cenas | por **Criativo** | é **visual, pra TRANSPOR** para o mundo da persona; **nunca clonar** |
| 4 | **Copy** | o ED, feito com Essência + Persona + método **CopyChief** + CTA | por **Criativo** | passa por **aprovação** antes de seguir |
| 5 | **Cenas** | transposição: cena da referência → equivalente no mundo da persona, guiada pela copy | por **Criativo** | "se a referência muda de cena, a persona muda junto" |

**Casamento = o Criativo**, que liga: uma Essência (da biblioteca) + um Perfil + uma Referência visual + a Copy aprovada → gera os prompts de cena → Flow r2v (personagem = persona).

---

## 3. Fluxo canônico

```
1. VSL  ──▶ [extrai + SANITIZA] ──▶ ESSÊNCIA (guardada, nomeada, reusável) ──┐
                                                                             │
2. PERFIL: cria persona (identidade + mundo visual + PALAVRA-CHAVE do CTA)   │
                                                                             ▼
3. CRIATIVO (casa):  Essência (escolhe da biblioteca)  +  Perfil  +          │
                     Referência visual (link do vídeo)                       │
                        │                                                    │
                        ├──▶ COPY (via CopyChief: 7 alavancas / Método 25) ──▶ [APROVA]
                        │              │ (a copy manda nas cenas)             │
                        ▼              ▼                                      │
4. CENAS: transpõe referência-visual → mundo da persona, guiado pela copy ──▶ [APROVA] ──▶ PRODUÇÃO (Flow r2v)
                                                                             ▼
5. AGENDAR / PUBLICAR (fase 7)
```

---

## 4. As 3 correções que o redesenho precisa garantir

1. **Referência visual sai do Perfil.** Passa a ser **do Criativo** (o vídeo do doutor pertence àquele criativo, não à persona). No Perfil fica só **persona + mundo dela + personagem Flow + palavra-chave**.
2. **Separar os dois planos de "referência".** Espaço da **Essência da VSL** (plano da copy) ≠ espaço da **Referência visual** (plano da cena). Nunca no mesmo campo.
3. **Essência da VSL é asset guardado e nomeado.** Extrai 1×, reusa em N copies **sem reler a VSL** (economia de token). Biblioteca própria, não presa a um criativo.

---

## 5. Regras específicas

### 5.1 Sanitização da Essência (dura)
A extração da VSL **remove** tudo que é proprietário do dono da VSL: nome do produto, a oferta, nome de doutores, nome de pessoas. Só entram no escopo: dores, mecanismo do problema, mecanismo da solução, provas genéricas, objeções, ângulos. *(O prompt de `cpa-vsl-analyze.sh` já declara "criativos NUNCA citam o produto/marca — vendem pelo mecanismo"; o redesenho deve tornar isso confiável e revisável.)*

### 5.2 CopyChief é o método (v1)
A copy usa o playbook (7 alavancas, Método 25, disparo de dopamina, estrutura invisível, CTA). A IA **pesquisa/analisa/faz QA**; a frase psicológica final é do humano. Reclassificado de backlog → **v1**.

### 5.3 CTA / palavra-chave
O CTA pede ao espectador **digitar uma palavra** ("comente a palavra X"). A palavra costuma vir do **mecanismo da solução** da VSL (ex.: solução = gelatina → palavra = "gelatina").
- **Padrão no Perfil** (ao criar o perfil já se sabe o produto).
- **Editável por Copy** (sobrescreve quando precisar).

### 5.4 Transposição de cena
A referência visual dá a **estrutura** (o que acontece, mudanças de cena). A geração transpõe cada cena para o **mundo da persona**: "onde a abuela faria o equivalente ao que o doutor faz no consultório?". Guiada pela copy. *(`gerar-copys.sh` já distingue modo `adaptar` vs `estrutura` — base para isso.)*

---

## 6. Impacto no dashboard (para PM/UX)

Reorganizar as abas em torno das 5 entidades, na ordem do fluxo:

- **VSLs → Biblioteca de Essências** (ingerir VSL → extrair+sanitizar → guardar essência nomeada; reusar).
- **Perfis** (persona + mundo visual + personagem Flow + palavra-chave). Sem links de referência de criativo aqui.
- **Criativo** (a tela do casamento): escolhe Essência + Perfil, cola a Referência visual, gera **Copy (CopyChief)** → aprova → gera **Cenas** (transpostas) → aprova → Produção.
- **Agendar/Publicar**.
- Backlog: Banco/swipe, Workbench.

> CopyChief deixa de ser aba isolada "de conhecimento" e vira o **motor da etapa Copy** dentro do Criativo (a decidir com UX: aba própria vs embutido no passo Copy).
