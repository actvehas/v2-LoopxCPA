import { test, expect, beforeEach } from "bun:test";
import type { Database } from "bun:sqlite";
import { openDb } from "../src/db/index.ts";
import { SqliteRepo } from "../src/repository/sqlite-repo.ts";
import type { LlmProvider } from "../src/llm/provider.ts";
import {
  resolveFlowCharacter,
  buildSuggestionPrompt,
  suggestAvatars,
} from "../src/profile/avatar.ts";
import type { Profile } from "../src/repository/types.ts";

/** Provider determinístico para teste (sem chamar o Claude CLI). */
class FakeLlmProvider implements LlmProvider {
  readonly name = "fake";
  lastPrompt = "";
  constructor(private readonly reply: string) {}
  async complete(prompt: string): Promise<string> {
    this.lastPrompt = prompt;
    return this.reply;
  }
}

let db: Database;
let repo: SqliteRepo;

beforeEach(() => {
  db = openDb(":memory:");
  db.run("INSERT INTO users (id, email) VALUES ('u1','a@b.co')");
  repo = new SqliteRepo(db);
});

test("resolveFlowCharacter usa o nome do perfil por padrão (AC3)", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  expect(resolveFlowCharacter(p)).toBe("Maria");
});

test("resolveFlowCharacter respeita flow_character já definido", () => {
  const p = { name: "Maria", flow_character: "Dona Maria" } as Profile;
  expect(resolveFlowCharacter(p)).toBe("Dona Maria");
});

test("setFlowCharacter persiste e marca dirty (AC2)", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  const updated = repo.setFlowCharacter(p.id, "Dona Maria");
  expect(updated.flow_character).toBe("Dona Maria");
  expect(updated.dirty).toBe(1);
});

test("setFlowCharacter vazio é rejeitado", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  expect(() => repo.setFlowCharacter(p.id, "  ")).toThrow();
});

test("suggestAvatars retorna lista limpa a partir do provider (AC1)", async () => {
  const p = repo.createProfile({
    user_id: "u1",
    name: "Maria",
    visual_world: "roça, cozinha rústica",
  });
  const llm = new FakeLlmProvider("1. Avó grisalha\n2. Senhora de avental\n- Mulher no fogão a lenha");
  const suggestions = await suggestAvatars(llm, p);
  expect(suggestions).toEqual([
    "Avó grisalha",
    "Senhora de avental",
    "Mulher no fogão a lenha",
  ]);
  // o prompt inclui persona e mundo visual
  expect(llm.lastPrompt).toContain("Maria");
  expect(llm.lastPrompt).toContain("roça");
});

test("buildSuggestionPrompt lida com mundo visual ausente", () => {
  const p = repo.createProfile({ user_id: "u1", name: "Maria" });
  const prompt = buildSuggestionPrompt(p);
  expect(prompt).toContain("mundo visual não informado");
});
