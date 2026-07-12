# Coding Standards — LoopX CPA

> Regras de código do projeto. Carregado sempre pelo @dev (devLoadAlwaysFiles).

## Princípios

1. **Local-first e offline-safe:** nenhuma operação de escrita depende de rede. SQLite é a fonte de verdade.
2. **Mídia nunca sobe:** `media_refs` guarda só caminho local; jamais enviar binário de mídia à nuvem (NFR-2).
3. **Sem credencial no servidor:** Flow/Claude são BYO; nada de token/sessão persistido no lado servidor (NFR-3).
4. **No Invention:** implementar o que a story pede; decisões estruturais fora do escopo → escalar, não inventar.

## TypeScript

- `strict: true`. Sem `any` implícito. Tipos explícitos nas fronteiras (Repository, handlers).
- Imports absolutos a partir de `src/` via alias `@/` (Constitution Art. VI — SHOULD).
- Erros: sempre com contexto — `throw new Error(\`Failed to ${op}: ${cause}\`)`.

## Banco (SQLite)

- Todo acesso passa pela **camada Repository** (`src/repository/`), nunca SQL solto em handlers/UI.
- `PRAGMA foreign_keys = ON` sempre. Statements **parametrizados** (nunca concatenar input em SQL).
- Toda entidade tem `id` (uuid em texto), `created_at`, `updated_at`. Sincronizáveis marcam `dirty = 1` ao escrever.
- Migrações versionadas por `PRAGMA user_version`; DDL idempotente (`IF NOT EXISTS`).

## Nomes

- Arquivos: `kebab-case.ts`. Tipos/Interfaces: `PascalCase`. Funções/variáveis: `camelCase`.
- Tabelas/colunas: `snake_case` (conforme `schema-design.md`).

## Testes

- `bun test`. Toda função de Repository tem teste (happy path + erro + isolamento por `user_id` quando aplicável).
- Testes usam SQLite **em memória** (`:memory:`) — nunca tocam o `.db` do usuário.

## Gates antes de "Ready for Review"

1. `bun test` verde.
2. `bun run typecheck` sem erro.
3. CodeRabbit pre-commit (CRITICAL bloqueia).
4. File List da story atualizada.
