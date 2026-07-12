# ADR-0002 — SQLite como fonte de verdade + espelho Supabase

**Status:** Aceito

## Decisão
SQLite local é a **fonte de verdade**. Supabase (Postgres) é **espelho assíncrono** de metadados, com RLS por usuário. Mídia nunca sincroniza.

## Razão
Confiabilidade: o app nunca para sem rede; escritas locais instantâneas; outage da nuvem não perde dado nem bloqueia ação. Alternativa (Supabase fonte de verdade) prende cada clique à rede e derruba todos os clientes num outage.

## Consequências
- (+) Resiliência offline, custo baixo, dado do usuário na máquina dele.
- (−) Conflito de sync multi-device → last-write-wins + updated_at (risco baixo, tool ~single-user).
