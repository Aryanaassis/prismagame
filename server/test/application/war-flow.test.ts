import { foundClan } from '../../src/application/clans';
import { depositToTreasury } from '../../src/application/clan-treasury';
import { claimHex } from '../../src/application/territory';
import { attackControlTower, buildControlTower, concludeWar, declareWar, listClanWars, type WarDeps } from '../../src/application/war';
import { movementRules } from '../../src/domain/game-content';
import { WAR } from '../../src/domain/war';
import { buildWorld, characterSeed } from '../support/world';

const SPAWN = { q: 0, r: 0 };
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
const BIOMES = movementRules([{ id: 'PLAINS', moveCost: 1, traversal: 'LAND' }]);

function world() {
  const w = buildWorld({
    tiles: [
      { coord: SPAWN, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 10, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 11, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    items: {
      ram: { name: 'Aríete', weightGrams: 1000, weaponDamage: 500, weaponAttribute: 'strength' },
    },
    characters: [
      characterSeed('c1', { position: { q: 10, r: 0 }, coins: 100_000, inventory: { ram: 1 } }),
      characterSeed('c2', { position: { q: 11, r: 0 }, coins: 100_000 }),
    ],
  });
  let now = 1_700_000_000_000;
  let seq = 0;
  const warDeps: WarDeps = {
    uow: w.uow,
    clock: { now: () => now },
    ids: { newId: () => `war-${++seq}` },
  };
  return { ...w, warDeps, setNow: (t: number) => { now = t; }, now: () => now };
}

describe('guerra de clãs e Torres de Controle (spec 031; Manifesto IV 4.3)', () => {
  it('ciclo completo: declarar (50k) -> construir torre -> destruir em guerra ativa -> concluir -> trégua de 30d', async () => {
    const w = world();
    const k1 = await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    const k2 = await foundClan(w.deps, { ...as('c2'), name: 'Serra', tag: 'SER' });
    if (!k1.ok || !k1.clanId || !k2.ok || !k2.clanId) throw new Error('expected clans');

    await depositToTreasury(w.deps, { ...as('c1'), amount: 60_000 });
    await depositToTreasury(w.deps, { ...as('c2'), amount: 60_000 });

    // Clã 2 reivindica (11, 0) e ergue uma Torre de Controle
    const claimed = await claimHex({ ...w.warDeps, biomes: BIOMES, spawn: SPAWN }, { ...as('c2'), forClan: true });
    expect(claimed.ok).toBe(true);
    const tower = await buildControlTower(w.warDeps, as('c2'));
    expect(tower.ok).toBe(true);

    // Clã 1 declara guerra ao Clã 2 (debita 50.000 da tesouraria)
    const decl = await declareWar(w.warDeps, { ...as('c1'), targetClanId: k2.clanId });
    expect(decl.ok).toBe(true);
    if (!decl.ok) return;
    expect(decl.war.status).toBe('WARMUP');
    expect((await w.uow.run((s) => s.lockClan(k1.clanId!)))?.treasury).toBe(10_000);

    // Durante warmup (24 h), ataque à torre é recusado
    expect(await attackControlTower(w.warDeps, { ...as('c1'), target: { q: 11, r: 0 } })).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });

    // Avança 24 h: guerra fica ativa e c1 destrói a torre com o Aríete
    w.setNow(decl.war.startsAt + 1000);
    const atk = await attackControlTower(w.warDeps, { ...as('c1'), target: { q: 11, r: 0 } });
    expect(atk).toEqual({ ok: true, damage: 525, healthAfter: 0, destroyed: true, pointsAwarded: WAR.towerValue });
    // Posse do hexágono (11, 0) foi liberada
    expect((await w.uow.run((s) => s.lockTile({ q: 11, r: 0 })))?.owner).toBeUndefined();

    // Antes de acabar os 7 dias não conclui
    expect(await concludeWar(w.warDeps, decl.war.id)).toEqual({ ok: false, reason: 'WAR_NOT_ENDED' });

    // Após 7 dias: Clã 1 vence e Clã 2 entra em trégua de 30 dias
    w.setNow(decl.war.endsAt + 1000);
    const done = await concludeWar(w.warDeps, decl.war.id);
    expect(done).toEqual({ ok: true, winnerClanId: k1.clanId, truceUntil: w.now() + WAR.truceMs });

    // Clã 2 em trégua não pode declarar nem sofrer guerra
    expect(await declareWar(w.warDeps, { ...as('c2'), targetClanId: k1.clanId })).toEqual({ ok: false, reason: 'IN_TRUCE' });
    const list = await listClanWars(w.warDeps, as('c1'));
    expect(list.ok && list.wars.length).toBe(1);
  });
});
