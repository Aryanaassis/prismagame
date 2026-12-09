import { BIOMES, contrastRatio } from '../biomes';
import { BASE_MUTE, MOTIF_OF, TEXTURE_TILE, shade, terrainTexture, textureId } from '../terrain-textures';

const BLACK = '#000000';
const lightness = (hex: string) => contrastRatio(hex, BLACK);

describe('texturas de terreno (spec 007 FR-001)', () => {
  it('todo bioma do catálogo tem motivo, e nenhum motivo sobra', () => {
    expect(Object.keys(MOTIF_OF).sort()).toEqual(Object.keys(BIOMES).sort());
  });

  it('o terreno não depende só da cor: pelo menos 10 motivos diferentes', () => {
    expect(new Set(Object.values(MOTIF_OF)).size).toBeGreaterThanOrEqual(10);
  });

  it('cada textura tem id único e duas tintas derivadas da cor do bioma (uma mais escura, outra mais clara)', () => {
    const all = Object.keys(BIOMES).map(terrainTexture);
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
    for (const t of all) {
      expect(t.id).toMatch(/^tex-[A-Z_]+$/);
      expect(lightness(t.dark)).toBeLessThan(lightness(t.base));
      expect(lightness(t.light)).toBeGreaterThan(lightness(t.base));
    }
    expect(terrainTexture('FOREST')).toMatchObject({ id: 'tex-FOREST', base: shade(BIOMES.FOREST?.fill ?? '', BASE_MUTE), motif: 'trees' });
    // sóbrio: a base escurece a cor do bioma, nunca clareia
    expect(BASE_MUTE).toBeLessThan(0);
  });

  it('terreno desconhecido (conteúdo mais novo que o cliente) usa a textura neutra', () => {
    expect(terrainTexture('LAVA_LAKE')).toMatchObject({ id: 'tex-UNKNOWN', base: shade('#555555', BASE_MUTE), motif: 'speckle' });
    expect(textureId('LAVA_LAKE')).toBe('tex-UNKNOWN');
    expect(textureId('PLAINS')).toBe('tex-PLAINS');
  });

  it('shade mistura com preto ou branco; o ladrilho tem tamanho fixo', () => {
    expect(shade('#808080', -0.5)).toBe('#404040');
    expect(shade('#808080', 0.5)).toBe('#c0c0c0');
    expect(shade('#808080', 0)).toBe('#808080');
    expect(TEXTURE_TILE).toBeGreaterThan(0);
  });
});
