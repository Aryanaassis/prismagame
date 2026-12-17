import { readFileSync } from 'fs';
import { join } from 'path';
import type { GameContent } from '../../src/domain/game-content';
import { hexesInRadius } from '../../src/domain/hex';
import { buildPlanetaryAtlas, effectiveWorldRadius, hexMetersOf } from '../../src/domain/planetary-world';

const ALPHA = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8')) as GameContent;

describe('PlanetaryAtlas — Mundo em Escala Planetária da Terra (spec 048; DEC-113)', () => {
  const miniContent: GameContent = {
    ...ALPHA,
    worldRadius: 20,
    worldMacroScale: 400,
    hexMeters: 1,
    characterTemplate: { ...ALPHA.characterTemplate, spawn: { q: 0, r: 0 } },
  };
  const atlas = buildPlanetaryAtlas(miniContent);

  it('ALPHA mantém 1 m/hex e escala biomas/rios por 400× (raio efetivo 248.000 hexes = 496 km)', () => {
    expect(hexMetersOf(ALPHA)).toBe(1);
    expect(effectiveWorldRadius(ALPHA)).toBe(248_000);
  });

  it('amostra hexes determinísticos em O(1) tanto no centro quanto a milhares de hexes de distância', () => {
    const a = atlas.sampleTile({ q: 0, r: 0 }, 0);
    const b = atlas.sampleTile({ q: 0, r: 0 }, 0);
    expect(a).toEqual(b);
    expect(a).not.toBeNull();
    expect(a!.object).toBeNull(); // clareira de nascimento sempre livre

    const far = atlas.sampleTile({ q: 3500, r: -1200 }, 0);
    expect(far).not.toBeNull();
    expect(far!.terrain).toBeTruthy();

    const outside = atlas.sampleTile({ q: atlas.playableRadius + 1, r: 0 }, 0);
    expect(outside).toBeNull();
  });

  it('garante recursos básicos ao redor do spawn e caverna coerente no nível -1', () => {
    expect(atlas.sampleTile({ q: 1, r: 0 }, 0)?.object).toBe('TREE');
    expect(atlas.sampleTile({ q: 0, r: 1 }, 0)?.object).toBe('BUSH');
    expect(atlas.sampleTile({ q: -1, r: 0 }, 0)?.object).toBe('STONE');
    const cave = atlas.sampleTile({ q: 0, r: 0 }, -1);
    expect(cave).not.toBeNull();
    expect(cave!.level).toBe(-1);
    expect(cave!.terrain).toMatch(/^CAVE_/);
  });

  it('DEC-137: contar um disco dá o mesmo que amostrar hexágono a hexágono (nascimento, longe, borda do mundo e caverna)', () => {
    const R = atlas.playableRadius;
    const centers = [{ q: 0, r: 0 }, { q: 3500, r: -1200 }, { q: -2801, r: 5003 }, { q: R - 10, r: 0 }, { q: 0, r: -R }, { q: R + 500, r: 0 }];
    for (const level of [0, -1] as const) {
      for (const center of centers) {
        for (const radius of [0, 5, 50]) {
          const expected = new Map<string, number>();
          const add = (k: string) => expected.set(k, (expected.get(k) ?? 0) + 1);
          for (const coord of hexesInRadius(center, radius)) {
            const t = atlas.sampleTile(coord, level);
            if (!t) continue;
            add(`T:${t.terrain}`);
            if (t.object) add(`O:${t.object}`);
          }
          expect(atlas.countDisc(center, radius, level)).toEqual(expected);
        }
      }
    }
  });

  it('DEC-137: conta igual também sem ampliação do mundo (escala 1)', () => {
    const flat = buildPlanetaryAtlas({ ...miniContent, worldMacroScale: 1 });
    const counts = flat.countDisc({ q: 4, r: -2 }, 5, 0);
    const terrains = [...counts].filter(([k]) => k.startsWith('T:')).reduce((sum, [, n]) => sum + n, 0);
    expect(terrains).toBe(91);
    for (const coord of hexesInRadius({ q: 4, r: -2 }, 5)) expect(counts.has(`T:${flat.sampleBiome(coord.q, coord.r)}`)).toBe(true);
  });
});
