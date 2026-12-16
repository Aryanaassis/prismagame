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
  /** Vida máxima do personagem novo (spec 006 FR-006, DEC-59 Q5; a coluna `health_max` existe desde a migração 001). */
  readonly healthMax: number;
}

export interface ResourceDefinition {
  readonly id: string;
  readonly itemId: string;
  readonly itemWeightGrams: number;
  readonly requiredSkillId: string;
  /** Etiqueta de ferramenta exigida (ex.: 'axe'), ou null se a coleta é à mão. */
  readonly requiredToolTag: string | null;
  /** Ferramenta que acelera sem ser exigida (spec 005 FR-008; ex.: picareta na pedra). Sem ela, fator 1. */
  readonly speedToolTag?: string | null;
  readonly baseTimeMs: number;
  readonly yieldBase: number;
  readonly yieldPerSkillPoint: number;
  /** Probabilidade em [0, 1] de ganhar skill por coleta concluída. */
  readonly gainChance: number;
  /** Ganho em valor armazenado (inteiro ×10). */
  readonly gainAmount: number;
}

/**
 * Receita da Lei da Forja (Manifesto Cap. IV Art. 2; spec 005 FR-001). Skill em valor armazenado (×10, IMM-003).
 * Dificuldade, insumos, tempos e ganho são conteúdo (DEC-56), nunca constantes de código.
 */
export interface RecipeDefinition {
  readonly id: string;
  readonly name: string;
  readonly skillId: string;
  /** Contra ela se mede o Delta de Skill. */
  readonly difficulty: number;
  /** Skill mínima para tentar (abaixo dela o servidor recusa). */
  readonly minSkill: number;
  readonly inputs: Readonly<Record<string, number>>;
  readonly outputItemId: string;
  readonly outputQuantity: number;
  readonly baseTimeMs: number;
  /** Ferramenta do artesão (ex.: 'hammer'), ou null. Sua qualidade dá o bônus da Adição 2.1. */
  readonly requiredToolTag: string | null;
  readonly gainChance: number;
  readonly gainAmount: number;
  /** Objeto que precisa estar a até 1 hexágono, no mesmo nível (spec 054: forja, fogueira); ausente = nenhum. */
  readonly station?: string;
}

