/**
 * Hash de senha com scrypt (node:crypto, sem dependência externa).
 * Formato autodescritivo: `scrypt$N$r$p$salt$hash` (base64url), permitindo elevar o custo no futuro.
 * Ref: OWASP Password Storage Cheat Sheet (scrypt N=2^17, r=8, p=1 recomendado; mínimo N=2^15).
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from 'crypto';
import type { PasswordHasher } from '../../application/identity-ports';

export interface ScryptParams {
  readonly cost: number;
  readonly blockSize: number;
  readonly parallelization: number;
}

export const PRODUCTION_SCRYPT: ScryptParams = { cost: 2 ** 17, blockSize: 8, parallelization: 1 };
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

function derive(password: string, salt: Buffer, params: ScryptParams): Promise<Buffer> {
  const options: ScryptOptions = {
    N: params.cost,
    r: params.blockSize,
    p: params.parallelization,
    maxmem: 256 * params.cost * params.blockSize,
  };
  return new Promise((resolve, reject) => {
    scryptCallback(password.normalize('NFKC'), salt, KEY_LENGTH, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export function scryptHasher(params: ScryptParams = PRODUCTION_SCRYPT): PasswordHasher {
  return {
    async hash(password) {
      const salt = randomBytes(SALT_LENGTH);
      const key = await derive(password, salt, params);
      return ['scrypt', params.cost, params.blockSize, params.parallelization, salt.toString('base64url'), key.toString('base64url')].join('$');
    },
    async verify(password, encoded) {
      const parts = encoded.split('$');
      if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
      const [, cost, blockSize, parallelization, salt, expected] = parts as [string, string, string, string, string, string];
      const stored = Buffer.from(expected, 'base64url');
      const key = await derive(password, Buffer.from(salt, 'base64url'), {
        cost: Number(cost),
        blockSize: Number(blockSize),
        parallelization: Number(parallelization),
      });
      return key.length === stored.length && timingSafeEqual(key, stored);
    },
  };
}
