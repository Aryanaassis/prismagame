/**
 * Job de ação com timer e sua máquina de estados.
 * Ref: Manifesto Cap. II Art. 2 ("Criação do Job", "Execução", "Resolução"); docs/central-system.md §5.
 *
 *   PENDING ──claim──▶ RESOLVING ──▶ DONE
 *      ▲                   │
 *      └──── rearma ───────┘        (caminhada, um passo por vez: spec 009 FR-004)
 *   PENDING ou RESOLVING ──────────▶ CANCELLED
 */
import type { TradeJobData } from './trade';
import type { StructureContent } from './build';
import type { HunterFighter } from './combat';
import type { RecipeDefinition } from './content';
import type { CreatureContent } from './game-content';
import type { InventoryStack } from './craft';
import type { Axial } from './hex';
import type { PortalKind } from './portals';
import type { Level, Place, WalkStep } from './walk';

export type ActionType = 'GATHER' | 'MOVE' | 'CRAFT' | 'HUNT' | 'BUILD' | 'EXPLORE' | 'PROSPECT' | 'TERRAFORM' | 'ENTER_DUNGEON' | 'LEAVE_DUNGEON' | 'TRADE';
export type JobStatus = 'PENDING' | 'RESOLVING' | 'DONE' | 'CANCELLED';

export interface ActionJob {
  readonly id: string;
  readonly characterId: string;
  readonly type: ActionType;
  /** Recurso coletado (GATHER); null no movimento (MOVE). */
  readonly resourceId: string | null;
  readonly target: Axial;
  readonly status: JobStatus;
  readonly createdAt: number;
  readonly completesAt: number;
  /** Só no CRAFT: a receita da hora do início e os insumos retirados (spec 005 FR-010, FR-015). */
  readonly craft?: CraftJobData;
  /** Só no HUNT: a criatura e o caçador da hora do início (spec 006 FR-003, FR-014); a resolução só simula. */
  readonly hunt?: HuntJobData;
  /** Só no MOVE (spec 009 FR-004): o nível do passo em curso e o resto do caminho. Sem ele, um passo na superfície. */
  readonly walk?: WalkJobData;
  /** Só no BUILD (spec 011 FR-002): a construção da hora do início, o nível do alvo e os materiais que saíram. */
  readonly build?: BuildJobData;
  /** Só no EXPLORE (spec 014 FR-006): o portal e o tipo (com o loot) da hora do início. */
  readonly explore?: ExploreJobData;
  /** Só no TRADE (spec 020 FR-003): a negociação e os preços da hora do início. */
  readonly trade?: TradeJobData;
  /** Só no GATHER (spec 079): a coleta continua sozinha depois deste golpe. */
  readonly gather?: GatherAuto;
}

/** Coleta automática (spec 079; DEC-164): até o objeto esvaziar, ou seguindo para o próximo (pagando vigor). */
export type GatherMode = 'repeat' | 'roam';

export interface GatherAuto {
  readonly mode: GatherMode;
}

/** A coleta que a caminhada itinerante retoma ao chegar. */
export interface GatherNext {
  readonly resourceId: string;
  readonly target: Axial;
  readonly mode: GatherMode;
}

export interface ExploreJobData {
  readonly portalId: string;
  readonly kind: PortalKind;
}

export interface BuildJobData {
  readonly structure: StructureContent;
  readonly level: Level;
  readonly consumed: readonly InventoryStack[];
  /** Máscara modular de 6 bits (1..63) para pisos parciais ou paredes por face (spec 045). */
  readonly mask?: number;
  /** Desmonte (spec 049 FR-002): `mask` são os bits a tirar e `consumed` fica vazio; o material volta na conclusão. */
  readonly dismantle?: true;
}

export interface WalkJobData {
  /** Nível do `target` (o passo em curso). */
  readonly level: Level;
  /** Passos depois do em curso, com a duração de cada um. */
  readonly rest: readonly WalkStep[];
  readonly destination: Place;
  /** Viagem longa (spec 071): o destino final; `destination` é só o fim do trecho em curso. */
  readonly goal?: Place;
  /** Correndo (spec 073): o vigor que sobra para os próximos passos; ausente, anda. */
  readonly run?: number;
  /** Os próximos pontos de parada da rota. */
  readonly course?: readonly Axial[];
  /** Coleta itinerante (spec 079): ao chegar, coleta aqui. */
  readonly then?: GatherNext;
}

export interface HuntJobData {
  readonly creature: CreatureContent;
  readonly hunter: HunterFighter;
  readonly skillIds: { readonly attack: string; readonly defense: string };
}

export interface CraftJobData {
  readonly recipe: RecipeDefinition;
  readonly consumed: readonly InventoryStack[];
}

// RESOLVING → PENDING: a caminhada rearmada para o passo seguinte (spec 009 FR-004).
const ALLOWED: Readonly<Record<JobStatus, readonly JobStatus[]>> = {
  PENDING: ['RESOLVING', 'CANCELLED'],
  RESOLVING: ['DONE', 'CANCELLED', 'PENDING'],
  DONE: [],
  CANCELLED: [],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return ALLOWED[from].includes(to);
}

/** Um job só pode ser reivindicado para resolução se está PENDING e já venceu. */
export function isClaimable(job: ActionJob, now: number): boolean {
  return job.status === 'PENDING' && job.completesAt <= now;
}

/**
 * Peso que uma criação em andamento ainda pode pôr no inventário, no pior caso: a entrega do produto (sucesso)
 * ou a devolução dos insumos (cancelamento). O editor de itens conta isto para não tornar a entrega impossível.
 */
export function pendingCraftGrams(craft: CraftJobData, weightOf: (itemId: string) => number): number {
  const output = weightOf(craft.recipe.outputItemId) * craft.recipe.outputQuantity;
  const refund = craft.consumed.reduce((sum, s) => sum + weightOf(s.itemId) * s.quantity, 0);
  return Math.max(output, refund);
}
