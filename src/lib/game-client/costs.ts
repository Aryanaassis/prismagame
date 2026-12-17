/**
 * Custos que o servidor cobra (DEC-132): vêm do catálogo, para o texto do botão nunca divergir do que é cobrado. Os
 * valores daqui só valem até o catálogo chegar (ou com um servidor anterior que não os mande).
 */
export interface GameCosts {
  readonly landClaim: number;
  /** Base do imposto semanal da terra (Manifesto IV 3.2). */
  readonly landTax: number;
  readonly controlTower: number;
  readonly cityFound: number;
  readonly mayorFee: number;
  readonly warDeclare: number;
  readonly clanFound: number;
}

const FALLBACK: GameCosts = { landClaim: 200, landTax: 50, controlTower: 500, cityFound: 10_000, mayorFee: 10_000, warDeclare: 50_000, clanFound: 100 };
let current: GameCosts = FALLBACK;

export function setGameCosts(costs: Partial<GameCosts> | undefined): void {
  current = { ...FALLBACK, ...(costs ?? {}) };
}

export function gameCost(key: keyof GameCosts): number {
  return current[key];
}

/** "10.000" */
export const formatCoins = (n: number): string => n.toLocaleString('pt-BR');
