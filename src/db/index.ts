import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Versão atual do schema. Incrementar ao adicionar migrações. */
export const SCHEMA_VERSION = 1;

/**
 * Abre o banco SQLite (fonte de verdade), aplica o schema idempotente e
 * garante `foreign_keys = ON`. Use `:memory:` em testes.
 */
export function openDb(path = "app.db"): Database {
  const db = new Database(path);
  db.exec("PRAGMA foreign_keys = ON;");

  const currentVersion = (
    db.query("PRAGMA user_version;").get() as { user_version: number }
  ).user_version;

  if (currentVersion < SCHEMA_VERSION) {
    const schema = readFileSync(join(__dirname, "schema.sql"), "utf8");
    db.exec(schema);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  }

  return db;
}

/**
 * Id do usuário local nesta fase (pré-Auth). O modelo é local-first e
 * ~single-user: a máquina guarda o próprio usuário (arquitetura §4.3).
 * Será substituído pelo id real do Supabase Auth no Épico 8.
 */
export const LOCAL_USER_ID = "local-user";

/** Garante que o usuário local exista (idempotente), satisfazendo as FKs. */
export function ensureLocalUser(db: Database, id = LOCAL_USER_ID): string {
  db.query(
    "INSERT OR IGNORE INTO users (id, email) VALUES ($id, $email)",
  ).run({ $id: id, $email: `${id}@localhost` });
  return id;
}
