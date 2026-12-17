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

describe('ladrilhos de detalhe (zoom 4 em diante; spec 044 FR-002)', () => {
  const atlas = planetary.buildPlanetaryAtlas(MINI);

  it('o centro do mundo tem cor de bioma; fora do mundo, o fundo; o mesmo pedido dá a mesma imagem', () => {
    const cache = createWorldTileCache(MINI, atlas);
    const z = cache.meta().maxZoom;
    const mid = (1 << z) / 2;
    const centre = cache.getTile(z, mid, mid);
    expect(centre?.subarray(0, 4)).toEqual(PNG);
    expect(cache.getTile(z, mid, mid)).toBe(centre); // do cache
    const corner = cache.getTile(z, 0, 0);
    expect(corner?.subarray(0, 4)).toEqual(PNG);
    expect(corner!.equals(centre!)).toBe(false); // bioma no centro, fundo no canto
    for (const zz of [z - 1, z - 2, z - 3]) expect(cache.getTile(zz, (1 << zz) / 2, (1 << zz) / 2)?.subarray(0, 4)).toEqual(PNG);
  }, 60_000);
});
