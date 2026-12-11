import {
  WAR,
  applyTowerStrike,
  resolveWarWinner,
  validateTowerAttack,
  validateWarDeclaration,
  warStatusAt,
  type ClanWar,
  type WarDeclarationInput,
} from '../../src/domain/war';

const baseDecl = (): WarDeclarationInput => ({
  attackerClanId: 'k1',
  defenderClanId: 'k2',
  hasDiplomacyPerm: true,
  attackerArrears: 0,
  attackerTreasury: 60_000,
  alreadyAtWar: false,
  attackerInTruce: false,
  defenderInTruce: false,
});

const baseWar = (overrides: Partial<ClanWar> = {}): ClanWar => ({
  id: 'w1',
  attackerClanId: 'k1',
  defenderClanId: 'k2',
  declaredAt: 1000,
  startsAt: 1000 + WAR.warmupMs,
  endsAt: 1000 + WAR.warmupMs + WAR.durationMs,
  scoreAttacker: 0,
  scoreDefender: 0,
  status: 'WARMUP',
  winnerClanId: null,
  truceUntil: 0,
  ...overrides,
});

describe('war domain (spec 031; Manifesto IV 4.3)', () => {
  it('calcula estado da guerra por tempo (24h warmup, 7d ativa, encerrada)', () => {
    const w = baseWar();
    expect(warStatusAt(w, 1000)).toBe('WARMUP');
    expect(warStatusAt(w, w.startsAt - 1)).toBe('WARMUP');
    expect(warStatusAt(w, w.startsAt)).toBe('ACTIVE');
    expect(warStatusAt(w, w.endsAt - 1)).toBe('ACTIVE');
    expect(warStatusAt(w, w.endsAt)).toBe('ENDED');
    expect(warStatusAt({ ...w, status: 'ENDED' }, 1000)).toBe('ENDED');
  });

  it('valida declaração de guerra (50.000 moedas, permissão, atraso, trégua e duplicata)', () => {
    expect(validateWarDeclaration(baseDecl())).toEqual({ ok: true, cost: WAR.declareCost });
    expect(validateWarDeclaration({ ...baseDecl(), defenderClanId: 'k1' })).toEqual({ ok: false, reason: 'SAME_CLAN' });
    expect(validateWarDeclaration({ ...baseDecl(), hasDiplomacyPerm: false })).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(validateWarDeclaration({ ...baseDecl(), attackerArrears: 20 })).toEqual({ ok: false, reason: 'CLAN_IN_ARREARS' });
    expect(validateWarDeclaration({ ...baseDecl(), attackerTreasury: 49_999 })).toEqual({ ok: false, reason: 'NOT_ENOUGH_COINS' });
    expect(validateWarDeclaration({ ...baseDecl(), alreadyAtWar: true })).toEqual({ ok: false, reason: 'WAR_ALREADY_ACTIVE' });
    expect(validateWarDeclaration({ ...baseDecl(), attackerInTruce: true })).toEqual({ ok: false, reason: 'IN_TRUCE' });
    expect(validateWarDeclaration({ ...baseDecl(), defenderInTruce: true })).toEqual({ ok: false, reason: 'IN_TRUCE' });
  });

  it('valida ataque à Torre de Controle e aplica dano / destruição', () => {
    const w = baseWar();
    const activeAt = w.startsAt + 1000;
    expect(validateTowerAttack({
      attackerOnline: true,
      attackerLevel: 0,
      attackerPos: { q: 10, r: 0 },
      towerPos: { q: 11, r: 0 },
      attackerLastPvpAt: 0,
      now: activeAt,
      war: w,
    })).toEqual({ ok: true });

    // Durante warmup ainda não pode atacar
    expect(validateTowerAttack({
      attackerOnline: true,
      attackerLevel: 0,
      attackerPos: { q: 10, r: 0 },
      towerPos: { q: 11, r: 0 },
      attackerLastPvpAt: 0,
      now: w.startsAt - 10,
      war: w,
    })).toEqual({ ok: false, reason: 'NO_ACTIVE_WAR' });

    // Recarga de 2 s
    expect(validateTowerAttack({
      attackerOnline: true,
      attackerLevel: 0,
      attackerPos: { q: 10, r: 0 },
      towerPos: { q: 11, r: 0 },
      attackerLastPvpAt: activeAt - 1000,
      now: activeAt,
      war: w,
    })).toEqual({ ok: false, reason: 'PVP_COOLDOWN' });

    expect(applyTowerStrike(500, 21.7)).toEqual({ damage: 21, healthAfter: 479, destroyed: false });
    expect(applyTowerStrike(15, 21.7)).toEqual({ damage: 21, healthAfter: 0, destroyed: true });
  });

  it('resolve vencedor pelo maior valor de torres destruídas (empate sem perdedor)', () => {
    expect(resolveWarWinner(baseWar({ scoreAttacker: 2000, scoreDefender: 1000 }))).toEqual({ winnerClanId: 'k1', loserClanId: 'k2' });
    expect(resolveWarWinner(baseWar({ scoreAttacker: 1000, scoreDefender: 3000 }))).toEqual({ winnerClanId: 'k2', loserClanId: 'k1' });
    expect(resolveWarWinner(baseWar({ scoreAttacker: 1000, scoreDefender: 1000 }))).toEqual({ winnerClanId: null, loserClanId: null });
  });
});
