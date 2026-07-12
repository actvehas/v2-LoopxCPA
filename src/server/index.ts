import type { Database } from "bun:sqlite";
import { SqliteRepo, RepositoryError } from "../repository/sqlite-repo.ts";
import type { Repository } from "../repository/repository.ts";
import { getLlmProvider, type LlmProvider } from "../llm/provider.ts";
import { suggestAvatars, resolveFlowCharacter } from "../profile/avatar.ts";
import { resolveFlowBinding } from "../profile/flow-binding.ts";
import { profileFormPage } from "./profile-page.ts";

export interface ServerOptions {
  db: Database;
  port?: number;
  repo?: Repository;
  llm?: LlmProvider;
}

/**
 * Sobe a UI/API do app em localhost (ADR-0001: app local serve o dashboard).
 * Expõe `/health`, a página de Perfil (`/profiles`) e a API REST de Perfil.
 * Handlers finos: delegam ao Repository.
 */
export function startServer({ db, port = 4445, repo, llm }: ServerOptions) {
  const repository = repo ?? new SqliteRepo(db);
  const llmProvider = llm ?? getLlmProvider();

  return Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      const { pathname } = url;

      if (pathname === "/health") {
        const { user_version } = db
          .query("PRAGMA user_version;")
          .get() as { user_version: number };
        return Response.json({ status: "ok", schema_version: user_version });
      }

      // UI: formulário de Perfil (sem referência visual — AC5)
      if (pathname === "/profiles" && req.method === "GET") {
        return new Response(profileFormPage(), {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }

      // API de Perfil
      if (pathname === "/api/profiles") {
        if (req.method === "POST") return handle(() => createProfile(repository, req));
        if (req.method === "GET") return handle(() => listProfiles(repository, url));
      }
      const match = pathname.match(/^\/api\/profiles\/([^/]+)$/);
      if (match) {
        const id = decodeURIComponent(match[1]!);
        if (req.method === "GET") return handle(() => getProfile(repository, id));
        if (req.method === "PUT") return handle(() => updateProfile(repository, id, req));
      }

      // Avatar/personagem (Story 3.2)
      const suggestMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/avatar\/suggest$/);
      if (suggestMatch && req.method === "POST") {
        const id = decodeURIComponent(suggestMatch[1]!);
        return handle(() => suggestAvatarsFor(repository, llmProvider, id));
      }
      const charMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/character$/);
      if (charMatch && req.method === "PUT") {
        const id = decodeURIComponent(charMatch[1]!);
        return handle(() => setCharacter(repository, id, req));
      }

      // Vínculo com projeto Flow (Story 3.3)
      const projMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/flow-project$/);
      if (projMatch && req.method === "PUT") {
        const id = decodeURIComponent(projMatch[1]!);
        return handle(() => setFlowProject(repository, id, req));
      }
      const bindMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/flow-binding$/);
      if (bindMatch && req.method === "GET") {
        const id = decodeURIComponent(bindMatch[1]!);
        return handle(() => getFlowBinding(repository, id));
      }

      return new Response("Not found", { status: 404 });
    },
  });
}

/** Envelopa handlers async, mapeando RepositoryError → HTTP 4xx. */
async function handle(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof RepositoryError) {
      const status = err.code === "not_found" ? 404 : 409;
      return Response.json({ error: err.code, message: err.message }, { status });
    }
    const message = err instanceof Error ? err.message : "erro desconhecido";
    return Response.json({ error: "internal", message }, { status: 500 });
  }
}

async function createProfile(repo: Repository, req: Request): Promise<Response> {
  const body = (await req.json()) as Record<string, unknown>;
  if (!body.user_id || !body.name) {
    return Response.json(
      { error: "invalid", message: "user_id e name são obrigatórios" },
      { status: 400 },
    );
  }
  const profile = repo.createProfile(body as never);
  return Response.json(profile, { status: 201 });
}

function getProfile(repo: Repository, id: string): Response {
  const profile = repo.getProfile(id);
  if (!profile) {
    return Response.json({ error: "not_found", message: "perfil não encontrado" }, {
      status: 404,
    });
  }
  return Response.json(profile);
}

async function updateProfile(repo: Repository, id: string, req: Request): Promise<Response> {
  const patch = (await req.json()) as Record<string, unknown>;
  const profile = repo.updateProfile(id, patch as never);
  return Response.json(profile);
}

function listProfiles(repo: Repository, url: URL): Response {
  const userId = url.searchParams.get("user_id");
  if (!userId) {
    return Response.json(
      { error: "invalid", message: "query param user_id é obrigatório" },
      { status: 400 },
    );
  }
  return Response.json(repo.listProfiles(userId));
}

async function suggestAvatarsFor(
  repo: Repository,
  llm: LlmProvider,
  id: string,
): Promise<Response> {
  const profile = repo.getProfile(id);
  if (!profile) {
    return Response.json({ error: "not_found", message: "perfil não encontrado" }, {
      status: 404,
    });
  }
  const suggestions = await suggestAvatars(llm, profile);
  return Response.json({ suggestions });
}

async function setCharacter(
  repo: Repository,
  id: string,
  req: Request,
): Promise<Response> {
  const profile = repo.getProfile(id);
  if (!profile) {
    return Response.json({ error: "not_found", message: "perfil não encontrado" }, {
      status: 404,
    });
  }
  const body = (await req.json().catch(() => ({}))) as { flow_character?: string };
  // Default: personagem = nome do perfil quando não informado (AC3 da 3.2).
  const character = body.flow_character?.trim() || resolveFlowCharacter(profile);
  return Response.json(repo.setFlowCharacter(id, character));
}

async function setFlowProject(
  repo: Repository,
  id: string,
  req: Request,
): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as { flow_project_id?: string };
  if (!body.flow_project_id?.trim()) {
    return Response.json(
      { error: "invalid", message: "flow_project_id é obrigatório" },
      { status: 400 },
    );
  }
  return Response.json(repo.setFlowProject(id, body.flow_project_id));
}

function getFlowBinding(repo: Repository, id: string): Response {
  const profile = repo.getProfile(id);
  if (!profile) {
    return Response.json({ error: "not_found", message: "perfil não encontrado" }, {
      status: 404,
    });
  }
  const binding = resolveFlowBinding(profile);
  if (!binding) {
    // Perfil incompleto para produção: sem projeto Flow ou sem personagem (AC3).
    return Response.json(
      {
        error: "profile_incomplete",
        message:
          "perfil incompleto para produção: exige flow_project_id e flow_character",
      },
      { status: 409 },
    );
  }
  return Response.json(binding);
}
