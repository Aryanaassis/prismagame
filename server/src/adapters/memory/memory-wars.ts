/** Adaptador em memória das guerras de clãs e Torres de Controle (spec 031). */
import type { Axial } from '../../domain/hex';
import type { ClanWar, ControlTower } from '../../domain/war';

export interface WarState {
  wars: Record<string, ClanWar>;
  towers: Record<string, ControlTower>;
}

const towerKey = (c: Axial) => `${c.q},${c.r}`;

export function emptyWarState(): WarState {
  return { wars: {}, towers: {} };
}

export function insertWar(state: WarState, war: ClanWar): void {
  state.wars[war.id] = war;
}

export function findWar(state: WarState, warId: string): ClanWar | null {
  return state.wars[warId] ?? null;
}

export function findActiveWarBetween(state: WarState, clanA: string, clanB: string): ClanWar | null {
  return (
    Object.values(state.wars).find(
      (w) =>
        w.status !== 'ENDED' &&
        ((w.attackerClanId === clanA && w.defenderClanId === clanB) ||
          (w.attackerClanId === clanB && w.defenderClanId === clanA)),
    ) ?? null
  );
}

export function hasActiveTruce(state: WarState, clanId: string, now: number): boolean {
  return Object.values(state.wars).some((w) => {
    if (w.status !== 'ENDED' || w.truceUntil <= now || !w.winnerClanId) return false;
    const loser = w.winnerClanId === w.attackerClanId ? w.defenderClanId : w.attackerClanId;
    return loser === clanId;
  });
}

export function listWarsOf(state: WarState, clanId: string): ClanWar[] {
  return Object.values(state.wars)
    .filter((w) => w.attackerClanId === clanId || w.defenderClanId === clanId)
    .sort((a, b) => b.declaredAt - a.declaredAt);
}

export function addWarScore(state: WarState, warId: string, side: 'attacker' | 'defender', points: number): void {
  const war = state.wars[warId];
  if (!war) throw new Error(`guerra inexistente: ${warId}`);
  state.wars[warId] =
    side === 'attacker'
      ? { ...war, scoreAttacker: war.scoreAttacker + points }
      : { ...war, scoreDefender: war.scoreDefender + points };
}

export function finishWar(state: WarState, warId: string, winnerClanId: string | null, truceUntil: number): void {
  const war = state.wars[warId];
  if (!war) throw new Error(`guerra inexistente: ${warId}`);
  state.wars[warId] = { ...war, status: 'ENDED', winnerClanId, truceUntil };
}

export function putControlTower(state: WarState, tower: ControlTower): void {
  state.towers[towerKey(tower.coord)] = tower;
}

export function lockControlTower(state: WarState, coord: Axial): ControlTower | null {
  return state.towers[towerKey(coord)] ?? null;
}

export function updateControlTowerHealth(state: WarState, coord: Axial, health: number): void {
  const key = towerKey(coord);
  const t = state.towers[key];
  if (!t) throw new Error(`torre inexistente: ${key}`);
  state.towers[key] = { ...t, health };
}

export function deleteControlTower(state: WarState, coord: Axial): void {
  delete state.towers[towerKey(coord)];
}

export function listWarsToConclude(state: WarState, now: number, limit: number): string[] {
  return Object.values(state.wars)
    .filter((w) => w.status !== 'ENDED' && w.endsAt <= now)
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, limit)
    .map((w) => w.id);
}
