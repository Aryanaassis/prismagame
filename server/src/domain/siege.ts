/**
 * Cerco (spec 057; DEC-120 Q4; números provisórios na DEC-126): paredes e portões têm vida e só se golpeiam durante
 * guerra de clãs ativa contra o dono, com ferramenta. O dano fica por hexágono e camada (dois inteiros, DEC-80); a face
 * golpeada cai quando o dano da camada chega à vida de uma face, e o dano volta a 0.
 */
import { type Axial, hexDistance } from './hex';
import type { ToolInstance } from './quality';
import { type ClanWar, warStatusAt } from './war';

export const SIEGE = {
  /** O mesmo relógio do PvP e da Torre de Controle (spec 029, spec 031). */
  cooldownMs: 2000,
  reach: 1,
  /** Vida de uma face, por material (PROVISÓRIO, DEC-126). */
  faceHealth: { WALL_WOOD: 100, WALL_STONE: 300, GATE_WOOD: 150 } as Readonly<Record<string, number>>,
  /** Dano de um golpe pela etiqueta da ferramenta (PROVISÓRIO, DEC-126). */
  toolDamage: { pickaxe: 20, hammer: 12 } as Readonly<Record<string, number>>,
  /** A ferramenta do reparo. */
  repairToolTag: 'hammer',
} as const;

export type SiegeLayer = 'wall' | 'gate';

/** Vida de uma face do material; o desconhecido vale a da parede de madeira. */
export function faceHealth(material: string | null | undefined): number {
  return (material ? SIEGE.faceHealth[material] : undefined) ?? SIEGE.faceHealth.WALL_WOOD!;
}

/** Dano da melhor ferramenta de cerco que o personagem leva; 0 sem nenhuma. */
export function siegeDamage(tools: readonly ToolInstance[]): number {
  let best = 0;
  for (const t of tools) best = Math.max(best, SIEGE.toolDamage[t.tag] ?? 0);
  return best;
}

export type SiegeStrikeRejection = 'OFFLINE' | 'TARGET_NOT_IN_RANGE' | 'NO_STRUCTURE' | 'NO_ACTIVE_WAR' | 'PVP_COOLDOWN' | 'MISSING_TOOL';

export interface SiegeStrikeInput {
  readonly attackerOnline: boolean;
  readonly attackerPos: Axial;
  readonly target: Axial;
  /** Máscara da camada golpeada (parede ou portão) no hexágono alvo. */
  readonly layerMask: number;
  readonly edge: number;
  readonly tools: readonly ToolInstance[];
  readonly attackerLastPvpAt: number;
  readonly now: number;
  /** A guerra entre o clã de quem golpeia e o clã do dono; null se não há. */
  readonly war: Pick<ClanWar, 'status' | 'startsAt' | 'endsAt'> | null;
}

export function validateSiegeStrike(input: SiegeStrikeInput): { readonly ok: true; readonly damage: number } | { readonly ok: false; readonly reason: SiegeStrikeRejection } {
  if (!input.attackerOnline) return { ok: false, reason: 'OFFLINE' };
  if (hexDistance(input.attackerPos, input.target) > SIEGE.reach) return { ok: false, reason: 'TARGET_NOT_IN_RANGE' };
  if (!Number.isInteger(input.edge) || input.edge < 0 || input.edge > 5 || (input.layerMask & (1 << input.edge)) === 0) return { ok: false, reason: 'NO_STRUCTURE' };
  if (!input.war || warStatusAt(input.war, input.now) !== 'ACTIVE') return { ok: false, reason: 'NO_ACTIVE_WAR' };
  if (input.attackerLastPvpAt > 0 && input.now - input.attackerLastPvpAt < SIEGE.cooldownMs) return { ok: false, reason: 'PVP_COOLDOWN' };
  const damage = siegeDamage(input.tools);
  if (damage <= 0) return { ok: false, reason: 'MISSING_TOOL' };
  return { ok: true, damage };
}

/** Aplica um golpe na camada: soma o dano; ao chegar à vida da face, a face golpeada cai e o dano volta a 0. */
export function applySiegeStrike(s: { mask: number; damage: number; edge: number; damageDealt: number; faceHealth: number }): { mask: number; damage: number; fell: boolean } {
  const damage = s.damage + s.damageDealt;
  if (damage < s.faceHealth) return { mask: s.mask, damage, fell: false };
  return { mask: s.mask & ~(1 << s.edge) & 63, damage: 0, fell: true };
}

/** Insumos do reparo: por insumo da obra (6 faces), `ceil(qtd / 6 × dano / vida da face)`, no mínimo 1. */
export function repairCost(buildInputs: Readonly<Record<string, number>>, damage: number, health: number): Record<string, number> {
  const share = Math.min(1, damage / health);
  const out: Record<string, number> = {};
  for (const [id, qty] of Object.entries(buildInputs)) out[id] = Math.max(1, Math.ceil((qty / 6) * share - 1e-9));
  return out;
}
