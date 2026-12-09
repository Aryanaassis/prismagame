import { SELECTION_RING } from '../theme';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { BIOMES, biomeStyle, contrastRatio, DARK_INK, inkFor, LIGHT_INK } from '../biomes';

const ROOT = join(__dirname, '..', '..', '..', '..');
const content = JSON.parse(readFileSync(join(ROOT, 'server', 'content', 'alpha.json'), 'utf8')) as { biomes: { id: string; name: string }[] };
/** Cores do contorno de seleção do HexMap (escuro sob claro). */
// Anel de seleção do tema (DEC-52): camada escura do fundo sob camada âmbar.
const RING = [SELECTION_RING.dark, SELECTION_RING.light];

describe('biomas no cliente (spec 002 FR-011/FR-012)', () => {
  it('espelham ids e nomes do conteúdo do servidor', () => {
    expect(Object.fromEntries(Object.entries(BIOMES).map(([id, b]) => [id, b.name]))).toEqual(Object.fromEntries(content.biomes.map((b) => [b.id, b.name])));
  });

  it('siglas de 2 letras e cores, todas únicas', () => {
    const styles = Object.values(BIOMES);
    expect(styles.every((b) => /^[A-Z][a-z]$/.test(b.abbr))).toBe(true);
    expect(new Set(styles.map((b) => b.abbr)).size).toBe(styles.length);
    expect(new Set(styles.map((b) => b.fill.toLowerCase())).size).toBe(styles.length);
  });

  it('SC-006: contraste medido para as 30 cores — seleção ≥ 3:1 (1.4.11) e sigla ≥ 4,5:1 (1.4.3)', () => {
    const report = Object.entries(BIOMES).map(([id, b]) => ({
      id,
      ring: Math.max(...RING.map((c) => contrastRatio(b.fill, c))),
      abbr: contrastRatio(b.fill, inkFor(b.fill)),
    }));
    // relatório no próprio teste: o pior caso de cada critério
    const worst = (k: 'ring' | 'abbr') => report.reduce((a, b) => (b[k] < a[k] ? b : a));
    expect({ ring: worst('ring').ring >= 3, abbr: worst('abbr').abbr >= 4.5 }).toEqual({ ring: true, abbr: true });
  });

  it('arte placeholder: só os 7 biomas com imagem, e os arquivos existem em public/', () => {
    const withArt = Object.entries(BIOMES).filter(([, b]) => b.image);
    expect(withArt.map(([id]) => id).sort()).toEqual(['DESERT', 'FOREST', 'HILLS', 'JUNGLE', 'MOUNTAIN', 'PLAINS', 'WATER']);
    for (const [, b] of withArt) expect(existsSync(join(ROOT, 'public', b.image!))).toBe(true);
  });

  it('terreno desconhecido ainda é legível; contraste segue a fórmula WCAG', () => {
    expect(biomeStyle('LAVA_LAKE')).toEqual({ name: 'LAVA_LAKE', fill: '#555555', abbr: 'LA' });
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(inkFor('#ffffff')).toBe(DARK_INK);
    expect(inkFor('#000000')).toBe(LIGHT_INK);
  });
});
