import { readFileSync } from 'fs';
import { join } from 'path';
import { DEFAULT_CLIMATE, type HexGrid, accumulate, detectLakes, drainage, hexGrid, neighbors, windDirection, westerlyWeight } from '../../src/domain/world-climate';
import { generateFields, type WorldGenParams } from '../../src/domain/world-gen';

/** O mundo da Alfa em escala menor: mesmas formas, raio 120 (as frequências crescem na mesma razão). */
const content = JSON.parse(readFileSync(join(__dirname, '../../content/alpha.json'), 'utf8'));
const RADIUS = 120;
function scaled(seed: number): WorldGenParams {
  const k = content.worldRadius / RADIUS;
  const w = content.world;
  return {
    ...w,
    seed,
    radius: RADIUS,
    elevation: { ...w.elevation, frequency: w.elevation.frequency * k },
    moistureFrequency: w.moistureFrequency * k,
    temperatureFrequency: w.temperatureFrequency * k,
    weirdnessFrequency: w.weirdnessFrequency * k,
    riverFrequency: w.riverFrequency * k,
    // a subida por hex fica k vezes maior; a chuva por hex também precisa crescer na mesma razão
    climate: { ...DEFAULT_CLIMATE, rainBase: DEFAULT_CLIMATE.rainBase * k, orographic: DEFAULT_CLIMATE.orographic / k, ranges: { ...DEFAULT_CLIMATE.ranges, frequency: DEFAULT_CLIMATE.ranges.frequency * k }, meander: { ...DEFAULT_CLIMATE.meander, frequency: DEFAULT_CLIMATE.meander.frequency * k } },
  };
}

// 6 sementes no dia a dia; WORLD_SEEDS=20 roda a prova da SC-001 (20 sementes, ~1 min)
const SEEDS = [1338, 7, 42, 2026, 99, 12345, ...Array.from({ length: Math.max(0, Number(process.env.WORLD_SEEDS ?? 6) - 6) }, (_, k) => 9001 + 97 * k)];
const worlds = SEEDS.map((seed) => ({ seed, ...generateFields(scaled(seed)) }));
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

