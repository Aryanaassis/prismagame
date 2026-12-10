import { type ClanAction, type ClanRank, clanIdentity, clanText, leaveOutcome, mayAct } from '../../src/domain/clan';

const RANKS: readonly ClanRank[] = ['LEADER', 'OFFICER', 'MEMBER'];

describe('clãs (spec 021)', () => {
  it('nome com as regras do nome de personagem; tag em maiúsculas, 2 a 5 de A–Z e 0–9', () => {
    expect(clanIdentity('  Guardiões da Orla ', ' orla ')).toEqual({ name: 'Guardiões da Orla', nameKey: 'guardiões da orla', nameSkeleton: 'guardiões da orla', tag: 'ORLA' });
    expect(clanIdentity('GD', 'ORLA')).toBe('INVALID_NAME');
    expect(clanIdentity('Guardiões1', 'ORLA')).toBe('INVALID_NAME');
    expect(clanIdentity('Guardiões', 'O')).toBe('INVALID_TAG');
    expect(clanIdentity('Guardiões', 'ORLAS1')).toBe('INVALID_TAG');
    expect(clanIdentity('Guardiões', 'OR-L')).toBe('INVALID_TAG');
    expect(clanIdentity('Guardiões', 'ÓRLA')).toBe('INVALID_TAG');
    expect(clanIdentity('Guardiões', 'r2d2')).toMatchObject({ tag: 'R2D2' });
  });

  it('texto livre aparado, até o máximo; vazio apaga', () => {
    expect(clanText('  oi  ', 5)).toBe('oi');
    expect(clanText('', 5)).toBe('');
    expect(clanText('123456', 5)).toBeNull();
  });

  it('SC-002: a tabela de permissões inteira (ação × rank do autor × rank do alvo)', () => {
    // [ação, autor, alvo] permitidos; todo o resto é recusado
    const allowed = new Set([
      'INVITE:LEADER:-', 'INVITE:OFFICER:-', 'EDIT_MOTD:LEADER:-', 'EDIT_MOTD:OFFICER:-', 'EDIT_DESCRIPTION:LEADER:-',
      'KICK:LEADER:OFFICER', 'KICK:LEADER:MEMBER', 'KICK:OFFICER:MEMBER',
      'PROMOTE:LEADER:MEMBER', 'DEMOTE:LEADER:OFFICER',
      'TRANSFER:LEADER:OFFICER', 'TRANSFER:LEADER:MEMBER',
    ]);
    const solo: ClanAction[] = ['INVITE', 'EDIT_MOTD', 'EDIT_DESCRIPTION'];
    const onMember: ClanAction[] = ['KICK', 'PROMOTE', 'DEMOTE', 'TRANSFER'];
    for (const actor of RANKS) {
      for (const action of solo) expect([action, actor, mayAct(action, actor)]).toEqual([action, actor, allowed.has(`${action}:${actor}:-`)]);
      for (const action of onMember) {
        expect([action, actor, 'sem alvo', mayAct(action, actor)]).toEqual([action, actor, 'sem alvo', false]);
        for (const target of RANKS) expect([action, actor, target, mayAct(action, actor, target)]).toEqual([action, actor, target, allowed.has(`${action}:${actor}:${target}`)]);
      }
    }
  });

  it('sair: o último desfaz; o Líder com outros passa a liderança antes', () => {
    expect(leaveOutcome('LEADER', 1)).toBe('DISSOLVE');
    expect(leaveOutcome('LEADER', 2)).toBe('LEADER_MUST_TRANSFER');
    expect(leaveOutcome('OFFICER', 2)).toBe('LEAVE');
    expect(leaveOutcome('MEMBER', 5)).toBe('LEAVE');
  });
});
