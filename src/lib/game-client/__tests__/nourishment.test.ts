import { commodityDots, COMMODITY_ART } from '../commodity-art';
import { tilesSignature } from '../canvas-draw';
import { craftDuration } from '../craft-view';
import { fedText, foodOf, foodText, laborMs, setFedUntil, setNourishment } from '../nourishment';
import type { Tile } from '../protocol';
import { regrowText } from '../view-model';

const HOUR = 3_600_000;
const CATALOG = { nourishment: { speed: 1.1, foods: { bread: { heals: 12, fedMs: 4 * HOUR } } } };

describe('alimentação no cliente (spec 069)', () => {
  afterEach(() => { setNourishment(null); setFedUntil(0); });

  it('textos da comida e do efeito', () => {
    setNourishment(CATALOG);
    expect(foodText(foodOf('bread')!)).toBe('+12 de vida · bem alimentado por 4 h');
    expect(foodText({ heals: 0, fedMs: 600_000 })).toBe('bem alimentado por 10 min');
    expect(foodOf('wood')).toBeNull();
    expect(fedText(2 * HOUR, HOUR)).toBe('Bem alimentado por mais ~1 h: o trabalho sai 10% mais rápido');
    expect([fedText(undefined, 0), fedText(5, 5)]).toEqual([null, null]);
  });

  it('o tempo mostrado é o que o servidor cobra', () => {
    expect(craftDuration(11_000, 0)).toBe(11_000);
    setNourishment(CATALOG);
    setFedUntil(Date.now() + HOUR);
    expect(craftDuration(11_000, 0)).toBe(10_000);
    expect(laborMs(1100, Date.now() + 2 * HOUR)).toBe(1100);
  });
});

describe('lavoura no cliente (spec 068)', () => {
  const tile = (object: string, over: Partial<Tile> = {}): Tile => ({ coord: { q: 0, r: 0 }, terrain: 'PLAINS', object, resources: {}, ...over });

  it('o prazo diz o que vai acontecer', () => {
    expect(regrowText(tile('WHEAT_SPROUT', { regrowsAt: 12 * HOUR }), 0)).toBe('Pronto para colher em ~12 h');
    expect(regrowText(tile('WHEAT_RIPE', { regrowsAt: 168 * HOUR, resources: { wheat: 5 } }), 0)).toBe('Passa do ponto em ~7 dias');
    expect(regrowText(tile('STUMP', { regrowsAt: 24 * HOUR }), 0)).toBe('Rebrota em ~24 h');
  });

  it('o mapa redesenha quando o objeto muda, mesmo com a mesma inicial', () => {
    const sign = (object: string) => tilesSignature([tile(object)]);
    expect(sign('WHEAT_SPROUT')).not.toBe(sign('WHEAT_RIPE'));
    expect(sign('STONE')).not.toBe(sign('STONE_SPENT'));
  });

  it('broto e planta madura têm desenhos diferentes', () => {
    expect(commodityDots(COMMODITY_ART.WHEAT_SPROUT!)).not.toEqual(commodityDots(COMMODITY_ART.WHEAT_RIPE!));
  });
});
