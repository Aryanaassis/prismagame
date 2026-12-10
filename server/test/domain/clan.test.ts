import {
  ALL_PERMISSIONS,
  CLAN_PERMISSIONS,
  type ClanRanks,
  DEFAULT_RANKS,
  FOUNDER_RANK,
  bitsOf,
  clanIdentity,
  clanText,
  hasPermission,
  leaveOutcome,
  mayManage,
  permsOf,
  planRanks,
  rankPosition,
} from '../../src/domain/clan';

describe('clãs (specs 021 e 022)', () => {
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

  it('o Fundador tem tudo; o rank que não existe não tem nada e fica abaixo de todos', () => {
    expect(permsOf(DEFAULT_RANKS, FOUNDER_RANK)).toBe(ALL_PERMISSIONS);
    expect(permsOf({ ...DEFAULT_RANKS, ranks: [{ id: 0, name: 'Líder', perms: 0 }] }, FOUNDER_RANK)).toBe(ALL_PERMISSIONS);
    expect(permsOf(DEFAULT_RANKS, 99)).toBe(0);
    expect(rankPosition(DEFAULT_RANKS, 99)).toBe(3);
    expect([hasPermission(DEFAULT_RANKS, 1, 'KICK'), hasPermission(DEFAULT_RANKS, 1, 'EDIT_TEXTS'), hasPermission(DEFAULT_RANKS, 2, 'INVITE')]).toEqual([true, false, false]);
    expect(bitsOf(...CLAN_PERMISSIONS)).toBe(ALL_PERMISSIONS);
  });

  it('spec 022 SC-002: cada permissão × autor acima, igual e abaixo do alvo', () => {
    // A (posição 1) e B (posição 2) têm só a permissão em teste; C (3) e D (4) não têm nada
    for (const p of ['KICK', 'MANAGE_RANKS'] as const) {
      const r: ClanRanks = { ranks: [{ id: 0, name: 'L', perms: ALL_PERMISSIONS }, { id: 1, name: 'A', perms: bitsOf(p) }, { id: 2, name: 'B', perms: bitsOf(p) }, { id: 3, name: 'C', perms: 0 }, { id: 4, name: 'D', perms: 0 }], defaultRank: 4 };
      const action = p === 'KICK' ? 'KICK' : 'SET_RANK';
      const may = (actor: number, target: number) => mayManage(r, actor, action, target, action === 'SET_RANK' ? (target === 4 ? 3 : 4) : null);
      expect([p, 'acima', may(1, 2), may(1, 3), may(2, 3)]).toEqual([p, 'acima', true, true, true]);
      expect([p, 'igual', may(1, 1), may(2, 2)]).toEqual([p, 'igual', false, false]);
      expect([p, 'abaixo', may(2, 1), may(3, 1), may(1, 0)]).toEqual([p, 'abaixo', false, false, false]);
      expect([p, 'sem permissão', may(3, 4)]).toEqual([p, 'sem permissão', false]);
      expect([p, 'Fundador', may(0, 1), may(0, 4)]).toEqual([p, 'Fundador', true, true]);
    }
    const r = DEFAULT_RANKS;
    // dar rank: nunca o do Fundador, nunca o próprio nível ou acima, nunca o mesmo, nunca um que não existe
    expect([mayManage(r, 0, 'SET_RANK', 2, 1), mayManage(r, 0, 'SET_RANK', 2, 0), mayManage(r, 0, 'SET_RANK', 2, 2), mayManage(r, 0, 'SET_RANK', 2, 7), mayManage(r, 0, 'SET_RANK', 2)]).toEqual([true, false, false, false, false]);
    const officerManages: ClanRanks = { ...r, ranks: r.ranks.map((x) => (x.id === 1 ? { ...x, perms: bitsOf('MANAGE_RANKS') } : x)) };
    expect(mayManage(officerManages, 1, 'SET_RANK', 2, 1)).toBe(false);
    expect([mayManage(r, 0, 'TRANSFER', 1), mayManage(r, 0, 'TRANSFER', 0), mayManage(r, 1, 'TRANSFER', 2)]).toEqual([true, false, false]);
  });

  it('editar ranks: só abaixo do seu, sem dar o que não tem, sem passar de 10, o padrão fica; apagados vão para o padrão', () => {
    const r = DEFAULT_RANKS;
    const plan = planRanks(r, 0, [{ id: 1, name: ' Capitão ', perms: bitsOf('KICK') }, { name: 'Recrutador', perms: bitsOf('ACCEPT_APPLICATIONS') }, { id: 2, name: 'Membro', perms: 0 }]);
    expect(plan).toEqual({
      ranks: { ranks: [r.ranks[0], { id: 1, name: 'Capitão', perms: bitsOf('KICK') }, { id: 3, name: 'Recrutador', perms: bitsOf('ACCEPT_APPLICATIONS') }, { id: 2, name: 'Membro', perms: 0 }], defaultRank: 2 },
      removed: [],
    });
    expect(planRanks(r, 0, [{ id: 2, name: 'Membro', perms: 0 }])).toMatchObject({ removed: [1] });
    expect(planRanks(r, 1, [{ id: 2, name: 'Membro', perms: 0 }])).toBe('NOT_ALLOWED');
    const officer: ClanRanks = { ...r, ranks: r.ranks.map((x) => (x.id === 1 ? { ...x, perms: bitsOf('MANAGE_RANKS', 'KICK') } : x)) };
    expect(planRanks(officer, 1, [{ id: 2, name: 'Membro', perms: bitsOf('KICK') }])).toMatchObject({ removed: [] });
    expect(planRanks(officer, 1, [{ id: 2, name: 'Membro', perms: bitsOf('INVITE') }])).toBe('INVALID_RANKS');
    expect(planRanks(officer, 1, [{ id: 1, name: 'Oficial', perms: 0 }, { id: 2, name: 'Membro', perms: 0 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 1, name: 'Oficial', perms: 0 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: 'Líder', perms: 0 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: '   ', perms: 0 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: 'x'.repeat(31), perms: 0 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: 'Membro', perms: -1 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: 'Membro', perms: 0.5 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: 'Membro', perms: 0 }, { id: 2, name: 'Outro', perms: 0 }])).toBe('INVALID_RANKS');
    expect(planRanks(r, 0, Array.from({ length: 10 }, (_, i) => ({ name: `R${i}`, perms: 0 })))).toBe('TOO_MANY_RANKS');
    expect(planRanks(r, 0, [{ id: 2, name: 'Membro', perms: 0 }, ...Array.from({ length: 8 }, (_, i) => ({ name: `R${i}`, perms: 0 }))])).toMatchObject({ removed: [1] });
  });

  it('sair: o último desfaz; o Fundador com outros passa a liderança antes', () => {
    expect(leaveOutcome(FOUNDER_RANK, 1)).toBe('DISSOLVE');
    expect(leaveOutcome(FOUNDER_RANK, 2)).toBe('LEADER_MUST_TRANSFER');
    expect(leaveOutcome(1, 2)).toBe('LEAVE');
    expect(leaveOutcome(2, 5)).toBe('LEAVE');
  });
});
