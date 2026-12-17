/**
 * Correio e amigos (spec 076; DEC-161): cartas só de texto (a carga não viaja sozinha, DEC-84), caixa das 100 mais
 * novas, intervalo entre cartas do mesmo remetente e lista de amigos limitada.
 */
export const MAIL = {
  subjectMax: 60,
  bodyMax: 1000,
  cooldownMs: 10_000,
  retentionPerBox: 100,
  maxFriends: 100,
} as const;

export interface Letter {
  readonly id: number;
  readonly fromId: string | null;
  readonly fromName: string;
  readonly toId: string;
  readonly subject: string;
  readonly body: string;
  readonly sentAt: number;
  readonly readAt: number | null;
}

/** Amigo ou pedido, visto por quem pergunta: amigo, pedido recebido ou pedido feito. */
export type FriendStatus = 'FRIEND' | 'INCOMING' | 'OUTGOING';

export interface Friend {
  readonly characterId: string;
  readonly name: string;
  /** Só isto do outro: se está conectado. Onde ele está não sai daqui (estudo 34 §2.3). */
  readonly online: boolean;
  readonly status: FriendStatus;
}

export interface Blocked {
  readonly characterId: string;
  readonly name: string;
}

/** Sem caracteres de controle; o corpo guarda as quebras de linha, o assunto não. */
function clean(raw: string, max: number, keepLines: boolean): string | null {
  const text = keepLines
    ? raw.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
    : raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length >= 1 && text.length <= max ? text : null;
}

export const cleanSubject = (raw: string): string | null => clean(raw, MAIL.subjectMax, false);
export const cleanBody = (raw: string): string | null => clean(raw, MAIL.bodyMax, true);

export const mailTooSoon = (lastSentAt: number | null, now: number): boolean => lastSentAt !== null && now - lastSentAt < MAIL.cooldownMs;