describe('geografia com lógica (spec 024)', () => {
  it('grade: índice compacto, busca O(1) e vizinhos dentro do mundo', () => {
    const g = hexGrid(2);
    expect(g.coords).toHaveLength(19);
    expect(g.at(0, 0)).toBeGreaterThanOrEqual(0);
    expect([g.at(3, 0), g.at(2, 1), g.at(-3, 0)]).toEqual([-1, -1, -1]);
    const out = new Int32Array(6);
    expect(neighbors(g, g.at(0, 0), out)).toBe(6);
    expect(neighbors(g, g.at(2, 0), out)).toBe(3);
  });

  it('drenagem: depressão é preenchida e a água passa por cima até o mar', () => {
    // linha: mar | 0,9 | 0,5 (buraco) | 0,95 — tudo escoa para o mar
    const g: HexGrid = hexGrid(1);
    const elevation = g.coords.map((c) => (c.q === 0 && c.r === 0 ? 0.5 : c.q === 1 && c.r === 0 ? 0 : 0.9));
    const land = Uint8Array.from(elevation, (e) => (e > 0.1 ? 1 : 0));
    const drain = drainage(g, elevation, land);
    const flow = accumulate(drain, Float64Array.from(elevation, () => 1));
    const centre = g.at(0, 0);
    expect(drain.downstream[centre]).toBe(g.at(1, 0));
    expect(flow[g.at(1, 0)]).toBeGreaterThan(1);
  });

  it('vento por faixa: de leste nos polos e no meio, de oeste nas médias latitudes', () => {
    expect([windDirection(0.05), windDirection(0.25), windDirection(0.5), windDirection(0.75), windDirection(0.95)]).toEqual([-1, 1, -1, 1, -1]);
  });

  it('SC-001: todo hex de terra escoa até o mar, sem ciclo; o rio sempre desce para rio ou mar', () => {
    for (const w of worlds) {
      const position = new Int32Array(w.drain.order.length);
      w.drain.order.forEach((i, k) => (position[i] = k));
      let broken = 0;
      let riverBreaks = 0;
      for (let i = 0; i < w.isLand.length; i++) {
        if (!w.isLand[i]) continue;
        const d = w.drain.downstream[i] as number;
        const border = Math.max(...[w.grid.coords[i]!.q, w.grid.coords[i]!.r, w.grid.coords[i]!.q + w.grid.coords[i]!.r].map(Math.abs)) === RADIUS;
        if (!border && (d < 0 || (position[d] as number) >= (position[i] as number))) broken += 1;
        const isRiver = (w.fields.river[i] as number) < 0.035;
        if (isRiver && d >= 0 && w.isLand[d] && (w.fields.river[d] as number) >= 0.035) riverBreaks += 1;
      }
      expect([w.seed, broken, riverBreaks]).toEqual([w.seed, 0, 0]);
    }
  });

  it('SC-001: sombra de chuva — a baixada atrás de uma serra é mais seca que a baixada igualmente longe do mar sem serra', () => {
    // comparação pareada pela distância ao mar contra o vento: senão a "terra sem serra" mistura costa (úmida) com
    // interior (seco), e o que se mede é a continentalidade, não a sombra
    for (const w of worlds) {
      const buckets = new Map<number, { shadow: number[]; open: number[] }>();
      for (let i = 0; i < w.isLand.length; i++) {
        if (!w.isLand[i]) continue;
        const { q, r } = w.grid.coords[i]!;
        // só onde um vento domina de fato: nas faixas de transição os dois sopram e não há lado de sotavento
        const west = westerlyWeight((r + RADIUS) / (2 * RADIUS));
        if (west > 0.2 && west < 0.8) continue;
        const up = -windDirection((r + RADIUS) / (2 * RADIUS));
        // a sombra é da baixada a sotavento: quem sobe a serra seguinte recebe a chuva da subida, e isso é outra coisa
        const before = w.grid.at(q + up, r);
        if ((w.fields.elevation[i] as number) > 0.75 || (before >= 0 && (w.fields.elevation[before] as number) < (w.fields.elevation[i] as number))) continue;
        let crest = false;
        let inland = 0;
        for (let s = 1; s <= 40; s++) {
          const j = w.grid.at(q + up * s, r);
          if (j < 0 || !w.isLand[j]) break;
          inland = s;
          const e = w.fields.elevation[j] as number;
          if (s <= 25 && e > 0.88 && e > (w.fields.elevation[i] as number) + 0.15) crest = true;
        }
        const key = Math.floor(inland / 5);
        const bucket = buckets.get(key) ?? { shadow: [], open: [] };
        (crest ? bucket.shadow : bucket.open).push(w.fields.moisture[i] as number);
        buckets.set(key, bucket);
      }
      let weighted = 0;
      let count = 0;
      for (const { shadow, open } of buckets.values()) {
        if (shadow.length < 5 || open.length < 5) continue;
        weighted += shadow.length * (mean(shadow) - mean(open));
        count += shadow.length;
      }
      expect([w.seed, count > 50, weighted / Math.max(1, count) < 0]).toEqual([w.seed, true, true]);
    }
  });

  it('SC-001: a altitude esfria — na mesma faixa de latitude com planalto, o terço mais alto é mais frio que o mais baixo', () => {
    for (const w of worlds) {
      let bands = 0;
      let colder = 0;
      for (let r0 = -RADIUS; r0 < RADIUS; r0 += 20) {
        const land = w.grid.coords.map((_, i) => i).filter((i) => w.isLand[i] && w.grid.coords[i]!.r >= r0 && w.grid.coords[i]!.r < r0 + 20);
        if (land.length < 60) continue;
        land.sort((a, b) => (w.fields.elevation[a] as number) - (w.fields.elevation[b] as number));
        const third = Math.floor(land.length / 3);
        // só conta a faixa que tem planalto de verdade: na ponta da ilha o "terço mais alto" fica rente ao mar, e lá o
        // ruído decide (medido: elevação média 0,43–0,55 com o mar em 0,38)
        if (mean(land.slice(-third).map((i) => w.fields.elevation[i] as number)) < 0.64) continue;
        bands += 1;
        if (mean(land.slice(-third).map((i) => w.fields.temperature[i] as number)) < mean(land.slice(0, third).map((i) => w.fields.temperature[i] as number))) colder += 1;
      }
      expect([w.seed, colder]).toEqual([w.seed, bands]);
    }
  });

  it('o rio molha as margens: a beira do rio é mais úmida que a terra em volta (a 3 hexes)', () => {
    // comparação local: o rio nasce na serra úmida e cruza a planície seca a sotavento (como um rio no deserto); contra
    // a média do mundo todo, isso não diz nada sobre a margem
    const RING = [[3, 0], [0, 3], [-3, 3], [-3, 0], [0, -3], [3, -3]] as const;
    for (const w of worlds) {
      const isRiver = (i: number) => (w.fields.river[i] as number) < 0.035;
      const banks: number[] = [];
      const around: number[] = [];
      w.grid.coords.forEach(({ q, r }, i) => {
        if (!w.isLand[i] || !isRiver(i)) return;
        for (const [dq, dr] of RING) {
          const j = w.grid.at(q + dq, r + dr);
          if (j < 0 || !w.isLand[j] || isRiver(j)) continue;
          banks.push(w.fields.moisture[i] as number);
          around.push(w.fields.moisture[j] as number);
        }
      });
      expect([w.seed, mean(banks) > mean(around)]).toEqual([w.seed, true]);
    }
  });

  it('spec 026: depressão interior tem lakeDepth > 0 e detectLakes a marca como lago', () => {
    const g: HexGrid = hexGrid(2);
    const elevation = g.coords.map((c) => {
      if (c.q === 0 && c.r === 0) return 0.3;
      const dist = Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r));
      return dist === 2 ? 0.0 : 0.8;
    });
    const land = Uint8Array.from(elevation, (e) => (e > 0.1 ? 1 : 0));
    const drain = drainage(g, elevation, land);
    const lakes = detectLakes(drain, land, 0.01);
    const centre = g.at(0, 0);
    expect(drain.lakeDepth[centre]).toBeCloseTo(0.5, 5);
    expect(lakes[centre]).toBe(1);
  });

  it('spec 026 SC-001: todas as sementes geram lagos interiores (LAKE) fora da borda oceânica', () => {
    for (const w of worlds) {
      let lakeCount = 0;
      let lakeOnBorder = 0;
      for (let i = 0; i < w.isLand.length; i++) {
        if (!w.isLand[i]) continue;
        const elev = w.fields.elevation[i] as number;
        const lake = w.fields.lake[i] as number;
        if (elev >= 0.46 && elev < 0.88 && lake >= 0.12) {
          lakeCount += 1;
          const c = w.grid.coords[i]!;
          if (Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)) === RADIUS) lakeOnBorder += 1;
        }
      }
      expect([w.seed, lakeCount > 0, lakeOnBorder]).toEqual([w.seed, true, 0]);
    }
  });
});
