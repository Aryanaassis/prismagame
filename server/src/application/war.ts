/**
 * Casos de uso das Doutrinas da Guerra: declarar guerra, erguer/atacar Torre de Controle e concluir guerra
 * (spec 031; Manifesto IV 4.3; DEC-94).
 */
import { atTownHall } from '../domain/city';
import { bitsOf, permsOf } from '../domain/clan';
import { bestWeapon } from '../domain/combat';
import { wornGear } from '../domain/equipment';
import type { Axial } from '../domain/hex';
import type { Level } from '../domain/walk';
import {
  WAR,
  type ClanWar,
  type ControlTower,
  type TowerAttackRejection,
  type WarDeclareRejection,
  applyTowerStrike,
  resolveWarWinner,
  validateTowerAttack,
  validateWarDeclaration,
} from '../domain/war';
import type { Clock, GameStore, IdGenerator, UnitOfWork } from './ports';
import { attributesOf } from './spellcraft';
import { auditOwner } from './territory';

export interface WarDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

const DIPLOMACY_BIT = bitsOf('DIPLOMACY');
const TREASURY_BIT = bitsOf('TREASURY');

async function memberClan(store: GameStore, characterId: string, permBit: number) {
  const m = await store.membershipOf(characterId);
  if (!m) return null;
  const clan = await store.lockClan(m.clanId);
  if (!clan) return null;
  return { clan, allowed: (permsOf(clan.ranks, m.rankId) & permBit) !== 0 };
}

export type DeclareWarResult =
  | { readonly ok: true; readonly war: ClanWar }
  | { readonly ok: false; readonly reason: WarDeclareRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' | 'CLAN_NOT_FOUND' | 'NOT_AT_TOWN_HALL' };

/** Existindo cidades, a guerra se declara na Câmara Municipal de uma delas (Manifesto IV 4.3; DEC-94 (1); spec 066). */
async function canDeclareHere(store: GameStore, at: { readonly position: Axial; readonly level: Level }): Promise<boolean> {
  const cities = await store.cities.listCities();
  return cities.length === 0 || cities.some((c) => atTownHall(at.position, at.level, c.center));
}

export async function declareWar(deps: WarDeps, input: { playerId: string; characterId: string; targetClanId: string }): Promise<DeclareWarResult> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const ctx = await memberClan(store, ch.id, DIPLOMACY_BIT);
    if (!ctx) return { ok: false, reason: 'NOT_IN_CLAN' };
    const target = await store.lockClan(input.targetClanId);
    if (!target) return { ok: false, reason: 'CLAN_NOT_FOUND' };

    const now = deps.clock.now();
    const [existing, attTruce, defTruce] = await Promise.all([
      store.findActiveWarBetween(ctx.clan.id, target.id),
      store.hasActiveTruce(ctx.clan.id, now),
      store.hasActiveTruce(target.id, now),
    ]);
    const check = validateWarDeclaration({
      attackerClanId: ctx.clan.id,
      defenderClanId: target.id,
      hasDiplomacyPerm: ctx.allowed,
      attackerArrears: ctx.clan.arrears,
      attackerTreasury: ctx.clan.treasury,
      alreadyAtWar: Boolean(existing),
      attackerInTruce: attTruce,
      defenderInTruce: defTruce,
    });
    if (!check.ok) return check;
    if (!(await canDeclareHere(store, ch))) return { ok: false, reason: 'NOT_AT_TOWN_HALL' };

    await store.updateTreasury(
      ctx.clan.id,
      { treasury: ctx.clan.treasury - check.cost, arrears: ctx.clan.arrears },
      [{ kind: 'WAR', delta: -check.cost, characterId: ch.id, at: now }],
    );
    const startsAt = now + WAR.warmupMs;
    const war: ClanWar = {
      id: deps.ids.newId(),
      attackerClanId: ctx.clan.id,
      defenderClanId: target.id,
      declaredAt: now,
      startsAt,
      endsAt: startsAt + WAR.durationMs,
      scoreAttacker: 0,
      scoreDefender: 0,
      status: 'WARMUP',
      winnerClanId: null,
      truceUntil: 0,
    };
    await store.insertWar(war);
    return { ok: true, war };
  });
}

