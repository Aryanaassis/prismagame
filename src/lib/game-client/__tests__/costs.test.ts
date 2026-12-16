import { formatCoins, gameCost, setGameCosts } from '../costs';

describe('custos vindos do catálogo (DEC-132)', () => {
  afterEach(() => setGameCosts(undefined));

  it('sem catálogo, os valores de reserva; com catálogo, os do servidor', () => {
    expect(gameCost('landClaim')).toBe(200);
    setGameCosts({ landClaim: 350, warDeclare: 70_000 });
    expect(gameCost('landClaim')).toBe(350);
    expect(gameCost('warDeclare')).toBe(70_000);
    expect(gameCost('controlTower')).toBe(500);
  });

  it('formata em pt-BR', () => {
    expect(formatCoins(50_000)).toBe('50.000');
  });
});
