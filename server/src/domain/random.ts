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

/** Semente de 32 bits a partir de um texto (FNV-1a): a mesma criação (id do job) sorteia sempre igual (spec 005 FR-004). */
export function seedFrom(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

