/**
 * Casos de uso da Lei da Terra: reivindicar, abandonar e cobrar imposto semanal (spec 030; Manifesto IV 3.2 e 4.1; DEC-93).
 */
import { bitsOf, permsOf, upkeepWeekOf } from '../domain/clan';
import type { CityRecord } from '../domain/city';
import { type Axial, hexDistance } from '../domain/hex';
import { type ClaimRejection, type TileOwner, validateClaim, weeklyLandTax } from '../domain/territory';
import { CHARACTER, TAX_SINK } from '../domain/trade';
import type { Clock, GameStore, IdGenerator, UnitOfWork } from './ports';

export interface TerritoryDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly biomes: ReadonlyMap<string, { readonly requiresVessel?: boolean }>;
  readonly spawn: Axial;
}

export interface ClaimHexInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly forClan?: boolean;
}

export type ClaimHexRejection = ClaimRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'TILE_NOT_FOUND';
export type ClaimHexResult = { readonly ok: true; readonly owner: TileOwner; readonly cost: number } | { readonly ok: false; readonly reason: ClaimHexRejection };

export interface AbandonHexInput {
  readonly playerId: string;
  readonly characterId: string;
}

export type AbandonHexRejection = 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'TILE_NOT_FOUND' | 'NOT_OWNER';
export type AbandonHexResult = { readonly ok: true } | { readonly ok: false; readonly reason: AbandonHexRejection };

export type TaxOutcome =
  | { readonly status: 'UNOWNED' }
  | { readonly status: 'SKIP' }
  | { readonly status: 'PAID'; readonly tax: number }
  | { readonly status: 'RELEASED'; readonly tax: number };

const TREASURY_BIT = bitsOf('TREASURY');

async function hasClanTreasuryPerm(store: GameStore, characterId: string): Promise<{ clanId: string; allowed: boolean; treasury: number; arrears: number } | null> {
  const m = await store.membershipOf(characterId);
  if (!m) return null;
  const clan = await store.lockClan(m.clanId);
  if (!clan) return null;
  return { clanId: m.clanId, allowed: (permsOf(clan.ranks, m.rankId) & TREASURY_BIT) !== 0, treasury: clan.treasury, arrears: clan.arrears };
}

export async function claimHex(deps: TerritoryDeps, input: ClaimHexInput): Promise<ClaimHexResult> {
  return deps.uow.run(async (store) => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const tile = await store.lockTile(character.position, character.level);
    if (!tile) return { ok: false, reason: 'TILE_NOT_FOUND' };

    const forClan = Boolean(input.forClan);
    const clanCheck = forClan ? await hasClanTreasuryPerm(store, character.id) : null;
    const isLand = tile.terrain ? !(deps.biomes.get(tile.terrain)?.requiresVessel ?? false) : true;
    const ownedCount = forClan
      ? (clanCheck ? await store.countOwnedTiles({ clanId: clanCheck.clanId }) : 0)
      : await store.countOwnedTiles({ characterId: character.id });

    const check = validateClaim({
      level: character.level,
      isLand,
      position: character.position,
      spawn: deps.spawn,
      alreadyOwned: Boolean(tile.owner && (tile.owner.characterId || tile.owner.clanId)),
      forClan,
      hasClanPermission: Boolean(clanCheck?.allowed),
      ownedCount,
      // a terra do clã sai da tesouraria, como a torre e o imposto do clã (DEC-134)
      coins: forClan ? clanCheck?.treasury ?? 0 : character.coins,
    });
    if (!check.ok) return check;

    const now = deps.clock.now();
    const owner: TileOwner = forClan && clanCheck
      ? { characterId: null, clanId: clanCheck.clanId }
      : { characterId: character.id, clanId: null };
    if (forClan && clanCheck) {
      await store.updateTreasury(clanCheck.clanId, { treasury: clanCheck.treasury - check.cost, arrears: clanCheck.arrears }, [{ kind: 'LAND_CLAIM', delta: -check.cost, characterId: character.id, at: now }]);
    } else {
      await store.postLedger(character.id, [{ delta: -check.cost, source: CHARACTER, sink: TAX_SINK, reason: 'LAND_CLAIM' }], deps.ids.newId(), now);
    }
    await store.setTileOwner(character.position, owner, now, upkeepWeekOf(now));
    return { ok: true, owner, cost: check.cost };
  });
}

