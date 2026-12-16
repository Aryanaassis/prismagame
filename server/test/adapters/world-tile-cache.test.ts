import { readFileSync } from 'fs';
import { join } from 'path';
import { createWorldTileCache } from '../../src/adapters/tiles/world-tile-cache';
import type { GameContent } from '../../src/domain/game-content';
import * as planetary from '../../src/domain/planetary-world';

const ALPHA = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8')) as GameContent;
const MINI: GameContent = { ...ALPHA, worldRadius: 20, worldMacroScale: 400, hexMeters: 1, characterTemplate: { ...ALPHA.characterTemplate, spawn: { q: 0, r: 0 } } };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe('pirâmide do mapa (spec 044/048; DEC-133)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('com o atlas do servidor, não constrói outro (24 s no mundo real), e o aquecimento tira a espera do jogo', () => {
    const atlas = planetary.buildPlanetaryAtlas(MINI);
    const build = jest.spyOn(planetary, 'buildPlanetaryAtlas');
    const cache = createWorldTileCache(MINI, atlas);
    cache.warm();
    expect(build).not.toHaveBeenCalled();
    const tile = cache.getTile(0, 0, 0);
    expect(tile?.subarray(0, 4)).toEqual(PNG);
    // fora da pirâmide, ou coordenada inválida: nada
    expect(cache.getTile(0, 1, 0)).toBeNull();
    expect(cache.getTile(99, 0, 0)).toBeNull();
    expect(cache.getTile(0.5, 0, 0)).toBeNull();
    expect(cache.meta()).toMatchObject({ tileSize: 256, minZoom: 0, macroScale: 400 });
  }, 60_000);
});