export type BuildTowerResult =
  | { readonly ok: true; readonly tower: ControlTower }
  | { readonly ok: false; readonly reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' | 'NOT_ALLOWED' | 'NOT_OWNER' | 'TOWER_EXISTS' | 'NOT_ENOUGH_COINS' };

export async function buildControlTower(deps: WarDeps, input: { playerId: string; characterId: string }): Promise<BuildTowerResult> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const ctx = await memberClan(store, ch.id, TREASURY_BIT);
    if (!ctx) return { ok: false, reason: 'NOT_IN_CLAN' };
    if (!ctx.allowed) return { ok: false, reason: 'NOT_ALLOWED' };
    if (ch.level !== 0) return { ok: false, reason: 'NOT_OWNER' };
    const tile = await store.lockTile(ch.position, 0);
    if (!tile || tile.owner?.clanId !== ctx.clan.id) return { ok: false, reason: 'NOT_OWNER' };
    if (await store.lockControlTower(ch.position)) return { ok: false, reason: 'TOWER_EXISTS' };
    if (ctx.clan.treasury < WAR.towerBuildCost) return { ok: false, reason: 'NOT_ENOUGH_COINS' };

    const now = deps.clock.now();
    await store.updateTreasury(
      ctx.clan.id,
      { treasury: ctx.clan.treasury - WAR.towerBuildCost, arrears: ctx.clan.arrears },
      [{ kind: 'WAR', delta: -WAR.towerBuildCost, characterId: ch.id, at: now }],
    );
    const tower: ControlTower = {
      coord: ch.position,
      clanId: ctx.clan.id,
      health: WAR.towerHealth,
      maxHealth: WAR.towerHealth,
      value: WAR.towerValue,
      builtAt: now,
    };
    await store.putControlTower(tower);
    return { ok: true, tower };
  });
}

export type AttackTowerResult =
  | { readonly ok: true; readonly damage: number; readonly healthAfter: number; readonly destroyed: boolean; readonly pointsAwarded: number }
  | { readonly ok: false; readonly reason: TowerAttackRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_CLAN' | 'TOWER_NOT_FOUND' };

export async function attackControlTower(deps: WarDeps, input: { playerId: string; characterId: string; target: Axial }): Promise<AttackTowerResult> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const m = await store.membershipOf(ch.id);
    if (!m) return { ok: false, reason: 'NOT_IN_CLAN' };
    const tower = await store.lockControlTower(input.target);
    if (!tower) return { ok: false, reason: 'TOWER_NOT_FOUND' };

    const now = deps.clock.now();
    const war = await store.findActiveWarBetween(m.clanId, tower.clanId);
    const check = validateTowerAttack({
      attackerOnline: ch.isOnline,
      attackerLevel: ch.level,
      attackerPos: ch.position,
      towerPos: tower.coord,
      attackerLastPvpAt: ch.lastPvpAt ?? 0,
      now,
      war,
    });
    if (!check.ok || !war) return check.ok ? { ok: false, reason: 'NO_ACTIVE_WAR' } : check;

    const gear = wornGear(await store.gearOf(ch.id), ch.loadout);
    const strike = applyTowerStrike(tower.health, bestWeapon(gear.weapons, await attributesOf(store, ch.id, now)));
    await store.setLastPvpAt(ch.id, now);
    if (strike.destroyed) {
      await store.deleteControlTower(tower.coord);
      await store.setTileOwner(tower.coord, null, 0, 0);
      await store.land.putSpoil(tower.coord, war.id, m.clanId, now);
      await auditOwner(store, { actorPlayerId: ch.playerId, coord: tower.coord, before: { characterId: null, clanId: tower.clanId }, after: null, why: 'TOWER_DESTROYED', at: now });
      const side = war.attackerClanId === m.clanId ? 'attacker' : 'defender';
      await store.addWarScore(war.id, side, tower.value);
      return { ok: true, ...strike, pointsAwarded: tower.value };
    }
    await store.updateControlTowerHealth(tower.coord, strike.healthAfter);
    return { ok: true, ...strike, pointsAwarded: 0 };
  });
}

export async function concludeWar(deps: WarDeps, warId: string): Promise<{ ok: true; winnerClanId: string | null; truceUntil: number } | { ok: false; reason: 'WAR_NOT_FOUND' | 'WAR_NOT_ENDED' }> {
  return deps.uow.run(async (store) => {
    const war = await store.findWar(warId);
    if (!war) return { ok: false, reason: 'WAR_NOT_FOUND' };
    const now = deps.clock.now();
    if (war.status === 'ENDED') return { ok: true, winnerClanId: war.winnerClanId, truceUntil: war.truceUntil };
    if (now < war.endsAt) return { ok: false, reason: 'WAR_NOT_ENDED' };
    const { winnerClanId, loserClanId } = resolveWarWinner(war);
    const truceUntil = loserClanId ? now + WAR.truceMs : 0;
    await store.finishWar(war.id, winnerClanId, truceUntil);
    return { ok: true, winnerClanId, truceUntil };
  });
}

export async function listClanWars(deps: Pick<WarDeps, 'uow'>, input: { playerId: string; characterId: string }): Promise<{ ok: true; wars: ClanWar[] } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const m = await store.membershipOf(ch.id);
    if (!m) return { ok: true, wars: [] };
    return { ok: true, wars: await store.listWarsOf(m.clanId) };
  });
}
