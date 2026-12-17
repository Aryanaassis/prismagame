/** Spec 076: correio e amigos pelos casos de uso, com o adaptador em memória. */
import { acceptFriend, blockCharacter, dropFriend, listFriends, requestFriend, unblockCharacter } from '../../src/application/friends';
import { readInbox, sendLetter, touchLetter } from '../../src/application/mail';
import { MAIL } from '../../src/domain/mail';
import { buildWorld, characterSeed } from '../support/world';

const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });

function world() {
  const w = buildWorld({ characters: [characterSeed('ana'), characterSeed('bia'), characterSeed('caio')] });
  let now = 100_000;
  const ids = (() => { let n = 0; return { newId: () => `ev-${++n}` }; })();
  const deps = { uow: w.uow, clock: { now: () => now }, ids };
  return { ...w, deps, later: (ms = MAIL.cooldownMs) => { now += ms; } };
}
const letter = (to: string, body = 'Venha ao porto.') => ({ to, subject: 'Recado', body });
const events = (w: ReturnType<typeof world>, to: string) => w.uow.snapshot().events.filter((e) => e.type === 'SOCIAL_CHANGED' && e.characterId === to).map((e) => e.payload);

describe('correio (spec 076)', () => {
  it('carta pelo nome (sem caixa), não lida, aviso ao destinatário; ler e apagar só na própria caixa', async () => {
    const w = world();
    expect(await sendLetter(w.deps, { ...as('ana'), ...letter('BIA') })).toEqual({ ok: true });
    expect(events(w, 'bia')).toEqual([{ change: 'MAIL', from: 'ana' }]);
    const box = await readInbox(w.deps, as('bia'));
    expect(box).toMatchObject({ ok: true, unread: 1, letters: [{ fromName: 'ana', subject: 'Recado', body: 'Venha ao porto.', readAt: null }] });
    const id = box.ok ? box.letters[0]!.id : 0;
    expect(await touchLetter(w.deps, { ...as('ana'), letterId: id, action: 'read' })).toEqual({ ok: false, reason: 'LETTER_NOT_FOUND' });
    expect(await touchLetter(w.deps, { ...as('bia'), letterId: id, action: 'read' })).toEqual({ ok: true });
    expect(await readInbox(w.deps, as('bia'))).toMatchObject({ unread: 0 });
    expect(await touchLetter(w.deps, { ...as('bia'), letterId: id, action: 'delete' })).toEqual({ ok: true });
    expect(await readInbox(w.deps, as('bia'))).toMatchObject({ letters: [] });
  });

  it('recusas: texto vazio, ninguém com o nome, a si mesmo, pressa, personagem alheio', async () => {
    const w = world();
    expect(await sendLetter(w.deps, { ...as('ana'), to: 'bia', subject: ' ', body: 'x' })).toEqual({ ok: false, reason: 'INVALID_MESSAGE' });
    expect(await sendLetter(w.deps, { ...as('ana'), ...letter('zeca') })).toEqual({ ok: false, reason: 'RECIPIENT_NOT_FOUND' });
    expect(await sendLetter(w.deps, { ...as('ana'), ...letter('ana') })).toEqual({ ok: false, reason: 'CANNOT_MAIL_SELF' });
    await sendLetter(w.deps, { ...as('ana'), ...letter('bia') });
    expect(await sendLetter(w.deps, { ...as('ana'), ...letter('caio') })).toEqual({ ok: false, reason: 'MAIL_COOLDOWN' });
    expect(await sendLetter(w.deps, { playerId: 'intruso', characterId: 'ana', ...letter('bia') })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await readInbox(w.deps, { playerId: 'x', characterId: 'nada' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('a caixa guarda as 100 mais novas', async () => {
    const w = world();
    for (let i = 0; i < MAIL.retentionPerBox + 2; i++) { await sendLetter(w.deps, { ...as('ana'), ...letter('bia', `carta ${i}`) }); w.later(); }
    const box = await readInbox(w.deps, as('bia'));
    expect(box.ok && box.letters.length).toBe(MAIL.retentionPerBox);
    expect(box.ok && box.letters[0]!.body).toBe(`carta ${MAIL.retentionPerBox + 1}`);
    expect(box.ok && box.letters.at(-1)!.body).toBe('carta 2');
  });

  it('bloqueado: a carta e o pedido somem em silêncio; desbloquear volta ao normal', async () => {
    const w = world();
    expect(await blockCharacter(w.deps, { ...as('bia'), name: 'ana' })).toEqual({ ok: true });
    expect(await sendLetter(w.deps, { ...as('ana'), ...letter('bia') })).toEqual({ ok: true });
    // a descartada conta no intervalo: mandar de novo logo não revela o bloqueio
    expect(await sendLetter(w.deps, { ...as('ana'), ...letter('bia') })).toEqual({ ok: false, reason: 'MAIL_COOLDOWN' });
    expect(await requestFriend(w.deps, { ...as('ana'), name: 'bia' })).toEqual({ ok: true, status: 'REQUESTED' });
    expect(await readInbox(w.deps, as('bia'))).toMatchObject({ letters: [] });
    expect(events(w, 'bia')).toEqual([]);
    expect(await listFriends(w.deps, as('bia'))).toEqual({ ok: true, friends: [], blocked: [{ characterId: 'ana', name: 'ana' }] });
    expect(await unblockCharacter(w.deps, { ...as('bia'), otherId: 'ana' })).toEqual({ ok: true });
    expect(await unblockCharacter(w.deps, { ...as('bia'), otherId: 'ana' })).toEqual({ ok: false, reason: 'NOT_BLOCKED' });
    w.later();
    await sendLetter(w.deps, { ...as('ana'), ...letter('bia') });
    expect(await readInbox(w.deps, as('bia'))).toMatchObject({ unread: 1 });
    expect(await blockCharacter(w.deps, { ...as('bia'), name: 'bia' })).toEqual({ ok: false, reason: 'CANNOT_BLOCK_SELF' });
    expect(await blockCharacter(w.deps, { ...as('bia'), name: 'zeca' })).toEqual({ ok: false, reason: 'RECIPIENT_NOT_FOUND' });
  });
});

describe('amigos (spec 076)', () => {
  it('pedir, ver dos dois lados, aceitar, avisos; pedir de novo não duplica', async () => {
    const w = world();
    expect(await requestFriend(w.deps, { ...as('ana'), name: 'bia' })).toEqual({ ok: true, status: 'REQUESTED' });
    expect(await requestFriend(w.deps, { ...as('ana'), name: 'bia' })).toEqual({ ok: true, status: 'REQUESTED' });
    expect(await listFriends(w.deps, as('ana'))).toMatchObject({ friends: [{ characterId: 'bia', status: 'OUTGOING', online: true }] });
    expect(await listFriends(w.deps, as('bia'))).toMatchObject({ friends: [{ characterId: 'ana', status: 'INCOMING' }] });
    expect(await acceptFriend(w.deps, { ...as('ana'), otherId: 'bia' })).toEqual({ ok: false, reason: 'NO_REQUEST' });
    expect(await acceptFriend(w.deps, { ...as('bia'), otherId: 'ana' })).toEqual({ ok: true, status: 'FRIENDS' });
    expect(await listFriends(w.deps, as('ana'))).toMatchObject({ friends: [{ characterId: 'bia', status: 'FRIEND' }] });
    expect(events(w, 'bia')).toEqual([{ change: 'FRIEND_REQUEST', from: 'ana' }]);
    expect(events(w, 'ana')).toEqual([{ change: 'FRIEND_ACCEPTED', from: 'bia' }]);
    expect(await requestFriend(w.deps, { ...as('bia'), name: 'ana' })).toEqual({ ok: false, reason: 'ALREADY_FRIENDS' });
  });

  it('pedir a quem já pediu aceita; desfazer some dos dois lados; bloquear desfaz a amizade', async () => {
    const w = world();
    await requestFriend(w.deps, { ...as('ana'), name: 'bia' });
    expect(await requestFriend(w.deps, { ...as('bia'), name: 'ana' })).toEqual({ ok: true, status: 'FRIENDS' });
    expect(await dropFriend(w.deps, { ...as('bia'), otherId: 'ana' })).toEqual({ ok: true });
    expect(await dropFriend(w.deps, { ...as('bia'), otherId: 'ana' })).toEqual({ ok: false, reason: 'NO_REQUEST' });
    expect(await listFriends(w.deps, as('ana'))).toMatchObject({ friends: [] });
    await requestFriend(w.deps, { ...as('ana'), name: 'caio' });
    await acceptFriend(w.deps, { ...as('caio'), otherId: 'ana' });
    await blockCharacter(w.deps, { ...as('caio'), name: 'ana' });
    expect(await listFriends(w.deps, as('ana'))).toMatchObject({ friends: [] });
  });

  it('recusas: ninguém com o nome, a si mesmo, lista cheia', async () => {
    const w = world();
    expect(await requestFriend(w.deps, { ...as('ana'), name: 'zeca' })).toEqual({ ok: false, reason: 'RECIPIENT_NOT_FOUND' });
    expect(await requestFriend(w.deps, { ...as('ana'), name: 'ana' })).toEqual({ ok: false, reason: 'CANNOT_FRIEND_SELF' });
    await w.uow.run(async (s) => { for (let i = 0; i < MAIL.maxFriends; i++) { await s.social.putRequest('ana', `x${i}`, 1); await s.social.accept('ana', `x${i}`, 1); } });
    expect(await requestFriend(w.deps, { ...as('ana'), name: 'bia' })).toEqual({ ok: false, reason: 'FRIEND_LIMIT' });
    await requestFriend(w.deps, { ...as('bia'), name: 'ana' });
    expect(await acceptFriend(w.deps, { ...as('ana'), otherId: 'bia' })).toEqual({ ok: false, reason: 'FRIEND_LIMIT' });
    expect(await listFriends(w.deps, { playerId: 'x', characterId: 'ana' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });
});
