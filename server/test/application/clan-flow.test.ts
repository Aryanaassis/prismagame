/** Clãs (spec 021 FR-003, SC-001): fundar, convidar, aceitar, recusar, gerir, sair e desfazer; recusas e trilha. */
import { type MemberAction, type RankInput, bitsOf } from '../../src/domain/clan';
import { answerApplication, answerInvite, applyToClan, cancelInvite, editClanTexts, editRanks, foundClan, inviteToClan, leaveClan, manageMember, sendCircular, setRecruitment, withdrawApplication } from '../../src/application/clans';
import { buildWorld, characterSeed } from '../support/world';

function world(coins = 120) {
  const w = buildWorld({
    characters: ['c1', 'c2', 'c3', 'c4'].map((id) => characterSeed(id, { coins: id === 'c1' ? coins : 200 })),
    tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
  });
  return w;
}
type W = ReturnType<typeof world>;
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });
const rankOf = async (w: W, id: string) => (await w.uow.run((s) => s.membershipOf(id)))?.rankId ?? null;

async function founded(w: W): Promise<string> {
  const r = await foundClan(w.deps, { ...as('c1'), name: 'Guardiões da Orla', tag: 'orla' });
  if (!r.ok || !r.clanId) throw new Error(JSON.stringify(r));
  return r.clanId;
}

async function joined(w: W, clanId: string, id: string) {
  expect(await inviteToClan(w.deps, { ...as('c1'), targetName: id.toUpperCase() })).toEqual({ ok: true, clanId });
  expect(await answerInvite(w.deps, { ...as(id), clanId, accept: true })).toEqual({ ok: true, clanId });
}