export async function abandonHex(deps: TerritoryDeps, input: AbandonHexInput): Promise<AbandonHexResult> {
  return deps.uow.run(async (store) => {
    const character = await store.lockCharacter(input.characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (character.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (character.level !== 0) return { ok: false, reason: 'NOT_OWNER' };
    const tile = await store.lockTile(character.position, 0);
    if (!tile) return { ok: false, reason: 'TILE_NOT_FOUND' };
    if (!tile.owner) return { ok: false, reason: 'NOT_OWNER' };

    const isPersonalOwner = tile.owner.characterId === character.id;
    let isClanManager = false;
    if (tile.owner.clanId) {
      const check = await hasClanTreasuryPerm(store, character.id);
      isClanManager = Boolean(check && check.clanId === tile.owner.clanId && check.allowed);
    }
    if (!isPersonalOwner && !isClanManager) return { ok: false, reason: 'NOT_OWNER' };

    await store.setTileOwner(character.position, null, 0, 0);
    return { ok: true };
  });
}

/** A taxa do prefeito sobre a terra: a da cidade cujo raio cobre o hexágono; fora de cidade, 0 (spec 058). */
export function landTaxPctAt(coord: Axial, cities: readonly CityRecord[]): number {
  return cities.find((c) => hexDistance(c.center, coord) <= c.radius)?.landTaxPct ?? 0;
}

/**
 * Cobra o imposto semanal de um hexágono (Manifesto IV 3.2; spec 058): uma vez por semana, do personagem dono (moedas)
 * ou do clã dono (tesouraria), com a taxa da cidade. Sem saldo, libera a posse (DEC-93).
 */
export async function collectLandTax(
  deps: Pick<TerritoryDeps, 'uow' | 'clock' | 'ids'>,
  coord: Axial,
  week: number,
  cities: readonly CityRecord[] = [],
): Promise<TaxOutcome> {
  return deps.uow.run(async (store) => {
    const tile = await store.lockTile(coord, 0);
    if (!tile?.owner || (!tile.owner.characterId && !tile.owner.clanId)) return { status: 'UNOWNED' };
    if ((tile.taxWeek ?? 0) >= week) return { status: 'SKIP' };
    const resourceValue = Object.values(tile.resources).reduce((sum, n) => sum + n, 0) * 10;
    const improvementValue = tile.object ? 100 : 0;
    const tax = weeklyLandTax(resourceValue, improvementValue, landTaxPctAt(coord, cities));
    const now = deps.clock.now();
    const paid = tile.owner.characterId
      ? await payFromCharacter(store, tile.owner.characterId, tax, deps.ids.newId(), now)
      : await payFromClan(store, tile.owner.clanId!, tax, now);
    if (!paid) {
      await store.setTileOwner(coord, null, 0, 0);
      return { status: 'RELEASED', tax };
    }
    await store.setTileTaxWeek(coord, week);
    return { status: 'PAID', tax };
  });
}

async function payFromCharacter(store: GameStore, characterId: string, tax: number, txId: string, now: number): Promise<boolean> {
  const owner = await store.lockCharacter(characterId);
  if (!owner || owner.coins < tax) return false;
  await store.postLedger(owner.id, [{ delta: -tax, source: CHARACTER, sink: TAX_SINK, reason: 'LAND_TAX' }], txId, now);
  return true;
}

async function payFromClan(store: GameStore, clanId: string, tax: number, now: number): Promise<boolean> {
  const clan = await store.lockClan(clanId);
  if (!clan || clan.treasury < tax) return false;
  await store.updateTreasury(clan.id, { treasury: clan.treasury - tax, arrears: clan.arrears }, [{ kind: 'LAND_TAX', delta: -tax, characterId: null, at: now }]);
  return true;
}
