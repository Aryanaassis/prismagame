import { runBlocked, splitPrice, subscribeRun, toggleRun, vitalTexts, wantsRun } from '../vitals-view';
import type { Catalog, CharacterState } from '../protocol';

const NOW = 1_000_000;

describe('vigor e mana no cliente (spec 073)', () => {
  it('a barra conta os pontos entre as leituras e diz quando enche', () => {
    const stamina = { current: 40, max: 100, fullAt: NOW + 180_000, msPerPoint: 3000 };
    const mana = { current: 100, max: 100, fullAt: null, msPerPoint: 10_000 };
    expect(vitalTexts({ vitals: { stamina, mana } }, NOW).map((v) => v.long)).toEqual(['Vigor 40/100 · cheio em 3 min', 'Mana 100/100']);
    expect(vitalTexts({ vitals: { stamina, mana } }, NOW + 30_000)[0]!.current).toBe(50);
    expect(vitalTexts({ vitals: { stamina, mana } }, NOW + 999_000)[0]!.current).toBe(100);
    expect(vitalTexts({}, NOW)).toEqual([]);
  });

  it('a mana paga até metade; sem mana no servidor, o preço é o de antes', () => {
    expect(splitPrice(22, { current: 100, share: 0.5 })).toEqual({ health: 11, mana: 11 });
    expect(splitPrice(22, { current: 4, share: 0.5 })).toEqual({ health: 18, mana: 4 });
    expect(splitPrice(22, undefined)).toEqual({ health: 22, mana: 0 });
  });

  it('correr é preferência guardada; montado ou no barco, diz por que não adianta', () => {
    const changed = jest.fn();
    const stop = subscribeRun(changed);
    const before = wantsRun();
    toggleRun();
    expect([wantsRun(), changed.mock.calls.length, window.localStorage.getItem('prismma.correr')]).toEqual([!before, 1, before ? '0' : '1']);
    stop();
    toggleRun();
    expect(changed).toHaveBeenCalledTimes(1);
    const walker = { inventory: {} } as CharacterState;
    const riding = { inventory: { 'riding-horse': 1 } } as unknown as CharacterState;
    const RIDES = { items: [], resources: [], biomes: [], moveTimeMs: 1, transports: [{ id: 'riding-horse', kind: 'MOUNT', speedFactor: 0.6, carryBonusGrams: 20_000 }] } as unknown as Catalog;
    expect(runBlocked(walker, RIDES)).toBeNull();
    expect(runBlocked(riding, RIDES)).toContain('montaria');
    expect(runBlocked({ ...walker, vessels: [{ id: 'b', kind: 'RAFT', at: null, refits: {} }] }, RIDES)).toContain('barco');
  });
});
