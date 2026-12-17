/**
 * Casos de uso dos Ritos da Governança: fundar cidade, candidatura (10.000 moedas), votação (1 voto por conta Player),
 * apuração mensal e políticas do Prefeito (impostos 0–25% e Santuário). (Spec 032; Manifesto IV 3.2 e 4.2; DEC-95.)
 */
import {
  CITY,
  type CityFoundRejection,
  type CityPolicy,
  type CityRecord,
  TOWN_HALL,
  atTownHall,
  electionWinner,
  validateCityFounding,
  validatePolicyUpdate,
} from '../domain/city';
import { CHARACTER, TAX_SINK } from '../domain/trade';
import type { CityBoard } from './city-ports';
import type { Clock, IdGenerator, UnitOfWork } from './ports';

export interface CityDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  /** Objetos do conteúdo: o resto que a obra limpa não impede a Câmara (spec 063). */
  readonly objects?: ReadonlyMap<string, { readonly clearable?: boolean }>;
}

export type FoundCityResult =
  | { readonly ok: true; readonly city: CityRecord }
  | { readonly ok: false; readonly reason: CityFoundRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NAME_TAKEN' };

export async function foundCity(deps: CityDeps, input: { playerId: string; characterId: string; name: string }): Promise<FoundCityResult> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const tile = await store.lockTile(ch.position, ch.level);
    const ownsCenterTile = Boolean(tile?.owner?.characterId === ch.id);
    const existing = await store.cities.listCities();
    const check = validateCityFounding({
      name: input.name,
      level: ch.level,
      ownsCenterTile,
      centerFree: !tile?.object || (deps.objects?.get(tile.object)?.clearable ?? false),
      center: ch.position,
      existingCenters: existing.map((c) => c.center),
      coins: ch.coins,
    });
    if (!check.ok) return check;

    const now = deps.clock.now();
    const city: CityRecord = {
      id: deps.ids.newId(),
      name: check.name,
      center: ch.position,
      radius: CITY.defaultRadius,
      mayorId: ch.id,
      landTaxPct: 0,
      marketTaxPct: CITY.defaultMarketTaxPct,
      sanctuary: false,
      electionCycle: 1,
      electionEndsAt: now + CITY.firstElectionMs,
      foundedAt: now,
    };
    const inserted = await store.cities.insertCity(city);
    if (inserted === 'NAME_TAKEN') return { ok: false, reason: 'NAME_TAKEN' };
    await store.writeTileObject(ch.position, 0, { object: TOWN_HALL, resources: {}, regrowsAt: null });
    await store.postLedger(ch.id, [{ delta: -check.cost, source: CHARACTER, sink: TAX_SINK, reason: 'CITY_FOUND' }], deps.ids.newId(), now);
    return { ok: true, city };
  });
}

export async function runForMayor(
  deps: CityDeps,
  input: { playerId: string; characterId: string; cityId: string },
): Promise<{ ok: true; cycle: number } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'NO_PROPERTY_IN_CITY' | 'NOT_ENOUGH_COINS' | 'ALREADY_CANDIDATE' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    if (!(await store.cities.hasPropertyInCity({ characterId: ch.id }, city.center, city.radius))) {
      return { ok: false, reason: 'NO_PROPERTY_IN_CITY' };
    }
    if (ch.coins < CITY.mayorFee) return { ok: false, reason: 'NOT_ENOUGH_COINS' };
    const now = deps.clock.now();
    const added = await store.cities.addCandidate(city.id, city.electionCycle, ch.id, now);
    if (added === 'ALREADY_CANDIDATE') return { ok: false, reason: 'ALREADY_CANDIDATE' };
    await store.postLedger(ch.id, [{ delta: -CITY.mayorFee, source: CHARACTER, sink: TAX_SINK, reason: 'MAYOR_FEE' }], deps.ids.newId(), now);
    return { ok: true, cycle: city.electionCycle };
  });
}

export async function voteMayor(
  deps: CityDeps,
  input: { playerId: string; characterId: string; cityId: string; candidateId: string },
): Promise<{ ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'NO_PROPERTY_IN_CITY' | 'NOT_A_CANDIDATE' | 'ALREADY_VOTED' | 'NOT_AT_TOWN_HALL' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    if (!(await store.cities.hasPropertyInCity({ playerId: input.playerId }, city.center, city.radius))) {
      return { ok: false, reason: 'NO_PROPERTY_IN_CITY' };
    }
    if (!(await store.cities.isCandidate(city.id, city.electionCycle, input.candidateId))) {
      return { ok: false, reason: 'NOT_A_CANDIDATE' };
    }
    // o voto é presencial, na Câmara Municipal (Manifesto IV 4.2; spec 066)
    if (!atTownHall(ch.position, ch.level, city.center)) return { ok: false, reason: 'NOT_AT_TOWN_HALL' };
    const cast = await store.cities.castVote(city.id, city.electionCycle, input.playerId, input.candidateId, deps.clock.now());
    if (cast === 'ALREADY_VOTED') return { ok: false, reason: 'ALREADY_VOTED' };
    return { ok: true };
  });
}

export async function concludeElection(
  deps: CityDeps,
  cityId: string,
): Promise<{ ok: true; mayorId: string | null; nextCycle: number } | { ok: false; reason: 'CITY_NOT_FOUND' | 'ELECTION_NOT_ENDED' }> {
  return deps.uow.run(async (store) => {
    const city = await store.cities.lockCity(cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    const now = deps.clock.now();
    if (now < city.electionEndsAt) return { ok: false, reason: 'ELECTION_NOT_ENDED' };
    const tallies = await store.cities.tallyVotes(city.id, city.electionCycle);
    const winner = electionWinner(tallies);
    const mayorId = winner ?? city.mayorId;
    const nextCycle = city.electionCycle + 1;
    await store.cities.advanceElection(city.id, { mayorId, elected: winner !== null || Boolean(city.mayorElected) }, nextCycle, now + CITY.electionCycleMs);
    return { ok: true, mayorId, nextCycle };
  });
}

export async function setCityPolicy(
  deps: CityDeps,
  input: { playerId: string; characterId: string; cityId: string; policy: CityPolicy },
): Promise<{ ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'CITY_NOT_FOUND' | 'NOT_MAYOR' | 'INVALID_TAX' | 'MAYOR_NOT_ELECTED' }> {
  return deps.uow.run(async (store) => {
    const ch = await store.lockCharacter(input.characterId);
    if (!ch) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (ch.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    const city = await store.cities.lockCity(input.cityId);
    if (!city) return { ok: false, reason: 'CITY_NOT_FOUND' };
    if (city.mayorId !== ch.id) return { ok: false, reason: 'NOT_MAYOR' };
    const valid = validatePolicyUpdate(input.policy);
    if (!valid.ok) return valid;
    // o Santuário é poder de Prefeito eleito (Manifesto IV 1.4 Regra 3; DEC-42): o fundador ainda não o tem
    if (input.policy.sanctuary && !city.mayorElected) return { ok: false, reason: 'MAYOR_NOT_ELECTED' };
    await store.cities.setPolicy(city.id, input.policy, city.center, city.radius);
    return { ok: true };
  });
}

export async function listCities(deps: Pick<CityDeps, 'uow'>): Promise<CityBoard[]> {
  return deps.uow.run((store) => store.cities.listCityBoards());
}
