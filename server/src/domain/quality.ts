/**
 * Qualidade de item (Manifesto Cap. IV Art. 2 e Adição 2.1; spec 005 FR-005, FR-006, FR-008).
 * Eixo distinto da raridade (DEC-27): a qualidade age no efeito base do item.
 */

/** Escala ordenada (PROVISÓRIO, DEC-56 Q2: as três qualidades que o Manifesto nomeia). */
export const QUALITIES = ['COMMON', 'EXCELLENT', 'MASTERWORK'] as const;
export type Quality = (typeof QUALITIES)[number];

export function isQuality(value: unknown): value is Quality {
  return (QUALITIES as readonly unknown[]).includes(value);
}

export function qualityRank(quality: Quality): number {
  return QUALITIES.indexOf(quality);
}

/** Bônus ao Delta de Skill para a qualidade do item criado (canônico: Cap. IV Adição 2.1). */
export const ARTISAN_BONUS: Readonly<Record<Quality, number>> = { COMMON: 0, EXCELLENT: 5, MASTERWORK: 15 };

/** A duração da coleta é dividida por este fator (PROVISÓRIO, DEC-56 Q6; Cap. II cita a qualidade da ferramenta). */
export const GATHER_SPEED: Readonly<Record<Quality, number>> = { COMMON: 1, EXCELLENT: 1.15, MASTERWORK: 1.3 };

export interface ToolInstance {
  readonly tag: string;
  readonly quality: Quality;
}

/** A melhor qualidade entre as ferramentas da etiqueta; null se o personagem não tem nenhuma. */
export function bestToolQuality(tools: readonly ToolInstance[], tag: string): Quality | null {
  let best: Quality | null = null;
  for (const tool of tools) {
    if (tool.tag === tag && (best === null || qualityRank(tool.quality) > qualityRank(best))) best = tool.quality;
  }
  return best;
}
