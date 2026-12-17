/**
 * Correio (spec 076; DEC-161): carta de texto a qualquer personagem pelo nome. A carta de quem foi bloqueado some em
 * silêncio: quem envia vê "enviada" (estudo 34 §2.2). Carta nova avisa o destinatário pelo evento do personagem.
 */
import { characterNameKey, normalizeCharacterName } from '../domain/identity';
import { type Letter, MAIL, cleanBody, cleanSubject, mailTooSoon } from '../domain/mail';
import type { CharacterRecord, Clock, GameStore, IdGenerator, UnitOfWork } from './ports';

export interface SocialDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export type Owned = { ok: true; me: CharacterRecord } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

/** O personagem de quem pede, travado. */
export async function ownCharacter(store: GameStore, input: { playerId: string; characterId: string }): Promise<Owned> {
  const me = await store.lockCharacter(input.characterId);
  if (!me) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  return me.playerId === input.playerId ? { ok: true, me } : { ok: false, reason: 'FORBIDDEN' };
}

/** O outro personagem, pelo nome como o jogador digitou. */
export const characterNamed = (store: GameStore, name: string) => store.social.characterByNameKey(characterNameKey(normalizeCharacterName(name.trim())));

/** Avisa o outro: carta nova, pedido ou amizade aceita. */
export async function notify(store: GameStore, deps: SocialDeps, to: string, payload: { change: 'MAIL' | 'FRIEND_REQUEST' | 'FRIEND_ACCEPTED'; from: string }): Promise<void> {
  await store.appendEvent({ type: 'SOCIAL_CHANGED', characterId: to, jobId: deps.ids.newId(), occurredAt: deps.clock.now(), payload });
}

export interface SendLetterInput {
  readonly playerId: string;
  readonly characterId: string;
  readonly to: string;
  readonly subject: string;
  readonly body: string;
}

export type SendLetterResult = { ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'INVALID_MESSAGE' | 'RECIPIENT_NOT_FOUND' | 'CANNOT_MAIL_SELF' | 'MAIL_COOLDOWN' };

export function sendLetter(deps: SocialDeps, input: SendLetterInput): Promise<SendLetterResult> {
  const subject = cleanSubject(input.subject);
  const body = cleanBody(input.body);
  if (!subject || !body) return Promise.resolve({ ok: false, reason: 'INVALID_MESSAGE' });
  return deps.uow.run(async (store): Promise<SendLetterResult> => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    const target = await characterNamed(store, input.to);
    if (!target) return { ok: false, reason: 'RECIPIENT_NOT_FOUND' };
    if (target.id === owned.me.id) return { ok: false, reason: 'CANNOT_MAIL_SELF' };
    const now = deps.clock.now();
    if (mailTooSoon(await store.social.lastLetterAt(owned.me.id), now)) return { ok: false, reason: 'MAIL_COOLDOWN' };
    await store.social.stampLetter(owned.me.id, now);
    if (await store.social.isBlocked(target.id, owned.me.id)) return { ok: true };
    const fromName = (await store.social.nameOf(owned.me.id)) ?? owned.me.id;
    await store.social.putLetter({ fromId: owned.me.id, fromName, toId: target.id, subject, body, sentAt: now }, MAIL.retentionPerBox);
    await notify(store, deps, target.id, { change: 'MAIL', from: fromName });
    return { ok: true };
  });
}

type Mine = { playerId: string; characterId: string };

export async function readInbox(deps: Pick<SocialDeps, 'uow'>, input: Mine): Promise<{ ok: true; letters: Letter[]; unread: number } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    const letters = await store.social.inbox(owned.me.id, MAIL.retentionPerBox);
    return { ok: true, letters, unread: letters.filter((l) => l.readAt === null).length };
  });
}

/** Marcar como lida ou apagar uma carta da própria caixa. */
export async function touchLetter(deps: Pick<SocialDeps, 'uow' | 'clock'>, input: Mine & { letterId: number; action: 'read' | 'delete' }): Promise<{ ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'LETTER_NOT_FOUND' }> {
  return deps.uow.run(async (store) => {
    const owned = await ownCharacter(store, input);
    if (!owned.ok) return owned;
    const done = input.action === 'read' ? await store.social.markRead(input.letterId, owned.me.id, deps.clock.now()) : await store.social.deleteLetter(input.letterId, owned.me.id);
    return done ? { ok: true } : { ok: false, reason: 'LETTER_NOT_FOUND' };
  });
}
