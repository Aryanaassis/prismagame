/**
 * Regras puras do Social/Chat (spec 034; DEC-80, DEC-97): sanitização, chaves de canal regional/clã e anti-flood.
 */
import type { Axial } from './hex';
import { LOD_RADIUS, cellOf } from './lod';
import type { Level } from './walk';

export const CHAT = {
  maxLength: 300,
  cooldownMs: 2000,
  retentionPerChannel: 100,
} as const;

export type ChatChannel = 'local' | 'clan';

export interface ChatMessage {
  readonly id: number;
  readonly channelKey: string;
  readonly authorId: string | null;
  readonly authorName: string;
  readonly body: string;
  readonly sentAt: number;
}

/** Remove caracteres de controle, colapsa espaços e garante 1..300 caracteres. */
export function sanitizeChatBody(raw: string): string | null {
  const clean = raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length < 1 || clean.length > CHAT.maxLength) return null;
  return clean;
}

/** Chave do canal local: célula de Região (raio 5) + nível do personagem. */
export function localChannelKey(pos: Axial, level: Level): string {
  const cell = cellOf(pos, LOD_RADIUS.region);
  return `reg:${level}:${cell.i}.${cell.j}`;
}

export function clanChannelKey(clanId: string): string {
  return `clan:${clanId}`;
}

export function isFlooding(lastSentAt: number | null, now: number): boolean {
  return lastSentAt !== null && now - lastSentAt < CHAT.cooldownMs;
}
