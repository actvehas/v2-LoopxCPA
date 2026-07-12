import type { LlmProvider } from "../llm/provider.ts";
import type { Profile } from "../repository/types.ts";

/**
 * Setup de avatar/personagem do Perfil (Story 3.2).
 * Reaproveita a lógica de `sugerir-avatares.sh` / `gerar-prompt-avatar.sh`
 * do LoopX-CPA, agora via LLM Provider plugável.
 */

/**
 * Nome do personagem no Flow. Por convenção, o personagem assume o nome do
 * Perfil por padrão (nome do personagem = nome do perfil) — AC3.
 */
export function resolveFlowCharacter(profile: Profile): string {
  return profile.flow_character?.trim() || profile.name;
}

/** Monta o prompt de sugestão de avatares a partir da persona. */
export function buildSuggestionPrompt(profile: Profile): string {
  const world = profile.visual_world?.trim() || "(mundo visual não informado)";
  return [
    `Persona: "${profile.name}".`,
    `Mundo visual: ${world}.`,
    profile.lang ? `Idioma: ${profile.lang}.` : "",
    "Sugira 3 opções de avatar (aparência do personagem) coerentes com essa persona.",
    "Responda uma opção por linha, sem numeração nem texto extra.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Monta o prompt de geração de avatar (descrição detalhada) do personagem escolhido. */
export function buildAvatarPrompt(profile: Profile, chosen: string): string {
  const world = profile.visual_world?.trim() || "(mundo visual não informado)";
  return [
    `Gere o prompt de avatar para o personagem "${resolveFlowCharacter(profile)}".`,
    `Persona: ${profile.name}. Mundo visual: ${world}.`,
    `Opção escolhida: ${chosen}.`,
    "Descreva aparência, vestuário e ambientação de forma consistente e reutilizável.",
  ].join("\n");
}

/** Pede ao LLM Provider sugestões de avatar; devolve lista limpa (máx. 5). */
export async function suggestAvatars(
  llm: LlmProvider,
  profile: Profile,
): Promise<string[]> {
  const raw = await llm.complete(buildSuggestionPrompt(profile));
  return raw
    .split("\n")
    .map((l) => l.replace(/^\s*[-*\d.)]+\s*/, "").trim())
    .filter((l) => l.length > 0)
    .slice(0, 5);
}
