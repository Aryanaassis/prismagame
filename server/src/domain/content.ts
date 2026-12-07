/**
 * Definições de conteúdo editáveis pelo designer (Manifesto Cap. V).
 * Os parâmetros de rendimento e ganho NÃO são definidos pelo manifesto (spec 001 Q1, Q2, Q7):
 * vivem como dados, nunca como constantes de código.
 */

import type { Axial } from './hex';
import type { CharacterSkill } from './skills';

/** Modelo de personagem novo (conteúdo): onde nasce, com que skills e com que itens (Cap. VI: ferramenta inicial). */
export interface CharacterTemplate {
  readonly spawn: Axial;
  readonly skills: readonly CharacterSkill[];
  readonly startingItems: Readonly<Record<string, number>>;
  readonly inventoryWeightMax: number;
}

export interface ResourceDefinition {
  readonly id: string;
  readonly itemId: string;
  readonly itemWeightGrams: number;
  readonly requiredSkillId: string;
  /** Etiqueta de ferramenta exigida (ex.: 'axe'), ou null se a coleta é à mão. */
  readonly requiredToolTag: string | null;
  readonly baseTimeMs: number;
  readonly yieldBase: number;
  readonly yieldPerSkillPoint: number;
  /** Probabilidade em [0, 1] de ganhar skill por coleta concluída. */
  readonly gainChance: number;
  /** Ganho em valor armazenado (inteiro ×10). */
  readonly gainAmount: number;
}
