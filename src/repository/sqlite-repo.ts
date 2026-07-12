import type { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import type { Repository } from "./repository.ts";
import type { Profile, NewProfile, ProfileUpdate } from "./types.ts";

/** Erro de regra de negócio (mapeável a HTTP 4xx pela camada server). */
export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly code: "duplicate_name" | "not_found" | "no_changes",
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}

/** Colunas de Profile aceitas em update (todas exceto identidade/timestamps). */
const PROFILE_UPDATABLE = [
  "name",
  "format",
  "lang",
  "visual_world",
  "media_type",
  "edit_style",
  "flow_project_id",
  "flow_character",
  "cta_keyword_default",
] as const;

/**
 * Implementação SQLite do Repository (fonte de verdade local).
 * CRUD de Perfil — Story 3.1. Statements parametrizados; isolamento por user_id.
 */
export class SqliteRepo implements Repository {
  constructor(private readonly db: Database) {}

  createProfile(input: NewProfile): Profile {
    const id = randomUUID();
    try {
      this.db
        .query(
          `INSERT INTO profiles
             (id, user_id, name, format, lang, visual_world, media_type,
              edit_style, flow_project_id, flow_character, cta_keyword_default)
           VALUES ($id, $user_id, $name, $format, $lang, $visual_world, $media_type,
                   $edit_style, $flow_project_id, $flow_character, $cta_keyword_default)`,
        )
        .run({
          $id: id,
          $user_id: input.user_id,
          $name: input.name,
          $format: input.format ?? null,
          $lang: input.lang ?? null,
          $visual_world: input.visual_world ?? null,
          $media_type: input.media_type ?? null,
          $edit_style: input.edit_style ?? null,
          $flow_project_id: input.flow_project_id ?? null,
          $flow_character: input.flow_character ?? null,
          $cta_keyword_default: input.cta_keyword_default ?? null,
        });
    } catch (err) {
      throw mapUniqueError(err, input.name);
    }
    return this.getProfileOrThrow(id);
  }

  getProfile(id: string): Profile | null {
    return (
      (this.db
        .query("SELECT * FROM profiles WHERE id = $id")
        .get({ $id: id }) as Profile | null) ?? null
    );
  }

  updateProfile(id: string, patch: ProfileUpdate): Profile {
    const entries = PROFILE_UPDATABLE.filter((col) =>
      Object.prototype.hasOwnProperty.call(patch, col),
    ).map((col) => [col, (patch as Record<string, unknown>)[col] ?? null] as const);

    if (entries.length === 0) {
      throw new RepositoryError("nenhum campo para atualizar", "no_changes");
    }

    // Confirma existência antes de tocar (mensagem clara + AC de edição).
    this.getProfileOrThrow(id);

    const setClause = entries.map(([col]) => `${col} = $${col}`).join(", ");
    const params: Record<string, unknown> = { $id: id };
    for (const [col, value] of entries) params[`$${col}`] = value;

    try {
      this.db
        .query(
          `UPDATE profiles
             SET ${setClause}, dirty = 1, updated_at = datetime('now')
           WHERE id = $id`,
        )
        .run(params as never);
    } catch (err) {
      throw mapUniqueError(err, String(patch.name ?? ""));
    }
    return this.getProfileOrThrow(id);
  }

  listProfiles(userId: string): Profile[] {
    return this.db
      .query("SELECT * FROM profiles WHERE user_id = $user_id ORDER BY name")
      .all({ $user_id: userId }) as Profile[];
  }

  setFlowCharacter(id: string, flowCharacter: string): Profile {
    const character = flowCharacter.trim();
    if (character.length === 0) {
      throw new RepositoryError("flow_character não pode ser vazio", "no_changes");
    }
    this.getProfileOrThrow(id);
    this.db
      .query(
        `UPDATE profiles
           SET flow_character = $c, dirty = 1, updated_at = datetime('now')
         WHERE id = $id`,
      )
      .run({ $c: character, $id: id });
    return this.getProfileOrThrow(id);
  }

  setFlowProject(id: string, flowProjectId: string): Profile {
    const projectId = flowProjectId.trim();
    if (projectId.length === 0) {
      throw new RepositoryError("flow_project_id não pode ser vazio", "no_changes");
    }
    this.getProfileOrThrow(id);
    this.db
      .query(
        `UPDATE profiles
           SET flow_project_id = $p, dirty = 1, updated_at = datetime('now')
         WHERE id = $id`,
      )
      .run({ $p: projectId, $id: id });
    return this.getProfileOrThrow(id);
  }

  private getProfileOrThrow(id: string): Profile {
    const row = this.getProfile(id);
    if (!row) throw new RepositoryError(`perfil ${id} não encontrado`, "not_found");
    return row;
  }
}

/** Mapeia violação de UNIQUE(user_id, name) para erro de negócio legível. */
function mapUniqueError(err: unknown, name: string): unknown {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("UNIQUE") && msg.includes("profiles")) {
    return new RepositoryError(
      `já existe um perfil chamado "${name}" para este usuário`,
      "duplicate_name",
    );
  }
  return err;
}
