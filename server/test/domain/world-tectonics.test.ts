import { readFileSync } from 'fs';
import { join } from 'path';
import { seededRng } from '../../src/domain/random';
import { DEFAULT_CLIMATE, hexGrid, wrapCenters } from '../../src/domain/world-climate';
import { generateFields, type WorldGenParams } from '../../src/domain/world-gen';
import { DEFAULT_TECTONICS, type TectonicParams, plateCentroids, plateVelocities, seedPlates, simulateTectonics, supercontinent, tectonicSampler } from '../../src/domain/world-tectonics';

/** Uma simulação pequena (raio 32, metade da referência): rápida, com as mesmas regras. */
const SMALL: TectonicParams = { ...DEFAULT_TECTONICS, simRadius: 32, plates: 8, epochs: 40, phases: 2 };

describe('placas tectônicas e deriva continental (spec 025)', () => {
  it('FR-001: a grade da simulação é um toro: todo hex tem 6 vizinhos, e a vizinhança é recíproca', () => {
    for (const radius of [1, 2, 5, 20]) {
      const g = hexGrid(radius, true);
      for (let i = 0; i < g.coords.length; i++) {
        for (let d = 0; d < 6; d++) {
          const j = g.adjacent[i * 6 + d] as number;
          expect(j).toBeGreaterThanOrEqual(0);
          expect(g.adjacent[j * 6 + ((d + 3) % 6)]).toBe(i);
        }
      }
    }
    expect(wrapCenters(3)).toHaveLength(6);
    // sem o toro, a borda continua sem vizinho
    expect(hexGrid(2).adjacent).toContain(-1);
  });

  it('FR-002: as placas cobrem a grade e cada uma é uma peça contínua', () => {
    const g = hexGrid(24, true);
    const plate = seedPlates(g, 9, seededRng(5), 77);
    expect(plate.every((p) => p >= 0 && p < 9)).toBe(true);
    for (let p = 0; p < 9; p++) {
      const cells = [...plate.keys()].filter((i) => plate[i] === p);
      expect(cells.length).toBeGreaterThan(0);
      const seen = new Set([cells[0]!]);
      const stack = [cells[0]!];
      while (stack.length) {
        const i = stack.pop()!;
        for (let d = 0; d < 6; d++) {
          const j = g.adjacent[i * 6 + d] as number;
          if (j >= 0 && plate[j] === p && !seen.has(j)) {
            seen.add(j);
            stack.push(j);
          }
        }
      }
      expect(seen.size).toBe(cells.length);
    }
  });

  it('FR-003: o supercontinente ocupa a fração pedida da área', () => {
    const g = hexGrid(24, true);
    const thickness = supercontinent(g, 0.4, 3);
    const share = thickness.filter((t) => t >= 0.5).length / thickness.length;
    expect(share).toBeGreaterThan(0.38);
    expect(share).toBeLessThan(0.42);
  });

  it('FR-004: as velocidades das placas somam zero (o mundo não anda inteiro para um lado)', () => {
    const g = hexGrid(24, true);
    const plate = seedPlates(g, 6, seededRng(1), 2);
    const v = plateVelocities(plateCentroids(g, plate, 6), seededRng(9), SMALL);
    expect(Math.abs(v.reduce((s, a) => s + a.x, 0))).toBeLessThan(1e-9);
    expect(Math.abs(v.reduce((s, a) => s + a.y, 0))).toBeLessThan(1e-9);
    expect(v.every((a) => Math.hypot(a.x, a.y) > 0)).toBe(true);
  });

  it('FR-005: a deriva é determinística, move a crosta, não a perde na borda e ergue cordilheiras no continente', () => {
    const a = simulateTectonics(11, SMALL);
    const b = simulateTectonics(11, SMALL);
    expect(a.thickness).toEqual(b.thickness);
    expect(a.orogeny).toEqual(b.orogeny);
    const moved = a.thickness.filter((t, i) => (t >= 0.5) !== ((a.initialThickness[i] as number) >= 0.5)).length;
    expect(moved / a.thickness.length).toBeGreaterThan(0.05);
    // no toro a crosta continental não escapa: as colisões a encolhem (a crosta engrossa em vez de se espalhar), mas
    // sem borda boa parte continua (com borda, sumia quase toda em deriva longa)
    const land = (t: Float32Array) => t.filter((x) => x >= 0.5).length;
    expect(land(a.thickness) / land(a.initialThickness)).toBeGreaterThan(0.45);
    expect(a.plate.every((p) => p >= 0)).toBe(true);
    let peak = 0;
    let peakAt = 0;
    a.orogeny.forEach((o, i) => {
      if (o > peak) [peak, peakAt] = [o, i];
    });
    expect(peak).toBeGreaterThan(0);
    expect(a.thickness[peakAt]).toBeGreaterThanOrEqual(0.5);
  });

  it('FR-006: parâmetros inválidos são recusados', () => {
    expect(() => simulateTectonics(1, { ...SMALL, maxSpeed: 0 })).toThrow(RangeError);
    expect(() => simulateTectonics(1, { ...SMALL, plates: 1 })).toThrow(RangeError);
  });

  it('FR-007: o amostrador devolve altura e montanha finitas em todo o plano', () => {
    const map = simulateTectonics(4, SMALL);
    const sample = tectonicSampler(map, 8, 0.5);
    for (const [x, y] of [[0, 0], [30, -10], [-500, 400], [1e4, 1e4]] as const) {
      const s = sample(x, y);
      expect(Number.isFinite(s.height)).toBe(true);
      expect(Number.isFinite(s.mountains)).toBe(true);
    }
  });
});

