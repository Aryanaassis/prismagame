import { canEditDescription, canEditMotd, canInvite, joinedText, memberActions, memberStatus } from '../clan-view';
import type { ClanMemberView, ClanRank } from '../protocol';

const m = (characterId: string, rank: ClanRank, over: Partial<ClanMemberView> = {}): ClanMemberView => ({ characterId, name: characterId, rank, joinedAt: 0, isOnline: true, busy: false, ...over });

describe('tela de Clã (spec 021 FR-005)', () => {
  it('botões por rank de quem vê, como a tabela do servidor; ninguém age sobre si nem sobre o Líder', () => {
    expect(memberActions('LEADER', 'eu', m('a', 'MEMBER'))).toEqual(['PROMOTE', 'KICK', 'TRANSFER']);
    expect(memberActions('LEADER', 'eu', m('a', 'OFFICER'))).toEqual(['DEMOTE', 'KICK', 'TRANSFER']);
    expect(memberActions('LEADER', 'eu', m('eu', 'LEADER'))).toEqual([]);
    expect(memberActions('OFFICER', 'eu', m('a', 'MEMBER'))).toEqual(['KICK']);
    expect(memberActions('OFFICER', 'eu', m('a', 'OFFICER'))).toEqual([]);
    expect(memberActions('OFFICER', 'eu', m('a', 'LEADER'))).toEqual([]);
    expect(memberActions('MEMBER', 'eu', m('a', 'MEMBER'))).toEqual([]);
    expect(memberActions(null, 'eu', m('a', 'MEMBER'))).toEqual([]);
  });

  it('status, data de ingresso e o que cada rank edita', () => {
    expect([memberStatus(m('a', 'MEMBER')), memberStatus(m('a', 'MEMBER', { busy: true })), memberStatus(m('a', 'MEMBER', { isOnline: false, busy: true }))]).toEqual(['Online', 'Ocupado', 'Offline']);
    expect(joinedText(Date.UTC(2026, 11, 10))).toBe('10/12/2026');
    expect([canInvite('LEADER'), canInvite('OFFICER'), canInvite('MEMBER'), canInvite(null)]).toEqual([true, true, false, false]);
    expect([canEditMotd('OFFICER'), canEditDescription('OFFICER'), canEditDescription('LEADER')]).toEqual([true, false, true]);
  });
});
