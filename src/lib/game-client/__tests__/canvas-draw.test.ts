import { biomeStyle } from '../biomes';
import { setBuildPreview, subscribeBuildPreview } from '../build-preview';
import { damageShare, objectUnderPlayer, previewBits, tilesSignature, wallPalette } from '../canvas-draw';
import { axialToPixel } from '../hex-layout';
import { MOTIF_OF } from '../terrain-textures';
import type { Tile } from '../protocol';

const tile = (over: Partial<Tile> = {}): Tile => ({ coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {}, ...over });

describe('camada assada e paredes no Canvas (spec 050 FR-005)', () => {
  it('trocar o material do piso ou da parede com a mesma máscara refaz a camada', () => {
    const wood = tilesSignature([tile({ floorType: 'FLOOR_WOOD', floorMask: 7, wallType: 'WALL_WOOD', wallMask: 9 })]);
    expect(tilesSignature([tile({ floorType: 'FLOOR_STONE', floorMask: 7, wallType: 'WALL_WOOD', wallMask: 9 })])).not.toBe(wood);
    expect(tilesSignature([tile({ floorType: 'FLOOR_WOOD', floorMask: 7, wallType: 'WALL_STONE', wallMask: 9 })])).not.toBe(wood);
    expect(tilesSignature([tile({ floorType: 'FLOOR_WOOD', floorMask: 7, wallType: 'WALL_WOOD', wallMask: 9 })])).toBe(wood);
  });

  it('cada material de parede tem a sua paleta; o desconhecido cai num cinza neutro', () => {
    const wood = wallPalette('WALL_WOOD');
    const stone = wallPalette('WALL_STONE');
    expect(stone).not.toEqual(wood);
    expect(wallPalette('WALL_MITHRIL')).not.toEqual(wood);
    expect(wallPalette(null)).toEqual(wallPalette('WALL_MITHRIL'));
  });
});

describe('piso de pedra e prévia da obra (spec 051)', () => {
  it('o piso de pedra tem nome, cor própria e textura no mapa (FR-002)', () => {
    expect(biomeStyle('FLOOR_STONE')).toMatchObject({ name: 'Piso de pedra' });
    expect(biomeStyle('FLOOR_STONE').fill).not.toBe(biomeStyle('FLOOR_WOOD').fill);
    expect(MOTIF_OF.FLOOR_STONE).toBeDefined();
  });

  it('a prévia desenha só o que é novo (FR-003)', () => {
    expect(previewBits({ coord: { q: 1, r: 0 }, kind: 'wall', mask: 63, currentMask: 0b000111, material: 'WALL_WOOD' })).toBe(0b111000);
  });

  it('a prévia avisa quem desenha o mapa e não repete o aviso para a mesma escolha', () => {
    const seen = jest.fn();
    const off = subscribeBuildPreview(seen);
    const p = { coord: { q: 1, r: 0 }, kind: 'floor' as const, mask: 7, currentMask: 0, material: 'FLOOR_WOOD' };
    setBuildPreview(p);
    setBuildPreview({ ...p });
    setBuildPreview(null);
    off();
    setBuildPreview(p);
    expect(seen).toHaveBeenCalledTimes(2);
    setBuildPreview(null);
  });
});

describe('portão no Canvas (spec 052 FR-005)', () => {
  it('o portão entra na assinatura da camada assada', () => {
    expect(tilesSignature([tile({ gateType: 'GATE_WOOD', gateMask: 1 })])).not.toBe(tilesSignature([tile()]));
    expect(tilesSignature([tile({ gateType: 'GATE_WOOD', gateMask: 1 })])).not.toBe(tilesSignature([tile({ gateType: 'GATE_WOOD', gateMask: 2 })]));
  });

  it('a prévia do portão mostra só as faces novas', () => {
    expect(previewBits({ coord: { q: 1, r: 0 }, kind: 'gate', mask: 0b000011, currentMask: 0b000001, material: 'GATE_WOOD' })).toBe(0b000010);
  });
});


