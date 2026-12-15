import { tilesSignature, wallPalette } from '../canvas-draw';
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
