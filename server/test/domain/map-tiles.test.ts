/** Testes da pirâmide rasterizada de tiles do mundo (spec 044 SC-001). */
import {
  axialToRasterPixel,
  downsample2x,
  encodePngRegion,
  RASTER_BASE_SIZE,
  RASTER_TILE_SIZE,
  rasterizeWorld,
} from '../../src/domain/map-tiles';
import { generateFields } from '../../src/domain/world-gen';
import { ALPHA } from '../support/alpha';

describe('map-tiles (spec 044)', () => {
  it('projeta (0, 0) exatamente no centro do raster', () => {
    const center = axialToRasterPixel(0, 0, RASTER_BASE_SIZE);
    expect(center.px).toBeCloseTo(RASTER_BASE_SIZE / 2, 5);
    expect(center.py).toBeCloseTo(RASTER_BASE_SIZE / 2, 5);
  });

  it('rasteriza um mundo pequeno, faz downsample 2×2 e codifica PNG 256×256 válido', () => {
    const fields = generateFields({ ...ALPHA.world, radius: 15 });
    const full = rasterizeWorld(fields, ALPHA.world.rules, 512);
    expect(full.length).toBe(512 * 512 * 3);

    const half = downsample2x(full, 512);
    expect(half.length).toBe(RASTER_TILE_SIZE * RASTER_TILE_SIZE * 3);

    const png = encodePngRegion(half, RASTER_TILE_SIZE, 0, 0, RASTER_TILE_SIZE, RASTER_TILE_SIZE);
    // Assinatura PNG + IHDR com largura e altura 256
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(png.readUInt32BE(16)).toBe(RASTER_TILE_SIZE);
    expect(png.readUInt32BE(20)).toBe(RASTER_TILE_SIZE);
  });
});
