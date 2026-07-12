import type { Profile } from "../repository/types.ts";
import { resolveFlowCharacter } from "./avatar.ts";

/**
 * Vínculo do Perfil com o projeto Flow (Story 3.3).
 * Contrato de fronteira consumido pelo Flow Worker (Épico 1) para montar
 * `referenceEntities:[{entityId}]` — resolvendo o personagem pelo nome.
 */
export interface FlowBinding {
  flow_project_id: string;
  flow_character: string;
}

/**
 * Perfil está "completo para produção" quando tem projeto Flow E personagem.
 * Sem isso, o Flow Worker não roda (FR-3, AC3).
 */
export function isReadyForProduction(profile: Profile): boolean {
  return (
    !!profile.flow_project_id?.trim() && !!resolveFlowCharacter(profile).trim()
  );
}

/**
 * Devolve o contrato consumível pelo Flow Worker, ou `null` se o Perfil
 * ainda estiver incompleto para produção.
 */
export function resolveFlowBinding(profile: Profile): FlowBinding | null {
  if (!isReadyForProduction(profile)) return null;
  return {
    flow_project_id: profile.flow_project_id!.trim(),
    flow_character: resolveFlowCharacter(profile),
  };
}
