/** O contrato da magia (specs 046 e 060), reexportado por `protocol.ts`. */

/** Estado da tela de Magias (spec 046; DEC-110). */
export interface MagicStatDrainData {
  readonly id: string;
  readonly stat: string;
  readonly amount: number;
  readonly expiresAt: number | null;
}

/** Magia escolhida para a caçada (spec 060). */
export interface HuntCast {
  readonly spellId: string;
  readonly mitigationItemId?: string;
}

export interface MagicScreenData {
  readonly health: { readonly current: number; readonly max: number };
  /** A mana de agora e a parte do preço em vida que ela paga (spec 073); ausente em servidor anterior. */
  readonly mana?: { readonly current: number; readonly max: number; readonly share: number };
  readonly grimoires: readonly {
    readonly id: string;
    readonly name: string;
    readonly biomes: readonly string[];
    readonly fragmentItemId: string;
    readonly fragmentsHave: number;
    readonly fragmentsRequired: number;
    readonly unlocked: boolean;
    readonly spellIds: readonly string[];
  }[];
  readonly tomes: readonly {
    readonly id: string;
    readonly name: string;
    readonly requiredGrimoires: readonly string[];
    readonly unlocked: boolean;
    readonly canBind: boolean;
    readonly spellIds: readonly string[];
  }[];
  readonly supreme: { readonly unlocked: boolean; readonly canAwaken: boolean; readonly spellIds: readonly string[] };
  readonly spells: readonly {
    readonly id: string;
    readonly name: string;
    readonly tier: string;
    readonly description: string;
    readonly learned: boolean;
    readonly skillValue: number;
    readonly baseHealthCost: number;
    readonly effectiveHealthCost: number;
    readonly statDrain: { readonly stat: string; readonly amount: number; readonly permanent: boolean; readonly durationMs: number | null } | null;
    readonly basePower: number;
    /** O fragmento que cada conjuração gasta e quantos há (spec 060); ausentes em servidor anterior. */
    readonly fragmentItemId?: string | null;
    readonly fragmentsHave?: number;
  }[];
  readonly mitigations: readonly {
    readonly itemId: string;
    readonly name: string;
    readonly quantity: number;
    readonly healthReduction: number;
    readonly blocksStatDrain: boolean;
  }[];
  readonly drains: readonly MagicStatDrainData[];
}

export interface MagicCastResult {
  readonly spellId: string;
  readonly power: number;
  readonly healthDrained: number;
  readonly healthRemaining: number;
  readonly statDrain: MagicStatDrainData | null;
  readonly skillGain: number;
}
