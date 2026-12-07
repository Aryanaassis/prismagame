/** Rng de produção: CSPRNG do sistema (sorteios de jogo não previsíveis por clientes). */
import { randomInt } from 'crypto';
import type { Rng } from '../../domain/random';

const RANGE = 2 ** 48 - 1;

export const cryptoRng: Rng = { next: () => randomInt(0, RANGE) / RANGE };
