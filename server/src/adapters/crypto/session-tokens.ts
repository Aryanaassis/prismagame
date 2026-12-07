/**
 * Tokens de sessão opacos de 256 bits (ASVS V3.2.2: ≥ 64 bits de entropia).
 * Só o SHA-256 do token é persistido: vazamento do banco não entrega sessões válidas.
 */
import { createHash, randomBytes } from 'crypto';
import type { SessionTokens } from '../../application/identity-ports';

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export const sessionTokens: SessionTokens = {
  issue() {
    const token = randomBytes(32).toString('base64url');
    return { token, tokenHash: sha256Hex(token) };
  },
  hash: sha256Hex,
};
