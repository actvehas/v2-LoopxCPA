import { test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/db/index.ts";
import { SqliteRepo, RepositoryError } from "../src/repository/sqlite-repo.ts";

let db: Database;
let repo: SqliteRepo;

beforeEach(() => {
  db = openDb(":memory:");
  db.run("INSERT INTO users (id, email) VALUES ('u1','a@b.co')");
  db.run("INSERT INTO users (id, email) VALUES ('u2','c@d.co')");
  repo = new SqliteRepo(db);
});

test("createProfile persiste e retorna o perfil (AC1)", () => {
  const p = repo.createProfile({
    user_id: "u1",
    name: "Maria",
    cta_keyword_default: "gelatina",
  });
  expect(p.id).toBeString();
  expect(p.name).toBe("Maria");
  expect(p.user_id).toBe("u1");
  expect(p.cta_keyword_default).toBe("gelatina"); // AC3
  expect(p.dirty).toBe(1);
});

test("nome duplicado por usuário é rejeitado com erro claro (AC2)", () => {
  repo.createProfile({ user_id: "u1", name: "Maria" });
  try {
    repo.createProfile({ user_id: "u1", name: "Maria" });
    throw new Error("deveria ter lançado");
  } catch (err) {
    expect(err).toBeInstanceOf(RepositoryError);
    expect((err as RepositoryError).code).toBe("duplicate_name");
  }
});

test("mesmo nome em usuários diferentes é permitido (isolamento)", () => {
  repo.createProfile({ user_id: "u1", name: "Maria" });
  const p2 = repo.createProfile({ user_id: "u2", name: "Maria" });
  expect(p2.user_id).toBe("u2");
});

test("updateProfile altera campos, updated_at e dirty (AC4)", async () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria", lang: "pt-BR" });
  await Bun.sleep(1100); // datetime('now') tem resolução de 1s
  const updated = repo.updateProfile(p.id, { lang: "es-ES" });
  expect(updated.lang).toBe("es-ES");
  expect(updated.dirty).toBe(1);
  expect(updated.updated_at >= p.updated_at).toBe(true);
});

test("updateProfile em id inexistente lança not_found", () => {
  try {
    repo.updateProfile("nope", { lang: "x" });
    throw new Error("deveria ter lançado");
  } catch (err) {
    expect((err as RepositoryError).code).toBe("not_found");
  }
});

test("updateProfile sem campos lança no_changes", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  try {
    repo.updateProfile(p.id, {});
    throw new Error("deveria ter lançado");
  } catch (err) {
    expect((err as RepositoryError).code).toBe("no_changes");
  }
});

test("listProfiles retorna só os do usuário, ordenados por nome", () => {
  repo.createProfile({ user_id: "u1", name: "Zelia" });
  repo.createProfile({ user_id: "u1", name: "Ana" });
  repo.createProfile({ user_id: "u2", name: "Outro" });
  const list = repo.listProfiles("u1");
  expect(list.map((p) => p.name)).toEqual(["Ana", "Zelia"]);
});

test("perfil não tem coluna de referência visual (AC5)", () => {
  const cols = db.query("PRAGMA table_info(profiles)").all() as { name: string }[];
  const names = cols.map((c) => c.name);
  expect(names).not.toContain("ref_visual_url");
  expect(names).not.toContain("referencia_visual");
});
