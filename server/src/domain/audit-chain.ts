/**
 * Cadeia de hash à prova de adulteração para a trilha de auditoria (POV 28 / WORM).
 * hash_n = SHA-256(hash_{n-1} ‖ JSON canônico da entrada n). Alterar, remover ou reordenar
 * qualquer registro quebra todos os hashes seguintes.
 */
import { createHash } from 'crypto';

export const GENESIS_HASH = '0'.repeat(64);

/** JSON com chaves ordenadas em todos os níveis: a mesma entrada sempre produz o mesmo texto. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export function chainHash(previousHash: string, entry: unknown): string {
  return createHash('sha256').update(previousHash).update(canonicalJson(entry)).digest('hex');
}

export interface ChainedRecord {
  readonly entry: unknown;
  readonly previousHash: string;
  readonly hash: string;
}

/** Verifica a cadeia em ordem; devolve o índice do primeiro registro inválido, ou null se íntegra. */
export function firstBrokenLink(records: readonly ChainedRecord[]): number | null {
  let expectedPrevious = GENESIS_HASH;
  for (const [index, record] of records.entries()) {
    if (record.previousHash !== expectedPrevious || chainHash(record.previousHash, record.entry) !== record.hash) return index;
    expectedPrevious = record.hash;
  }
  return null;
}
