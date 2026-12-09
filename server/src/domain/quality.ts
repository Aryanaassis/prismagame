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

/** Faixa da velocidade de coleta de um item (Q11): de metade a o triplo do fator base. */
export const TOOL_SPEED_RANGE = { min: 0.5, max: 3 } as const;

export function isToolSpeed(n: number): boolean {
  return Number.isFinite(n) && n >= TOOL_SPEED_RANGE.min && n <= TOOL_SPEED_RANGE.max;
}

export interface ToolInstance {
  readonly tag: string;
  readonly quality: Quality;
  /** Velocidade de coleta do próprio item (PROVISÓRIO, spec 005 Q11); ausente vale 1. */
  readonly speed?: number;
}

/** A melhor qualidade entre as ferramentas da etiqueta; null se o personagem não tem nenhuma. */
export function bestToolQuality(tools: readonly ToolInstance[], tag: string): Quality | null {
  let best: Quality | null = null;
  for (const tool of tools) {
    if (tool.tag === tag && (best === null || qualityRank(tool.quality) > qualityRank(best))) best = tool.quality;
  }
  return best;
}

/**
 * Chave de uma pilha do inventário (spec 005 FR-007): Comum é só o id do item, para os dados de antes da Forja
 * continuarem iguais; as outras qualidades levam `#QUALIDADE` (ex.: `stone-axe#MASTERWORK`).
 */
export function stackKey(itemId: string, quality: Quality): string {
  return quality === 'COMMON' ? itemId : `${itemId}#${quality}`;
}

export function parseStackKey(key: string): { itemId: string; quality: Quality } {
  const [itemId = key, quality = 'COMMON'] = key.split('#');
  if (!isQuality(quality)) throw new RangeError(`qualidade desconhecida na pilha ${key}`);
  return { itemId, quality };
}