describe('clãs (spec 021)', () => {
  it('fundar: o fundador é o Líder, paga 100 moedas no livro-razão, e a trilha registra', async () => {
    const w = world();
    const clanId = await founded(w);
    expect(await rankOf(w, 'c1')).toBe(0);
    expect((await w.uow.run((s) => s.lockCharacter('c1')))?.coins).toBe(20);
    const state = w.uow.snapshot();
    expect(state.ledger.at(-1)).toMatchObject({ characterId: 'c1', delta: -100, source: 'character', sink: `clan:${clanId}`, reason: 'CLAN' });
    expect(state.audit.at(-1)).toMatchObject({ action: 'CLAN_FOUND', target: clanId, after: { name: 'Guardiões da Orla', tag: 'ORLA', cost: 100 } });
    expect(state.events.at(-1)).toMatchObject({ type: 'CLAN_CHANGED', characterId: 'c1', payload: { clanId, change: 'FOUNDED' } });
  });

  it('recusas da fundação: já tem clã, nome ou tag inválidos ou em uso, sem moedas, de outro jogador', async () => {
    const w = world();
    await founded(w);
    expect(await foundClan(w.deps, { ...as('c1'), name: 'Outro Clã', tag: 'OUT' })).toEqual({ ok: false, reason: 'ALREADY_IN_CLAN' });
    expect(await foundClan(w.deps, { ...as('c2'), name: 'GUARDIÕES DA ORLA', tag: 'OUT' })).toEqual({ ok: false, reason: 'NAME_TAKEN' });
    expect(await foundClan(w.deps, { ...as('c2'), name: 'Outro Clã', tag: 'Orla' })).toEqual({ ok: false, reason: 'TAG_TAKEN' });
    expect(await foundClan(w.deps, { ...as('c2'), name: 'X', tag: 'OUT' })).toEqual({ ok: false, reason: 'INVALID_NAME' });
    expect(await foundClan(w.deps, { ...as('c2'), name: 'Outro Clã', tag: 'O' })).toEqual({ ok: false, reason: 'INVALID_TAG' });
    expect(await foundClan(world(99).deps, { ...as('c1'), name: 'Outro Clã', tag: 'OUT' })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(await foundClan(w.deps, { ...as('c2'), playerId: 'x', name: 'Outro Clã', tag: 'OUT' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await foundClan(w.deps, { ...as('nada'), name: 'Outro Clã', tag: 'OUT' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
  });

  it('convidar pelo nome e aceitar: entra como Membro; os outros convites somem; todos são avisados', async () => {
    const w = world();
    const clanId = await founded(w);
    const other = await foundClan(w.deps, { ...as('c3'), name: 'Outro Clã', tag: 'OUT' });
    if (!other.ok || !other.clanId) throw new Error();
    expect((await inviteToClan(w.deps, { ...as('c3'), targetName: 'c2' })).ok).toBe(true);
    await joined(w, clanId, 'c2');
    expect(await rankOf(w, 'c2')).toBe(2);
    expect(await answerInvite(w.deps, { ...as('c2'), clanId: other.clanId, accept: true })).toEqual({ ok: false, reason: 'ALREADY_IN_CLAN' });
    expect(await w.uow.run((s) => s.takeInvite(other.clanId!, 'c2'))).toBe(false);
    const avisados = w.uow.snapshot().events.filter((e) => e.type === 'CLAN_CHANGED' && e.payload.change === 'JOINED').map((e) => e.characterId);
    expect(avisados.sort()).toEqual(['c1', 'c2']);
  });

  it('recusas do convite: Membro não convida, nome desconhecido, já em clã, repetido, sem clã, limite', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    expect(await inviteToClan(w.deps, { ...as('c2'), targetName: 'c3' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await inviteToClan(w.deps, { ...as('c1'), targetName: 'ninguém' })).toEqual({ ok: false, reason: 'TARGET_NOT_FOUND' });
    expect(await inviteToClan(w.deps, { ...as('c1'), targetName: 'c2' })).toEqual({ ok: false, reason: 'TARGET_IN_CLAN' });
    expect((await inviteToClan(w.deps, { ...as('c1'), targetName: 'c3' })).ok).toBe(true);
    expect(await inviteToClan(w.deps, { ...as('c1'), targetName: 'c3' })).toEqual({ ok: false, reason: 'ALREADY_INVITED' });
    expect(await inviteToClan(w.deps, { ...as('c4'), targetName: 'c3' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    const tight = { ...w.deps, clanRules: { foundCost: 100, maxInvites: 1, textMax: 500 } };
    expect(await inviteToClan(tight, { ...as('c1'), targetName: 'c4' })).toEqual({ ok: false, reason: 'TOO_MANY_INVITES' });
  });

  it('recusar e cancelar convite; sem convite, NO_INVITE', async () => {
    const w = world();
    const clanId = await founded(w);
    await inviteToClan(w.deps, { ...as('c1'), targetName: 'c2' });
    expect(await answerInvite(w.deps, { ...as('c2'), clanId, accept: false })).toEqual({ ok: true, clanId });
    expect(await answerInvite(w.deps, { ...as('c2'), clanId, accept: true })).toEqual({ ok: false, reason: 'NO_INVITE' });
    expect(await answerInvite(w.deps, { ...as('c2'), clanId: 'nenhum', accept: false })).toEqual({ ok: false, reason: 'NO_INVITE' });
    await inviteToClan(w.deps, { ...as('c1'), targetName: 'c2' });
    expect(await cancelInvite(w.deps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: true, clanId });
    expect(await cancelInvite(w.deps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'NO_INVITE' });
    await joined(w, clanId, 'c3');
    expect(await cancelInvite(w.deps, { ...as('c3'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await cancelInvite(w.deps, { ...as('c4'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
  });

  it('gerir: dar rank, expulsar e passar a liderança pelas permissões e pela hierarquia; trilha de cada um', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    await joined(w, clanId, 'c3');
    const act = (by: string, action: MemberAction, target: string, rankId?: number) => manageMember(w.deps, { ...as(by), action, targetCharacterId: target, ...(rankId === undefined ? {} : { rankId }) });
    expect(await act('c1', 'SET_RANK', 'c2', 1)).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c2')).toBe(1);
    expect(await act('c2', 'KICK', 'c1')).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await act('c2', 'SET_RANK', 'c3', 2)).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await act('c2', 'KICK', 'c2')).toEqual({ ok: false, reason: 'TARGET_NOT_FOUND' });
    expect(await act('c2', 'KICK', 'c4')).toEqual({ ok: false, reason: 'TARGET_NOT_FOUND' });
    expect(await act('c2', 'KICK', 'c3')).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c3')).toBeNull();
    expect(await act('c1', 'SET_RANK', 'c2', 2)).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c2')).toBe(2);
    // passar a liderança: trocam de lugar
    expect(await act('c1', 'TRANSFER', 'c2')).toEqual({ ok: true, clanId });
    expect([await rankOf(w, 'c1'), await rankOf(w, 'c2')]).toEqual([2, 0]);
    expect(await act('c4', 'KICK', 'c2')).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(w.uow.snapshot().audit.filter((a) => a.target === clanId).map((a) => a.action)).toEqual(['CLAN_FOUND', 'CLAN_JOIN', 'CLAN_JOIN', 'CLAN_RANK', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER']);
  });

  it('sair: o Líder passa a liderança antes; o último desfaz o clã e libera nome e tag', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    expect(await leaveClan(w.deps, as('c1'))).toEqual({ ok: false, reason: 'LEADER_MUST_TRANSFER' });
    expect(await leaveClan(w.deps, as('c2'))).toEqual({ ok: true, clanId: null });
    expect(await rankOf(w, 'c2')).toBeNull();
    expect(await leaveClan(w.deps, as('c2'))).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await leaveClan(w.deps, as('c1'))).toEqual({ ok: true, clanId: null });
    expect(await w.uow.run((s) => s.lockClan(clanId))).toBeNull();
    expect((await foundClan(w.deps, { ...as('c2'), name: 'Guardiões da Orla', tag: 'ORLA' })).ok).toBe(true);
    expect(w.uow.snapshot().audit.map((a) => a.action)).toContain('CLAN_DISSOLVE');
  });

  it('textos: Líder edita a descrição; Oficial só a Mensagem do Dia; Membro nada; tamanho máximo', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    await joined(w, clanId, 'c3');
    await manageMember(w.deps, { ...as('c1'), action: 'SET_RANK', targetCharacterId: 'c2', rankId: 1 });
    expect(await editClanTexts(w.deps, { ...as('c1'), description: '  Protegemos a orla ', motd: 'Caçada às 20 h' })).toEqual({ ok: true, clanId });
    expect(await editClanTexts(w.deps, { ...as('c2'), motd: 'Amanhã às 9 h' })).toEqual({ ok: true, clanId });
    expect(await editClanTexts(w.deps, { ...as('c2'), description: 'Outra' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await editClanTexts(w.deps, { ...as('c3'), motd: 'Oi' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await editClanTexts(w.deps, { ...as('c1'), motd: 'x'.repeat(501) })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await editClanTexts(w.deps, { ...as('c1'), description: 'x'.repeat(501) })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await editClanTexts(w.deps, { ...as('c4'), motd: 'Oi' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ description: 'Protegemos a orla', motd: 'Amanhã às 9 h' });
  });

  it('spec 022: o Líder cria o rank "Recrutador" que só convida; ele convida mas não expulsa; apagar o rank devolve ao padrão', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    await joined(w, clanId, 'c3');
    const ranks = (by: string, list: RankInput[]) => editRanks(w.deps, { ...as(by), ranks: list });
    const recrutador = { name: 'Recrutador', perms: bitsOf('INVITE') };
    expect(await ranks('c2', [recrutador])).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await ranks('c1', [{ id: 1, name: 'Oficial', perms: 0 }, recrutador])).toEqual({ ok: false, reason: 'INVALID_RANKS' });
    expect(await ranks('c1', [{ id: 1, name: 'Oficial', perms: bitsOf('KICK') }, recrutador, { id: 2, name: 'Membro', perms: 0 }])).toEqual({ ok: true, clanId });
    expect(await manageMember(w.deps, { ...as('c1'), action: 'SET_RANK', targetCharacterId: 'c2', rankId: 3 })).toEqual({ ok: true, clanId });
    expect(await inviteToClan(w.deps, { ...as('c2'), targetName: 'c4' })).toEqual({ ok: true, clanId });
    expect(await manageMember(w.deps, { ...as('c2'), action: 'KICK', targetCharacterId: 'c3' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await ranks('c1', [{ id: 1, name: 'Oficial', perms: bitsOf('KICK') }, { id: 2, name: 'Membro', perms: 0 }])).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c2')).toBe(2);
    expect(await ranks('c4', [])).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(w.uow.snapshot().audit.filter((a) => a.action === 'CLAN_RANKS')).toHaveLength(2);
  });

  it('spec 022 I2: o Recrutador aceita a candidatura e não expulsa; clã fechado recusa; recusas da candidatura', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    // c2 vira Recrutador: só "aceitar candidaturas"
    const ranks = [{ id: 1, name: 'Oficial', perms: bitsOf('INVITE', 'ACCEPT_APPLICATIONS', 'KICK', 'EDIT_MOTD') }, { name: 'Recrutador', perms: bitsOf('ACCEPT_APPLICATIONS') }, { id: 2, name: 'Membro', perms: 0 }];
    expect(await editRanks(w.deps, { ...as('c1'), ranks })).toEqual({ ok: true, clanId });
    expect(await manageMember(w.deps, { ...as('c1'), action: 'SET_RANK', targetCharacterId: 'c2', rankId: 3 })).toEqual({ ok: true, clanId });
    // fechado
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'Oi' })).toEqual({ ok: false, reason: 'RECRUITMENT_CLOSED' });
    expect(await setRecruitment(w.deps, { ...as('c2'), open: true })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await setRecruitment(w.deps, { ...as('c4'), open: true })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await setRecruitment(w.deps, { ...as('c1'), open: true })).toEqual({ ok: true, clanId });
    // recusas da candidatura
    expect(await applyToClan(w.deps, { ...as('c3'), clanId: 'nao-existe', message: 'Oi' })).toEqual({ ok: false, reason: 'CLAN_NOT_FOUND' });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: '   ' })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'x'.repeat(201) })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await applyToClan(w.deps, { ...as('c2'), clanId, message: 'Oi' })).toEqual({ ok: false, reason: 'ALREADY_IN_CLAN' });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'Quero caçar com vocês' })).toEqual({ ok: true, clanId });
    expect(await applyToClan(w.deps, { ...as('c3'), clanId, message: 'De novo' })).toEqual({ ok: false, reason: 'ALREADY_APPLIED' });
    // sem clã ou sem permissão não responde candidatura
    expect(await answerApplication(w.deps, { ...as('c4'), targetCharacterId: 'c3', accept: true })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await answerApplication(w.deps, { ...as('c2'), targetCharacterId: 'c2', accept: true })).toEqual({ ok: false, reason: 'TARGET_IN_CLAN' });
    // o Recrutador aceita: entra no rank padrão; e não consegue expulsar
    expect(await answerApplication(w.deps, { ...as('c2'), targetCharacterId: 'c3', accept: true })).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c3')).toBe(2);
    expect(await manageMember(w.deps, { ...as('c2'), action: 'KICK', targetCharacterId: 'c3' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await answerApplication(w.deps, { ...as('c3'), targetCharacterId: 'c4', accept: true })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await answerApplication(w.deps, { ...as('c2'), targetCharacterId: 'c3', accept: true })).toEqual({ ok: false, reason: 'TARGET_IN_CLAN' });
    expect(await answerApplication(w.deps, { ...as('c2'), targetCharacterId: 'c4', accept: true })).toEqual({ ok: false, reason: 'NO_APPLICATION' });
    expect(w.uow.snapshot().audit.at(-1)).toMatchObject({ action: 'CLAN_JOIN', target: clanId });
  });

  it('spec 022 I2: retirar a candidatura; recusar; entrar por convite apaga a candidatura; texto interno', async () => {
    const w = world();
    const clanId = await founded(w);
    expect(await setRecruitment(w.deps, { ...as('c1'), open: true })).toEqual({ ok: true, clanId });
    expect(await withdrawApplication(w.deps, as('c4'))).toEqual({ ok: false, reason: 'NO_APPLICATION' });
    expect((await applyToClan(w.deps, { ...as('c4'), clanId, message: 'Oi' })).ok).toBe(true);
    expect(await withdrawApplication(w.deps, as('c4'))).toEqual({ ok: true, clanId });
    expect((await applyToClan(w.deps, { ...as('c4'), clanId, message: 'Oi' })).ok).toBe(true);
    expect(await answerApplication(w.deps, { ...as('c1'), targetCharacterId: 'c4', accept: false })).toEqual({ ok: true, clanId });
    expect(await rankOf(w, 'c4')).toBeNull();
    // candidatura pendente + convite aceito: a candidatura some
    expect((await applyToClan(w.deps, { ...as('c4'), clanId, message: 'Oi' })).ok).toBe(true);
    await joined(w, clanId, 'c4');
    expect(await withdrawApplication(w.deps, as('c4'))).toEqual({ ok: false, reason: 'NO_APPLICATION' });
    // texto interno: quem edita textos; Membro não; fechar recrutamento também funciona
    expect(await editClanTexts(w.deps, { ...as('c1'), internalText: 'Reunião no rio' })).toEqual({ ok: true, clanId });
    expect(await editClanTexts(w.deps, { ...as('c1'), internalText: 'x'.repeat(501) })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await editClanTexts(w.deps, { ...as('c4'), internalText: 'x' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await setRecruitment(w.deps, { ...as('c1'), open: false })).toEqual({ ok: true, clanId });
    expect(w.uow.snapshot().clans[clanId]).toMatchObject({ internalText: 'Reunião no rio', recruiting: false });
  });

  it('spec 022 I3: circular exige permissão CIRCULAR, valida texto e avisa todos os membros', async () => {
    const w = world();
    const clanId = await founded(w);
    await joined(w, clanId, 'c2');
    expect(await sendCircular(w.deps, { ...as('c3'), body: 'Oi' })).toEqual({ ok: false, reason: 'NOT_IN_CLAN' });
    expect(await sendCircular(w.deps, { ...as('c2'), body: 'Oi' })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(await sendCircular(w.deps, { ...as('c1'), body: '   ' })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await sendCircular(w.deps, { ...as('c1'), body: 'x'.repeat(1001) })).toEqual({ ok: false, reason: 'INVALID_TEXT' });
    expect(await sendCircular(w.deps, { ...as('c1'), body: 'Reunião geral às 20h' })).toEqual({ ok: true, clanId });
    const events = w.uow.snapshot().events.filter((e) => e.type === 'CLAN_CHANGED' && e.payload.change === 'CIRCULAR');
    expect(events.map((e) => e.characterId).sort()).toEqual(['c1', 'c2']);
    expect(w.uow.snapshot().clanCirculars[clanId]).toMatchObject([{ authorId: 'c1', body: 'Reunião geral às 20h' }]);
  });
});
