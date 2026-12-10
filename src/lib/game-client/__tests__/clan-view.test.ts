import { can, editableRanks, grantable, joinedText, memberMenu, memberStatus, permissionBit, rankName, type RankContext } from '../clan-view';
import type { ClanMemberView, ClanRankDef } from '../protocol';

const RANKS: ClanRankDef[] = [
  { id: 0, name: 'Líder', perms: 0 },
  { id: 1, name: 'Oficial', perms: permissionBit('KICK') | permissionBit('MANAGE_RANKS') | permissionBit('INVITE') },
  { id: 3, name: 'Recrutador', perms: permissionBit('INVITE') },
  { id: 2, name: 'Membro', perms: 0 },
];
const m = (characterId: string, rankId: number, over: Partial<ClanMemberView> = {}): ClanMemberView => ({ characterId, name: characterId, rankId, joinedAt: 0, isOnline: true, busy: false, ...over });
const ctx = (viewer: number | null): RankContext => ({ ranks: RANKS, viewer });
const labels = (viewer: number | null, member: ClanMemberView) => memberMenu(ctx(viewer), 'eu', member).map((i) => i.label);

describe('tela de Clã (specs 021 e 022)', () => {
  it('menu do membro pela permissão e pela hierarquia, como no servidor; ninguém age sobre si', () => {
    expect(labels(0, m('a', 2))).toEqual(['Tornar Oficial', 'Tornar Recrutador', 'Expulsar', 'Passar liderança']);
    expect(labels(1, m('a', 2))).toEqual(['Tornar Recrutador', 'Expulsar']);
    expect(labels(1, m('a', 1))).toEqual([]);
    expect(labels(1, m('a', 0))).toEqual([]);
    expect(labels(3, m('a', 2))).toEqual([]);
    expect(labels(null, m('a', 2))).toEqual([]);
    expect(labels(0, m('eu', 0))).toEqual([]);
    expect(memberMenu(ctx(0), 'eu', m('a', 2))[0]).toEqual({ action: 'SET_RANK', rankId: 1, label: 'Tornar Oficial' });
  });

  it('permissões, ranks editáveis e o que dá para conceder', () => {
    expect([can(ctx(0), 'TREASURY'), can(ctx(3), 'INVITE'), can(ctx(3), 'KICK'), can(ctx(null), 'INVITE'), can(ctx(9), 'INVITE')]).toEqual([true, true, false, false, false]);
    expect(editableRanks(ctx(1)).map((r) => r.name)).toEqual(['Recrutador', 'Membro']);
    expect(editableRanks(ctx(3))).toEqual([]);
    expect(editableRanks(ctx(null))).toEqual([]);
    expect(grantable(ctx(1))).toEqual(['INVITE', 'KICK', 'MANAGE_RANKS']);
    expect([rankName(RANKS, 3), rankName(RANKS, 9)]).toEqual(['Recrutador', '—']);
  });

  it('status e data de ingresso', () => {
    expect([memberStatus(m('a', 2)), memberStatus(m('a', 2, { busy: true })), memberStatus(m('a', 2, { isOnline: false, busy: true }))]).toEqual(['Online', 'Ocupado', 'Offline']);
    expect(joinedText(Date.UTC(2026, 11, 10))).toBe('10/12/2026');
  });
});
