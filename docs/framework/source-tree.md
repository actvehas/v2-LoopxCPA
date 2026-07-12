# Source Tree — LoopX CPA

> Árvore-fonte do app local. Carregado sempre pelo @dev (devLoadAlwaysFiles).

```
LoopX-CPA-SaaS/
├── package.json              # Bun project + scripts
├── tsconfig.json             # TypeScript strict + alias @/
├── src/
│   ├── db/
│   │   ├── schema.sql        # DDL SQLite (espelha docs/architecture/schema-design.md §3)
│   │   └── index.ts          # openDb(): abre, aplica schema, PRAGMA, user_version
│   ├── repository/
│   │   ├── types.ts          # tipos das 5 entidades + baseline
│   │   └── repository.ts     # interface Repository (contrato); SqliteRepo implementa
│   ├── server/
│   │   └── index.ts          # Bun.serve — UI/API em localhost (/health na fundação)
│   └── index.ts              # entrypoint CLI: sobe o servidor
├── tests/
│   └── db.test.ts            # smoke: schema aplica, foreign_keys on
└── docs/                     # PRD, arquitetura, stories, framework (este doc)
```

## Convenções de camada

- **db/** — abertura e migração do SQLite. Nada de lógica de negócio.
- **repository/** — único ponto de acesso a dados. Interface `Repository` desacopla de SQLite (permite `VaultRepo` dev / `SqliteRepo` prod, arquitetura §3).
- **server/** — HTTP handlers finos; delegam ao Repository.
- **index.ts** — CLI que sobe o servidor e (futuro) abre o navegador.

## Onde cada entidade mora

| Entidade | Tabela | Implementada em |
|---|---|---|
| Perfil | `profiles` | `repository/` (Story 3.1+) |
| Essência | `essencias` | `repository/` (Épico 4) |
| Criativo | `creatives` | `repository/` (Épico 5) |
| Copy / Cenas | `copies` / `cenas` | `repository/` (Épico 5) |

## Regras

- Novos módulos seguem a árvore acima; não criar pastas fora deste layout sem atualizar este doc.
- SQL só em `db/schema.sql` (DDL) e `repository/` (DML parametrizado).
