import type { Profile, NewProfile, ProfileUpdate } from "./types.ts";

/**
 * Contrato de acesso a dados. Desacopla o app do SQLite, permitindo
 * implementações distintas (SqliteRepo em prod, VaultRepo em dev — arquitetura §3).
 *
 * A implementação concreta (SqliteRepo) e o CRUD de Perfil são entregues
 * na Story 3.1. Esta interface é o contrato estável da fundação.
 */
export interface Repository {
  // --- Perfil (Story 3.1) ---
  createProfile(input: NewProfile): Profile;
  getProfile(id: string): Profile | null;
  updateProfile(id: string, patch: ProfileUpdate): Profile;
  listProfiles(userId: string): Profile[];
  /** Define o personagem do Flow do Perfil (Story 3.2). */
  setFlowCharacter(id: string, flowCharacter: string): Profile;
  /** Vincula o Perfil a um projeto Flow (Story 3.3). */
  setFlowProject(id: string, flowProjectId: string): Profile;

  // Entidades seguintes (essencias, creatives, copies, cenas) entram nos Épicos 4–5.
}
