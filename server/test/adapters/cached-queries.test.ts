/** Cache do catálogo (spec 038 FR-004) e repasse das demais leituras, inclusive os contadores do mundo (spec 061). */
import { CachedGameQueries } from '../../src/adapters/cache/cached-queries';
import type { GameQueries } from '../../src/application/ports';

const answers = (over: Partial<Record<keyof GameQueries, unknown>> = {}) =>
  new Proxy({} as Record<string, jest.Mock>, {
    get: (seen, name: string) => {
      if (name in over && over[name as keyof GameQueries] === undefined) return undefined;
      return (seen[name] ??= jest.fn(async () => over[name as keyof GameQueries] ?? name));
    },
  }) as unknown as GameQueries & Record<string, jest.Mock>;

describe('CachedGameQueries', () => {
  it('o catálogo é lido uma vez até vencer ou ser invalidado; sem prazo, nunca se guarda', async () => {
    let now = 0;
    const inner = answers();
    const cached = new CachedGameQueries(inner, 1_000, () => now);
    await cached.catalog();
    await cached.catalog();
    expect(inner.catalog).toHaveBeenCalledTimes(1);
    now = 1_000;
    await cached.catalog();
    cached.invalidateCatalog();
    await cached.catalog();
    expect(inner.catalog).toHaveBeenCalledTimes(3);
    const raw = answers();
    const none = new CachedGameQueries(raw, 0);
    await none.catalog();
    await none.catalog();
    expect(raw.catalog).toHaveBeenCalledTimes(2);
  });

  it('as outras leituras passam direto, com os mesmos argumentos', async () => {
    const inner = answers();
    const cached = new CachedGameQueries(inner);
    const at = { q: 1, r: 2 };
    const calls: [keyof GameQueries, unknown[]][] = [
      ['listCharacters', ['p']], ['getCharacter', ['c']], ['tilesInRadius', [at, 3, 0]], ['lodCounts', [0, 5, []]], ['worldCounters', [['vol:a:b']]],
      ['clanScreen', ['c']], ['publicClan', ['k']], ['listClans', [0]], ['charactersInRadius', ['c', at, 3, 0]], ['characterRankings', [1]], ['clanRankings', [2]], ['viewportSnapshot', ['c', 4]],
    ];
    for (const [name, args] of calls) {
      expect(await (cached[name] as (...a: unknown[]) => Promise<unknown>)(...args)).toBe(name);
      expect(inner[name]).toHaveBeenCalledWith(...args);
    }
  });

  it('sem retrato único do viewport, monta com as leituras separadas; personagem inexistente é nulo', async () => {
    const hero = { playerId: 'p', position: { q: 0, r: 0 }, level: 0 };
    const cached = new CachedGameQueries(answers({ viewportSnapshot: undefined, getCharacter: hero, tilesInRadius: [], charactersInRadius: [], clanScreen: { clan: { id: 'k' } } }));
    expect(await cached.viewportSnapshot('c', 4)).toEqual({ ...hero, viewerClanId: 'k', tiles: [], characters: [] });
    const lone = new CachedGameQueries(answers({ viewportSnapshot: undefined, getCharacter: hero, clanScreen: { clan: null } }));
    expect((await lone.viewportSnapshot('c', 4))?.viewerClanId).toBeNull();
    const gone = new CachedGameQueries(answers({ viewportSnapshot: undefined, getCharacter: null as unknown }));
    (gone as unknown as { inner: { getCharacter: () => Promise<null> } }).inner.getCharacter = async () => null;
    expect(await gone.viewportSnapshot('c', 4)).toBeNull();
  });
});
