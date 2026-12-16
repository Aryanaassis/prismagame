/**
 * Cerco (spec 057; DEC-120 Q4; DEC-126): golpear e reparar paredes e portões. Ações instantâneas, na transação do
 * hexágono travado, como o ataque à Torre de Controle (spec 031): o golpe usa o mesmo relógio de 2 s do PvP.
 */
import type { StructureContent } from '../domain/build';
import { pickInputs } from '../domain/craft';
import { admits } from '../domain/gate';
import type { TileState } from '../domain/gather';
import { type Axial, hexDistance } from '../domain/hex';
import { bestToolQuality } from '../domain/quality';
import { SIEGE, type SiegeLayer, type SiegeStrikeRejection, applySiegeStrike, faceHealth, repairCost, validateSiegeStrike } from '../domain/siege';
import { moverKeyOf, ownerKeysOf } from './keys';
import type { Clock, TileModularPatch, UnitOfWork } from './ports';

export interface SiegeDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly structures: ReadonlyMap<string, StructureContent>;
}

interface SiegeTarget {
  readonly playerId: string;
  readonly characterId: string;
  readonly target: Axial;
  readonly layer: SiegeLayer;
}

/** A camada pedida do hexágono: material, faces e dano. */
function layerOf(tile: TileState, layer: SiegeLayer): { type: string | null; mask: number; damage: number } {
  return layer === 'wall'
    ? { type: tile.wallType ?? null, mask: tile.wallMask ?? 0, damage: tile.wallDamage ?? 0 }
    : { type: tile.gateType ?? null, mask: tile.gateMask ?? 0, damage: tile.gateDamage ?? 0 };
}

function layerPatch(layer: SiegeLayer, type: string | null, mask: number, damage: number): TileModularPatch {
  return layer === 'wall'
    ? { wallType: mask === 0 ? null : type, wallMask: mask, wallDamage: damage }
    : { gateType: mask === 0 ? null : type, gateMask: mask, gateDamage: damage };
}

export type StrikeResult =
  | { readonly ok: true; readonly damage: number; readonly layerDamage: number; readonly faceHealth: number; readonly fell: boolean }
  | { readonly ok: false; readonly reason: SiegeStrikeRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' };

/** Golpeia uma face da parede ou do portão de um hexágono inimigo, em guerra ativa contra o clã do dono. */
export async function strikeStructure(deps: SiegeDeps, input: SiegeTarget & { readonly edge: number }): Promise<StrikeResult> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const mine = await store.membershipOf(ch.id);
    if (!mine) return { ok: false, reason: 'NOT_IN_CLAN' };
    const tile = await store.lockTile(input.target, ch.level);
    const layer = tile ? layerOf(tile, input.layer) : { type: null, mask: 0, damage: 0 };
    const ownerClan = tile ? (await ownerKeysOf(store, tile.owner))?.clanId ?? null : null;
    const war = ownerClan && ownerClan !== mine.clanId ? await store.findActiveWarBetween(mine.clanId, ownerClan) : null;
    const now = deps.clock.now();
    const check = validateSiegeStrike({
      attackerOnline: ch.isOnline,
      attackerPos: ch.position,
      target: input.target,
      layerMask: layer.mask,
      edge: input.edge,
      tools: ch.tools,
      attackerLastPvpAt: ch.lastPvpAt ?? 0,
      now,
      war,
    });
    if (!check.ok) return check;

    const health = faceHealth(layer.type);
    const after = applySiegeStrike({ mask: layer.mask, damage: layer.damage, edge: input.edge, damageDealt: check.damage, faceHealth: health });
    await store.setLastPvpAt(ch.id, now);
    await store.writeTileModular(input.target, ch.level, layerPatch(input.layer, layer.type, after.mask, after.damage));
    return { ok: true, damage: check.damage, layerDamage: after.damage, faceHealth: health, fell: after.fell };
  });
}

export type RepairRejection = 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'BUSY' | 'NOT_AT_LOCATION' | 'NOTHING_TO_REPAIR' | 'NOT_ALLOWED' | 'MISSING_TOOL' | 'MISSING_INPUTS';

/** Insumos da obra que põe este material (6 faces); sem obra conhecida, nenhum. */
function buildInputsOf(structures: ReadonlyMap<string, StructureContent>, material: string | null): Readonly<Record<string, number>> {
  for (const s of structures.values()) if ('object' in s.places && s.places.object === material) return s.inputs;
  return {};
}

/** Quem tem a chave do hexágono repara a camada com martelo, gastando material proporcional ao dano. */
export async function repairStructure(deps: SiegeDeps, input: SiegeTarget): Promise<{ ok: true; consumed: Record<string, number> } | { ok: false; reason: RepairRejection }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (ch.busyJobId) return { ok: false, reason: 'BUSY' };
    if (hexDistance(ch.position, input.target) > SIEGE.reach) return { ok: false, reason: 'NOT_AT_LOCATION' };
    const tile = await store.lockTile(input.target, ch.level);
    const layer = tile ? layerOf(tile, input.layer) : null;
    if (!tile || !layer || layer.mask === 0 || layer.damage === 0) return { ok: false, reason: 'NOTHING_TO_REPAIR' };
    const keys = await ownerKeysOf(store, tile.owner);
    if (!keys || !admits(keys, await moverKeyOf(store, ch.id))) return { ok: false, reason: 'NOT_ALLOWED' };
    if (bestToolQuality(ch.tools, SIEGE.repairToolTag) === null) return { ok: false, reason: 'MISSING_TOOL' };

    const cost = repairCost(buildInputsOf(deps.structures, layer.type), layer.damage, faceHealth(layer.type));
    const consumed = pickInputs(await store.inventoryOf(ch.id), cost);
    if (!consumed) return { ok: false, reason: 'MISSING_INPUTS' };
    await store.changeInventory(ch.id, { remove: consumed, add: [] });
    await store.writeTileModular(input.target, ch.level, layerPatch(input.layer, layer.type, layer.mask, 0));
    return { ok: true, consumed: cost };
  });
}
