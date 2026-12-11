import { concludeElection, foundCity, listCities, runForMayor, setCityPolicy, voteMayor, type CityDeps } from '../../src/application/cities';
import { claimHex } from '../../src/application/territory';
import { movementRules } from '../../src/domain/game-content';
import { buildWorld, characterSeed } from '../support/world';

const SPAWN = { q: 0, r: 0 };
const BIOMES = movementRules([{ id: 'PLAINS', moveCost: 1, traversal: 'LAND' }]);

function world() {
  const w = buildWorld({
    tiles: [
      { coord: SPAWN, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 30, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 31, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 32, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    characters: [
      characterSeed('c1', { playerId: 'p1', position: { q: 30, r: 0 }, coins: 30_000 }),
      characterSeed('c2', { playerId: 'p2', position: { q: 31, r: 0 }, coins: 30_000 }),
      // Segundo personagem da mesma conta p2 (Manifesto IV 4.2: só 1 voto por conta Player!)
      characterSeed('c2b', { playerId: 'p2', position: { q: 32, r: 0 }, coins: 30_000 }),
    ],
  });
  let now = 1_700_000_000_000;
  let seq = 0;
  const cityDeps: CityDeps = {
    uow: w.uow,
    clock: { now: () => now },
    ids: { newId: () => `city-${++seq}` },
  };
  return { ...w, cityDeps, setNow: (t: number) => { now = t; } };
}

describe('cidades, Prefeito, eleições e Santuário (spec 032; Manifesto IV 3.2 e 4.2)', () => {
  it('ciclo completo: fundar cidade -> candidatura (10k) -> 1 voto por conta Player -> apuração -> Santuário e impostos', async () => {
    const w = world();
    const tDeps = { ...w.cityDeps, biomes: BIOMES, spawn: SPAWN };
    // c1, c2 e c2b reivindicam seus hexes
    expect((await claimHex(tDeps, { playerId: 'p1', characterId: 'c1' })).ok).toBe(true);
    expect((await claimHex(tDeps, { playerId: 'p2', characterId: 'c2' })).ok).toBe(true);
    expect((await claimHex(tDeps, { playerId: 'p2', characterId: 'c2b' })).ok).toBe(true);

    // c1 funda "Porto Alvo" (10.000 moedas no livro-razão)
    const founded = await foundCity(w.cityDeps, { playerId: 'p1', characterId: 'c1', name: 'Porto Alvo' });
    expect(founded.ok).toBe(true);
    if (!founded.ok) return;
    expect(founded.city.mayorId).toBe('c1');
    expect(await listCities(w.cityDeps)).toHaveLength(1);

    // c2 se candidata a Prefeito pagando 10.000 moedas
    const run = await runForMayor(w.cityDeps, { playerId: 'p2', characterId: 'c2', cityId: founded.city.id });
    expect(run).toEqual({ ok: true, cycle: 1 });

    // c2 vota em si mesmo; c2b (mesma conta p2) é recusado com ALREADY_VOTED (Manifesto IV 4.2)
    expect(await voteMayor(w.cityDeps, { playerId: 'p2', characterId: 'c2', cityId: founded.city.id, candidateId: 'c2' })).toEqual({ ok: true });
    expect(await voteMayor(w.cityDeps, { playerId: 'p2', characterId: 'c2b', cityId: founded.city.id, candidateId: 'c2' })).toEqual({ ok: false, reason: 'ALREADY_VOTED' });

    // Antes do fim do mês não apura
    expect(await concludeElection(w.cityDeps, founded.city.id)).toEqual({ ok: false, reason: 'ELECTION_NOT_ENDED' });

    // Fim do ciclo mensal: c2 é eleito Prefeito
    w.setNow(founded.city.electionEndsAt + 1000);
    expect(await concludeElection(w.cityDeps, founded.city.id)).toEqual({ ok: true, mayorId: 'c2', nextCycle: 2 });

    // c1 (ex-prefeito) não pode mais mudar política; c2 (novo Prefeito) ajusta impostos e ativa Santuário
    expect(await setCityPolicy(w.cityDeps, { playerId: 'p1', characterId: 'c1', cityId: founded.city.id, policy: { landTaxPct: 10, marketTaxPct: 8, sanctuary: true } }))
      .toEqual({ ok: false, reason: 'NOT_MAYOR' });
    expect(await setCityPolicy(w.cityDeps, { playerId: 'p2', characterId: 'c2', cityId: founded.city.id, policy: { landTaxPct: 10, marketTaxPct: 8, sanctuary: true } }))
      .toEqual({ ok: true });

    // Hexágono dentro da cidade agora tem sanctuary = true (protegido contra PvP da Spec 029!)
    expect((await w.uow.run((s) => s.lockTile({ q: 31, r: 0 })))?.sanctuary).toBe(true);
  });
});
