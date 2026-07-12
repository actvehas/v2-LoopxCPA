import { test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/db/index.ts";
import { SqliteRepo } from "../src/repository/sqlite-repo.ts";
import {
  isReadyForProduction,
  resolveFlowBinding,
} from "../src/profile/flow-binding.ts";

let db: Database;
let repo: SqliteRepo;

beforeEach(() => {
  db = openDb(":memory:");
  db.run("INSERT INTO users (id, email) VALUES ('u1','a@b.co')");
  repo = new SqliteRepo(db);
});

test("setFlowProject persiste flow_project_id e marca dirty (AC1)", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  const updated = repo.setFlowProject(p.id, "proj-123");
  expect(updated.flow_project_id).toBe("proj-123");
  expect(updated.dirty).toBe(1);
});

test("setFlowProject vazio é rejeitado", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  expect(() => repo.setFlowProject(p.id, "   ")).toThrow();
});

test("perfil sem projeto Flow está incompleto para produção (AC3)", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  // flow_character resolve para o nome, mas falta flow_project_id
  expect(isReadyForProduction(p)).toBe(false);
  expect(resolveFlowBinding(p)).toBeNull();
});

test("perfil com projeto Flow + personagem fica pronto e expõe binding (AC2)", () => {
  let p = repo.createProfile({ user_id: "u1", name: "Maria" });
  p = repo.setFlowCharacter(p.id, "Dona Maria");
  p = repo.setFlowProject(p.id, "proj-123");
  expect(isReadyForProduction(p)).toBe(true);
  expect(resolveFlowBinding(p)).toEqual({
    flow_project_id: "proj-123",
    flow_character: "Dona Maria",
  });
});

test("binding usa nome do perfil como personagem default", () => {
  let p = repo.createProfile({ user_id: "u1", name: "Maria" });
  p = repo.setFlowProject(p.id, "proj-123");
  // sem setFlowCharacter: personagem = nome do perfil
  expect(resolveFlowBinding(p)).toEqual({
    flow_project_id: "proj-123",
    flow_character: "Maria",
  });
});

test("o perfil não guarda credencial — só ids/nome (AC4)", () => {
  const cols = db.query("PRAGMA table_info(profiles)").all() as { name: string }[];
  const names = cols.map((c) => c.name);
  for (const forbidden of ["password", "token", "cookie", "session", "secret"]) {
    expect(names).not.toContain(forbidden);
  }
});
