/**
 * Caso de uso: ataque PvP direto e Protocolo de Prioridade (spec 029; Manifesto IV Art. 1.1, 1.2 e 1.4; DEC-92).
 * Trava atacante e defensor em ordem determinística de ID (sem deadlock) dentro de uma única transação ACID.
 */
import type { MapRelation } from '../domain/clan';
import { type HunterFighter, bestArmor, bestWeapon, frailtyOf, healthAt } from '../domain/combat';
import type { CombatContent } from '../domain/game-content';
import { type Axial, sameHex } from '../domain/hex';
import { type PvpRejection, type PvpStrikeResult, resolvePvpStrike, validatePvpAttack } from '../domain/pvp';
import type { Rng } from '../domain/random';
import { findSkill, totalSkillValue } from '../domain/skills';
import { CHARACTER } from '../domain/trade';
import { cancelJob } from './cancel-job';
import { wornGear } from '../domain/equipment';
import { leaveAdrift } from './sailing';
import type { VesselBook } from '../domain/vessel';
import { attributesOf } from './spellcraft';
import type { CharacterRecord, Clock, GameStore, IdGenerator, UnitOfWork } from './ports';

export interface AttackCharacterDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly rng: Rng;
  readonly combat: CombatContent;
  readonly spawn: Axial;
  /** Embarcações (spec 070): o barco do derrotado fica onde ele caiu. */
  readonly vessels?: VesselBook;
}

export interface AttackCharacterInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly targetCharacterId: string;
}

export type AttackRejection = PvpRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'TARGET_NOT_FOUND';

export type AttackCharacterResult =
  | ({ readonly ok: true; readonly interrupted: boolean } & PvpStrikeResult)
  | { readonly ok: false; readonly reason: AttackRejection };

export async function attackCharacter(deps: AttackCharacterDeps, input: AttackCharacterInput): Promise<AttackCharacterResult> {
  if (input.characterId === input.targetCharacterId) return { ok: false, reason: 'CANNOT_ATTACK_SELF' };
  return deps.uow.run((store) => executeAttack(store, deps, input));
}

async function lockPair(store: GameStore, aId: string, bId: string): Promise<[CharacterRecord | null, CharacterRecord | null]> {
  if (aId < bId) {
    const a = await store.lockCharacter(aId);
    const b = await store.lockCharacter(bId);
    return [a, b];
  }
  const b = await store.lockCharacter(bId);
  const a = await store.lockCharacter(aId);
  return [a, b];
}

async function lockSanctuaries(store: GameStore, attacker: CharacterRecord, defender: CharacterRecord): Promise<[boolean, boolean]> {
  if (attacker.level === defender.level && sameHex(attacker.position, defender.position)) {
    const tile = await store.lockTile(attacker.position, attacker.level);
    const s = Boolean(tile?.sanctuary);
    return [s, s];
  }
  const aFirst = attacker.position.q < defender.position.q || (attacker.position.q === defender.position.q && attacker.position.r <= defender.position.r);
  if (aFirst) {
    const aTile = await store.lockTile(attacker.position, attacker.level);
    const dTile = await store.lockTile(defender.position, defender.level);
    return [Boolean(aTile?.sanctuary), Boolean(dTile?.sanctuary)];
  }
  const dTile = await store.lockTile(defender.position, defender.level);
  const aTile = await store.lockTile(attacker.position, attacker.level);
  return [Boolean(aTile?.sanctuary), Boolean(dTile?.sanctuary)];
}

async function clanRelation(store: GameStore, attackerId: string, defenderId: string): Promise<MapRelation> {
  const [mA, mD] = await Promise.all([store.membershipOf(attackerId), store.membershipOf(defenderId)]);
  if (!mA || !mD) return 'NEUTRAL';
  if (mA.clanId === mD.clanId) return 'OWN';
  const [clanA, clanB] = mA.clanId < mD.clanId ? [mA.clanId, mD.clanId] : [mD.clanId, mA.clanId];
  const rel = await store.getRelation(clanA, clanB);
  if (!rel || rel.status !== 'ACTIVE') return 'NEUTRAL';
  return rel.kind;
}