/** O mundo da Alfa em escala menor (raio 120), como na spec 024. */
const content = JSON.parse(readFileSync(join(__dirname, '../../content/alpha.json'), 'utf8'));
const RADIUS = 120;
function scaled(seed: number): WorldGenParams {
  const k = content.worldRadius / RADIUS;
  const w = content.world;
  const C = DEFAULT_CLIMATE;
  return {
    ...w,
    seed,
    radius: RADIUS,
    elevation: { ...w.elevation, frequency: w.elevation.frequency * k },
    moistureFrequency: w.moistureFrequency * k,
    temperatureFrequency: w.temperatureFrequency * k,
    weirdnessFrequency: w.weirdnessFrequency * k,
    riverFrequency: w.riverFrequency * k,
    climate: { ...C, rainBase: C.rainBase * k, orographic: C.orographic / k, ranges: { ...C.ranges, frequency: C.ranges.frequency * k }, meander: { ...C.meander, frequency: C.meander.frequency * k } },
  };
}

const SEEDS = [1338, 7, 42, 2026, 99, 12345];
const worlds = SEEDS.map((seed) => generateFields(scaled(seed)));

describe('o mundo depois da deriva (spec 025)', () => {
  it('SC-001: em ao menos 5 de 6 sementes há 2+ continentes separados (cada um com 4%+ da terra)', () => {
    const counts = worlds.map((f) => {
      const comp = new Int32Array(f.isLand.length).fill(-1);
      const sizes: number[] = [];
      for (let i = 0; i < comp.length; i++) {
        if (!f.isLand[i] || comp[i]! >= 0) continue;
        let n = 0;
        const stack = [i];
        comp[i] = sizes.length;
        while (stack.length) {
          const x = stack.pop()!;
          n++;
          for (let d = 0; d < 6; d++) {
            const y = f.grid.adjacent[x * 6 + d] as number;
            if (y >= 0 && f.isLand[y] && comp[y]! < 0) {
              comp[y] = sizes.length;
              stack.push(y);
            }
          }
        }
        sizes.push(n);
      }
      const land = sizes.reduce((s, v) => s + v, 0);
      return sizes.filter((s) => s >= 0.04 * land).length;
    });
    expect(counts.filter((c) => c >= 2).length).toBeGreaterThanOrEqual(5);
  });

  it('SC-002: nenhum rio corre mais de 14 hexes na mesma direção', () => {
    for (const f of worlds) {
      const dirOf = (i: number, j: number) => {
        for (let d = 0; d < 6; d++) if (f.grid.adjacent[i * 6 + d] === j) return d;
        return -1;
      };
      const isRiver = (i: number) => f.isLand[i] === 1 && (f.fields.river[i] as number) < 0.035;
      let longest = 0;
      for (let i = 0; i < f.isLand.length; i++) {
        if (!isRiver(i)) continue;
        let run = 0;
        let last = -2;
        for (let j = i, n = f.drain.downstream[j] as number; n >= 0 && run < 100; j = n, n = f.drain.downstream[j] as number) {
          const d = dirOf(j, n);
          run = d === last ? run + 1 : 1;
          last = d;
          if (isRiver(j)) longest = Math.max(longest, run);
          if (!isRiver(n)) break;
        }
      }
      expect(longest).toBeLessThanOrEqual(14);
    }
  });

  it('SC-003: os biomas estranhos seguem as bacias: a estranheza é constante dentro de cada sub-bacia', () => {
    const f = worlds[0]!;
    // hex de terra cujo vizinho de jusante também é terra: na maioria dos casos o valor é o mesmo (mesma âncora)
    let same = 0;
    let total = 0;
    for (let i = 0; i < f.isLand.length; i++) {
      const d = f.drain.downstream[i] as number;
      if (!f.isLand[i] || d < 0 || !f.isLand[d]) continue;
      total++;
      if (f.fields.weirdness[i] === f.fields.weirdness[d]) same++;
    }
    expect(same / total).toBeGreaterThan(0.6);
  });

  it('SC-004: a neve segue o relevo: as geleiras ficam no alto e no frio', () => {
    const f = worlds[0]!;
    const sea = content.world.seaLevel as number;
    const cold = [...f.fields.temperature.keys()].filter((i) => f.isLand[i] && (f.fields.temperature[i] as number) <= 0.05);
    const meanElev = (xs: number[]) => xs.reduce((s, i) => s + (f.fields.elevation[i] as number), 0) / xs.length;
    const land = [...f.isLand.keys()].filter((i) => f.isLand[i]);
    expect(meanElev(cold)).toBeGreaterThan(meanElev(land) + 0.05);
    expect(meanElev(cold)).toBeGreaterThan(sea);
  });
});
