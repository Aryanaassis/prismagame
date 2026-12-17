/** Adaptador em memória das cidades, eleições e políticas do Prefeito (spec 032). */
import type { CityBoard, CityStore } from '../../application/city-ports';
import type { CityRecord } from '../../domain/city';
import { hexDistance, hexesInRadius } from '../../domain/hex';
import { type MemoryState, tileKey } from './memory-state';

export interface CityState {
  cities: Record<string, CityRecord>;
  candidates: Record<string, true>; // `${cityId}:${cycle}:${characterId}`
  votes: Record<string, string>; // `${cityId}:${cycle}:${playerId}` -> candidateId
}

export function emptyCityState(): CityState {
  return { cities: {}, candidates: {}, votes: {} };
}

function ownerCharIds(state: MemoryState, who: { readonly characterId?: string; readonly playerId?: string }): Set<string> {
  const ids = new Set<string>();
  if (who.characterId) ids.add(who.characterId);
  if (who.playerId) {
    for (const c of Object.values(state.characters)) if (c.playerId === who.playerId) ids.add(c.id);
  }
  return ids;
}

function applySanctuary(state: MemoryState, center: { readonly q: number; readonly r: number }, radius: number, sanctuary: boolean): void {
  for (const [k, tile] of Object.entries(state.tiles)) {
    if ((tile.level ?? 0) === 0 && hexDistance(tile.coord, center) <= radius) state.tiles[k] = { ...tile, sanctuary };
  }
  // mundo planetário (spec 056): o chão intocado do raio também vira Santuário, materializado do atlas
  if (!sanctuary || !state.tileFallback) return;
  for (const coord of hexesInRadius(center, radius)) {
    const key = tileKey(coord, 0);
    if (state.tiles[key]) continue;
    const sample = state.tileFallback(coord, 0);
    if (sample) state.tiles[key] = { ...sample, sanctuary: true };
  }
}

/** Nome do Prefeito e candidatos da eleição em curso, por nome; personagem apagado não aparece. */
function cityBoard(state: MemoryState, city: CityRecord): CityBoard {
  const nameOf = (id: string) => state.characters[id]?.name ?? null;
  const prefix = `${city.id}:${city.electionCycle}:`;
  const ids = Object.keys(state.cities.candidates).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
  const candidates = ids.flatMap((characterId) => {
    const name = nameOf(characterId);
    return name ? [{ characterId, name }] : [];
  });
  return { ...city, mayorName: city.mayorId ? nameOf(city.mayorId) : null, candidates: candidates.sort((a, b) => (a.name < b.name ? -1 : 1)) };
}

export function createMemoryCityStore(state: MemoryState, beforeCall: (op: string) => void): CityStore {
  const cs = () => state.cities;
  return {
    async insertCity(city) {
      beforeCall('insertCity');
      const taken = Object.values(cs().cities).some((c) => c.name.toLowerCase() === city.name.toLowerCase());
      if (taken) return 'NAME_TAKEN';
      cs().cities[city.id] = { ...city, mayorElected: city.mayorElected ?? false };
      return 'OK';
    },
    async lockCity(cityId) {
      beforeCall('lockCity');
      return cs().cities[cityId] ?? null;
    },
    async listCitiesDueElection(now, limit) {
      beforeCall('listCitiesDueElection');
      return Object.values(cs().cities).filter((c) => c.electionEndsAt <= now).sort((a, b) => a.electionEndsAt - b.electionEndsAt).slice(0, limit).map((c) => c.id);
    },
    async listCities() {
      beforeCall('listCities');
      return Object.values(cs().cities).sort((a, b) => a.foundedAt - b.foundedAt);
    },
    async listCityBoards() {
      beforeCall('listCityBoards');
      return Object.values(cs().cities).sort((a, b) => a.foundedAt - b.foundedAt).map((c) => cityBoard(state, c));
    },
    async hasPropertyInCity(who, center, radius) {
      beforeCall('hasPropertyInCity');
      const charIds = ownerCharIds(state, who);
      return Object.values(state.tiles).some(
        (t) =>
          (t.level ?? 0) === 0 &&
          hexDistance(t.coord, center) <= radius &&
          Boolean(t.owner?.characterId && charIds.has(t.owner.characterId)),
      );
    },
    async addCandidate(cityId, cycle, characterId) {
      beforeCall('addCandidate');
      const key = `${cityId}:${cycle}:${characterId}`;
      if (cs().candidates[key]) return 'ALREADY_CANDIDATE';
      cs().candidates[key] = true;
      return 'OK';
    },
    async isCandidate(cityId, cycle, characterId) {
      beforeCall('isCandidate');
      return Boolean(cs().candidates[`${cityId}:${cycle}:${characterId}`]);
    },
    async castVote(cityId, cycle, playerId, candidateId) {
      beforeCall('castVote');
      const key = `${cityId}:${cycle}:${playerId}`;
      if (cs().votes[key]) return 'ALREADY_VOTED';
      cs().votes[key] = candidateId;
      return 'OK';
    },
    async tallyVotes(cityId, cycle) {
      beforeCall('tallyVotes');
      const prefix = `${cityId}:${cycle}:`;
      const counts = new Map<string, number>();
      for (const [k, cand] of Object.entries(cs().votes)) {
        if (k.startsWith(prefix)) counts.set(cand, (counts.get(cand) ?? 0) + 1);
      }
      return [...counts.entries()].map(([candidateId, votes]) => ({ candidateId, votes }));
    },
    async setPolicy(cityId, policy, center, radius) {
      beforeCall('setPolicy');
      const city = cs().cities[cityId];
      if (!city) throw new Error(`cidade inexistente: ${cityId}`);
      cs().cities[cityId] = { ...city, ...policy };
      applySanctuary(state, center, radius, policy.sanctuary);
    },
    async advanceElection(cityId, { mayorId, elected }, nextCycle, nextEndsAt) {
      beforeCall('advanceElection');
      const city = cs().cities[cityId];
      if (!city) throw new Error(`cidade inexistente: ${cityId}`);
      cs().cities[cityId] = { ...city, mayorId, mayorElected: elected, electionCycle: nextCycle, electionEndsAt: nextEndsAt };
    },
  };
}
