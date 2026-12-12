import { readFileSync } from 'fs';
import { join } from 'path';
import type { GameContent } from '../../src/domain/game-content';
import { buildPlanetaryAtlas, effectiveWorldRadius, hexMetersOf } from '../../src/domain/planetary-world';

const ALPHA = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8')) as GameContent;

describe('PlanetaryAtlas — Mundo em Escala Planetária da Terra (spec 048; DEC-113)', () => {
  const miniContent: GameContent = {
    ...ALPHA,
    worldRadius: 20,
    worldMacroScale: 400,
    hexMeters: 50,
    characterTemplate: { ...ALPHA.characterTemplate, spawn: { q: 0, r: 0 } },
  };
  const atlas = buildPlanetaryAtlas(miniContent);

  it('ALPHA configura escala planetária de 50 m/hex e raio efetivo de 248.000 hexes (~24.800 km)', () => {
    expect(hexMetersOf(ALPHA)).toBe(50);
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
});