async function fighterOf(store: GameStore, combat: CombatContent, character: CharacterRecord, now: number): Promise<HunterFighter> {
  const gear = wornGear(await store.gearOf(character.id), character.loadout);
  const skill = (id: string) => findSkill(character.skills, id)?.value ?? 0;
  const attributes = await attributesOf(store, character.id, now);
  return {
    attackSkill: skill(combat.attackSkillId),
    defenseSkill: skill(combat.defenseSkillId),
    health: healthAt(character.health, now),
    rawDamage: bestWeapon(gear.weapons, attributes),
    armor: bestArmor(gear.armors),
    frailty: frailtyOf(attributes),
  };
}

async function interruptActiveJob(store: GameStore, defender: CharacterRecord, now: number): Promise<boolean> {
  if (!defender.busyJobId) return false;
  const job = await store.findJob(defender.busyJobId);
  if (!job || (job.status !== 'PENDING' && job.status !== 'RESOLVING')) return false;
  await cancelJob(store, job, now, 'PVP_INTERRUPTED');
  return true;
}

async function applyDefeat(store: GameStore, attackerId: string, defenderId: string, spawn: Axial, coinLoot: number, eventId: string, now: number): Promise<void> {
  await store.moveCharacter(defenderId, spawn, 0);
  if (coinLoot <= 0) return;
  const source = `${CHARACTER}:${defenderId}`;
  const sink = `${CHARACTER}:${attackerId}`;
  await store.postLedger(defenderId, [{ delta: -coinLoot, source, sink, reason: 'PVP_LOOT' }], eventId, now);
  await store.postLedger(attackerId, [{ delta: coinLoot, source, sink, reason: 'PVP_LOOT' }], eventId, now);
}

async function executeAttack(store: GameStore, deps: AttackCharacterDeps, input: AttackCharacterInput): Promise<AttackCharacterResult> {
  const [attacker, defender] = await lockPair(store, input.characterId, input.targetCharacterId);
  if (!attacker) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  if (attacker.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
  if (!defender) return { ok: false, reason: 'TARGET_NOT_FOUND' };

  const now = deps.clock.now();
  const [attackerSanctuary, defenderSanctuary] = await lockSanctuaries(store, attacker, defender);
  const relation = await clanRelation(store, attacker.id, defender.id);
  const check = validatePvpAttack({
    attackerId: attacker.id,
    defenderId: defender.id,
    attackerOnline: attacker.isOnline,
    attackerPos: attacker.position,
    defenderPos: defender.position,
    attackerLevel: attacker.level,
    defenderLevel: defender.level,
    attackerTotalSkill: totalSkillValue(attacker.skills),
    defenderTotalSkill: totalSkillValue(defender.skills),
    attackerLastPvpAt: attacker.lastPvpAt ?? 0,
    now,
    spawn: deps.spawn,
    attackerSanctuary,
    defenderSanctuary,
    relation,
  });
  if (!check.ok) return check;

  const interrupted = await interruptActiveJob(store, defender, now);
  const [attFighter, defFighter] = await Promise.all([
    fighterOf(store, deps.combat, attacker, now),
    fighterOf(store, deps.combat, defender, now),
  ]);
  const strike = resolvePvpStrike(attFighter, defFighter, defender.coins, deps.rng);
  const eventId = deps.ids.newId();

  await store.setLastPvpAt(attacker.id, now);
  if (strike.hit) await store.setHealth(defender.id, strike.defenderHealthAfter, now);
  if (strike.defeated) {
    await leaveAdrift(store, deps.vessels, defender, now);
    await applyDefeat(store, attacker.id, defender.id, deps.spawn, strike.coinLoot, eventId, now);
    await store.appendAudit({ actorPlayerId: attacker.playerId, action: 'PVP_DEFEAT', target: defender.id, before: { position: defender.position, level: defender.level }, after: { attackerId: attacker.id, coinLoot: strike.coinLoot }, occurredAt: now });
  }

  const payload = { attackerId: attacker.id, defenderId: defender.id, ...strike, interrupted };
  await store.appendEvent({ type: 'PVP_HIT', characterId: attacker.id, jobId: eventId, occurredAt: now, payload });
  await store.appendEvent({ type: 'PVP_HIT', characterId: defender.id, jobId: eventId, occurredAt: now, payload });
  return { ok: true, ...strike, interrupted };
}
