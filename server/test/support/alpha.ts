import { readFileSync } from 'fs';
import { join } from 'path';
import type { GameContent } from '../../src/domain/game-content';
import { DEFAULT_CLIMATE } from '../../src/domain/world-climate';

/** Conteúdo da Alfa como está no disco: mundo de 1 × 1 km (raio 620, spec 008). */
export const ALPHA: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));

/**
 * A Alfa num raio menor, com as frequências do relevo e do clima multiplicadas na mesma proporção: o mesmo
 * mapa amostrado com hexágonos maiores; o nascimento vai para o mesmo lugar do mapa. Gerar o raio 620 leva ~15 s; os testes usam esta miniatura.
 */
export function alphaAt(radius: number, base: GameContent = ALPHA): GameContent {
  const k = base.worldRadius / radius;
  const w = base.world;
  const climate = w.climate ?? DEFAULT_CLIMATE;
  const { q, r } = base.characterTemplate.spawn;
  return {
    ...base,
    characterTemplate: { ...base.characterTemplate, spawn: { q: Math.round(q / k), r: Math.round(r / k) } },
    worldRadius: radius,
    world: {
      ...w,
      elevation: { ...w.elevation, frequency: w.elevation.frequency * k },
      moistureFrequency: w.moistureFrequency * k,
      temperatureFrequency: w.temperatureFrequency * k,
      weirdnessFrequency: w.weirdnessFrequency * k,
      riverFrequency: w.riverFrequency * k,
      // spec 024: a chuva por hex, a chuva da subida (o hex maior sobe k vezes mais), as cordilheiras e os meandros mudam de escala
      climate: { ...climate, rainBase: climate.rainBase * k, orographic: climate.orographic / k, ranges: { ...climate.ranges, frequency: climate.ranges.frequency * k }, meander: { ...climate.meander, frequency: climate.meander.frequency * k } },
    },
  };
}

/** A miniatura padrão dos testes: o raio do mundo antes da spec 008 (5.419 hexágonos). */
export const MINI_ALPHA = alphaAt(42);

/**
 * A miniatura no modo clássico (pré-alocado, sem atlas planetário): a spec 048 pôs `worldMacroScale` no `alpha.json`,
 * e estes testes exercitam o gerador nível a nível, não o delta esparso.
 */
export const CLASSIC_ALPHA: GameContent = { ...MINI_ALPHA, worldMacroScale: 1 };
