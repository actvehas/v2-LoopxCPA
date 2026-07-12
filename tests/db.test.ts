import { test, expect } from "bun:test";
import { openDb, SCHEMA_VERSION, ensureLocalUser, LOCAL_USER_ID } from "../src/db/index.ts";

test("schema aplica e user_version bate", () => {
  const db = openDb(":memory:");
  const { user_version } = db
    .query("PRAGMA user_version;")
    .get() as { user_version: number };
  expect(user_version).toBe(SCHEMA_VERSION);
  db.close();
});

test("foreign_keys está ON", () => {
  const db = openDb(":memory:");
  const { foreign_keys } = db
    .query("PRAGMA foreign_keys;")
    .get() as { foreign_keys: number };
  expect(foreign_keys).toBe(1);
  db.close();
});

test("as 12 tabelas do schema existem", () => {
  const db = openDb(":memory:");
  const rows = db
    .query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;")
    .all() as { name: string }[];
  const names = rows.map((r) => r.name);
  for (const t of [
    "users",
    "profiles",
    "vsls",
    "essencias",
    "creatives",
    "copies",
    "cenas",
    "queue",
    "phase_events",
    "media_refs",
    "sync_state",
  ]) {
    expect(names).toContain(t);
  }
  db.close();
});

test("ensureLocalUser é idempotente e cria o usuário local", () => {
  const db = openDb(":memory:");
  ensureLocalUser(db);
  ensureLocalUser(db); // segunda vez não duplica
  const rows = db
    .query("SELECT id FROM users WHERE id = $id")
    .all({ $id: LOCAL_USER_ID });
  expect(rows.length).toBe(1);
  db.close();
});

test("CHECK de sanitização barra essência sanitized sem reviewed_at", () => {
  const db = openDb(":memory:");
  db.run("INSERT INTO users (id, email) VALUES ('u1', 'a@b.co')");
  expect(() =>
    db.run(
      "INSERT INTO essencias (id, user_id, name, sanitized, reviewed_at) VALUES ('e1','u1','x',1,NULL)",
    ),
  ).toThrow();
  db.close();
});
