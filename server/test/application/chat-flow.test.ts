import { listChatMessages, sendChatMessage, type ChatDeps } from '../../src/application/chat';
import { foundClan } from '../../src/application/clans';
import { buildWorld, characterSeed } from '../support/world';

const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });

function world() {
  const w = buildWorld({
    tiles: [
      { coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 1, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
      { coord: { q: 50, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    characters: [
      characterSeed('c1', { position: { q: 0, r: 0 }, coins: 200 }),
      characterSeed('c2', { position: { q: 1, r: 0 }, coins: 200 }),
      characterSeed('far', { position: { q: 50, r: 0 }, coins: 200 }),
    ],
  });
  let now = 10_000;
  const chatDeps: ChatDeps = { uow: w.uow, clock: { now: () => now } };
  return { ...w, chatDeps, setNow: (t: number) => { now = t; } };
}

describe('social chat (spec 034; DEC-97)', () => {
  it('isola chat local por célula de Região, aplica anti-flood de 2 s e exige clã no canal clan', async () => {
    const w = world();
    const sent = await sendChatMessage(w.chatDeps, { ...as('c1'), channel: 'local', body: '  Olá vizinhos!  ' });
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.message.body).toBe('Olá vizinhos!');

    // Anti-flood (< 2 s)
    w.setNow(11_000);
    expect(await sendChatMessage(w.chatDeps, { ...as('c1'), channel: 'local', body: 'Spam' })).toEqual({ ok: false, reason: 'CHAT_COOLDOWN' });

    // Vizinho na mesma região vê; personagem distante não vê
    const near = await listChatMessages(w.chatDeps, { ...as('c2'), channel: 'local' });
    expect(near.ok && near.messages.map((m) => m.body)).toEqual(['Olá vizinhos!']);
    const distant = await listChatMessages(w.chatDeps, { ...as('far'), channel: 'local' });
    expect(distant.ok && distant.messages).toEqual([]);

    // Canal de clã sem clã → NOT_IN_CLAN
    expect(await sendChatMessage(w.chatDeps, { ...as('c1'), channel: 'clan', body: 'Oi clã' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });

    // Funda clã e envia no canal do clã após 2 s
    await foundClan(w.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    w.setNow(13_000);
    expect((await sendChatMessage(w.chatDeps, { ...as('c1'), channel: 'clan', body: 'Reunião às 20h' })).ok).toBe(true);
    const clanMsgs = await listChatMessages(w.chatDeps, { ...as('c1'), channel: 'clan' });
    expect(clanMsgs.ok && clanMsgs.messages.map((m) => m.body)).toEqual(['Reunião às 20h']);
  });
});

describe('chat: recusas (spec 034)', () => {
  it('mensagem vazia, personagem, dono e canal do clã sem clã, ao enviar e ao ler', async () => {
    const w = world();
    expect(await sendChatMessage(w.chatDeps, { ...as('c1'), channel: 'local', body: '   ' })).toEqual({ ok: false, reason: 'INVALID_MESSAGE' });
    expect(await sendChatMessage(w.chatDeps, { playerId: 'x', characterId: 'ninguem', channel: 'local', body: 'oi' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await sendChatMessage(w.chatDeps, { playerId: 'player-of-c2', characterId: 'c1', channel: 'local', body: 'oi' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await listChatMessages(w.chatDeps, { playerId: 'x', characterId: 'ninguem', channel: 'local' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await listChatMessages(w.chatDeps, { playerId: 'player-of-c2', characterId: 'c1', channel: 'local' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await listChatMessages(w.chatDeps, { ...as('c1'), channel: 'clan' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
  });
});
