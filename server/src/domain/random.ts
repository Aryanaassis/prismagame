/**
 * Aleatoriedade injetável: regras de jogo nunca chamam Math.random diretamente.
 * Ref: .mom/constraints/rules.json ("Aleatoriedade de regra de jogo deve ser injetavel").
 */

export interface Rng {
  /** Número em [0, 1). */
  next(): number;
}

/** Mulberry32: gerador determinístico de 32 bits, suficiente para regras de jogo e testes. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Sequência fixa em ciclo — para testes que precisam de sorteios exatos. */
export function fixedRng(values: readonly number[]): Rng {
  if (values.length === 0 || values.some((v) => v < 0 || v >= 1)) {
    throw new RangeError('fixedRng exige ao menos um valor, todos em [0, 1)');
  }
  let index = 0;
  return {
    next() {
      const value = values[index % values.length] as number;
      index++;
      return value;
    },
  };
}
