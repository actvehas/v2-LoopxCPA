/** Tipos das entidades de domínio (ver docs/domain-model.md + schema-design.md). */

/** Campos baseline presentes em toda entidade sincronizável. */
export interface Baseline {
  id: string;
  created_at: string;
  updated_at: string;
}

/** (2) Perfil / Persona — alvo da transposição. Sem referência visual (é do Criativo). */
export interface Profile extends Baseline {
  user_id: string;
  name: string;
  format: string | null;
  lang: string | null;
  visual_world: string | null;
  media_type: string | null;
  edit_style: string | null;
  flow_project_id: string | null;
  flow_character: string | null;
  cta_keyword_default: string | null;
  dirty: number;
}

/** Campos aceitos na criação de um Perfil (id/timestamps/dirty são gerados). */
export interface NewProfile {
  user_id: string;
  name: string;
  format?: string | null;
  lang?: string | null;
  visual_world?: string | null;
  media_type?: string | null;
  edit_style?: string | null;
  flow_project_id?: string | null;
  flow_character?: string | null;
  cta_keyword_default?: string | null;
}

/** Campos editáveis de um Perfil. */
export type ProfileUpdate = Partial<Omit<NewProfile, "user_id">>;