describe('objeto sob o personagem (achado da spec 053)', () => {
  const size = 30;
  const at = (q: number, r: number) => axialToPixel({ q, r }, size);

  it('o personagem parado sobre o baú não o esconde: o objeto vira um selo no canto do hexágono', () => {
    const tiles = [tile({ coord: { q: 2, r: 1 }, object: 'CHEST_WOOD' }), tile({ coord: { q: 3, r: 1 } })];
    const badge = objectUnderPlayer(tiles, at(2, 1), size);
    expect(badge).toMatchObject({ object: 'CHEST_WOOD' });
    // fora do disco do personagem (raio size/3), dentro do hexágono
    const d = Math.hypot(badge!.at.x - at(2, 1).x, badge!.at.y - at(2, 1).y);
    expect(d).toBeGreaterThan(size / 3);
    expect(d).toBeLessThan(size);
  });

  it('hexágono sem objeto, ou personagem fora dos hexágonos conhecidos: nada a desenhar', () => {
    const tiles = [tile({ coord: { q: 2, r: 1 }, object: 'CHEST_WOOD' }), tile({ coord: { q: 3, r: 1 } })];
    expect(objectUnderPlayer(tiles, at(3, 1), size)).toBeNull();
    expect(objectUnderPlayer(tiles, at(9, 9), size)).toBeNull();
  });

  it('no meio do passo vale o hexágono mais próximo', () => {
    const tiles = [tile({ coord: { q: 2, r: 1 }, object: 'FORGE' }), tile({ coord: { q: 3, r: 1 } })];
    const a = at(2, 1);
    const b = at(3, 1);
    expect(objectUnderPlayer(tiles, { x: a.x + (b.x - a.x) * 0.3, y: a.y + (b.y - a.y) * 0.3 }, size)?.object).toBe('FORGE');
    expect(objectUnderPlayer(tiles, { x: a.x + (b.x - a.x) * 0.7, y: a.y + (b.y - a.y) * 0.7 }, size)).toBeNull();
  });
});

describe('dano de cerco no Canvas (spec 057 FR-005)', () => {
  it('o dano da parede ou do portão refaz a camada assada', () => {
    const base = tile({ wallType: 'WALL_WOOD', wallMask: 9, gateType: 'GATE_WOOD', gateMask: 2 });
    expect(tilesSignature([{ ...base, wallDamage: 40 }])).not.toBe(tilesSignature([base]));
    expect(tilesSignature([{ ...base, gateDamage: 40 }])).not.toBe(tilesSignature([base]));
    expect(tilesSignature([{ ...base, wallDamage: 40 }])).not.toBe(tilesSignature([{ ...base, wallDamage: 60 }]));
  });

  it('a parte danificada vai de 0 a 1 pela vida da face', () => {
    expect(damageShare('WALL_WOOD', 40)).toBeCloseTo(0.4);
    expect(damageShare('WALL_STONE', 150)).toBeCloseTo(0.5);
    expect(damageShare('GATE_WOOD', undefined)).toBe(0);
  });
});

describe('terra com dono no Canvas (spec 030 FR-005; DEC-129)', () => {
  it('a posse entra na assinatura da camada assada (reivindicar redesenha o mapa)', () => {
    const owned = tile({ owner: { characterId: 'c1', clanId: null, name: 'Eu' } });
    expect(tilesSignature([owned])).not.toBe(tilesSignature([tile()]));
    expect(tilesSignature([owned])).not.toBe(tilesSignature([tile({ owner: { characterId: null, clanId: 'k9', name: '[X]' } })]));
  });
});

describe('Torre de Controle no Canvas (spec 031; DEC-130)', () => {
  it('a torre e a vida dela entram na assinatura da camada assada', () => {
    const t = tile({ tower: { clanId: 'k1', health: 500, maxHealth: 500 } });
    expect(tilesSignature([t])).not.toBe(tilesSignature([tile()]));
    expect(tilesSignature([t])).not.toBe(tilesSignature([tile({ tower: { clanId: 'k1', health: 480, maxHealth: 500 } })]));
  });
});
