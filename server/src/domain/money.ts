/**
 * Arredondamento de moeda (spec 058): `25 × 1,12` dá 28,000000000000004 no ponto flutuante, e o `Math.ceil` cobrava 29.
 * Os valores do jogo são inteiros de moeda e frações de porcentagem; um erro abaixo de 1e-9 nunca é intenção.
 */
const EPSILON = 1e-9;

export const ceilMoney = (value: number): number => Math.ceil(value - EPSILON);
export const floorMoney = (value: number): number => Math.floor(value + EPSILON);
