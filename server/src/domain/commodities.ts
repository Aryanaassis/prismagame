/**
 * Commodities regionais e preço por escassez (spec 023; DEC-84, DEC-89):
 * cada bioma produz itens ligados às atividades centrais do jogo (armas, ferramentas, armaduras, poções e comidas).
 * O preço de um mercado local depende da distância até a fonte mais próxima, do volume recente e do imposto de importação.
 */
import { ceilMoney, floorMoney } from './money';
import type { EconomyRules } from './trade';
import { type Axial, hexDistance } from './hex';

export type CommodityCategory = 'WEAPONS' | 'ARMOR' | 'TOOLS' | 'POTIONS' | 'FOOD';

export interface CommodityDef {
  readonly id: string;
  readonly name: string;
  readonly category: CommodityCategory;
  /** Biomas onde esta commodity nasce (pelo menos 1). */
  readonly originBiomes: readonly string[];
  /** Preço-base em moedas antes da escassez local e do volume. */
  readonly basePrice: number;
  /** Raridade em (0, 1]: menor = mais rara. */
  readonly rarity: number;
}

export interface RegionalMarket {
  readonly id: string;
  readonly name: string;
  readonly at: Axial;
  /** Biomas presentes na província do mercado (commodities deles são locais). */
  readonly localBiomes: readonly string[];
  /** Imposto de importação em [0, 0.5] cobrado sobre itens importados (Q4, DEC-89). */
  readonly importTaxRate: number;
}

export interface CommodityQuote {
  readonly commodityId: string;
  readonly name: string;
  readonly category: CommodityCategory;
  readonly isLocal: boolean;
  readonly distance: number;
  /** Quanto o mercado paga ao comprar do jogador (antes da taxa geral de 5%). */
  readonly sellPrice: number;
  /** Quanto o mercado cobra ao vender ao jogador (antes da taxa geral de 5%). */
  readonly buyPrice: number;
  /** Imposto de importação incluído no preço de venda do mercado (0 para itens locais). */
  readonly importTax: number;
}

const LOCAL_FACTOR = 0.85;
const DISTANCE_DIVISOR = 40;
const MAX_DISTANCE_BONUS = 1.5;
const VOLUME_STEP = 0.015;
const SPREAD = 0.12;

/** Fator de escassez geográfica: 0,85 no bioma de origem; cresce com a distância até a fonte mais próxima. */
export function scarcityFactor(distance: number): number {
  if (distance <= 0) return LOCAL_FACTOR;
  return 1 + Math.min(MAX_DISTANCE_BONUS, distance / DISTANCE_DIVISOR);
}

/**
 * Fator de volume: `netVolume > 0` (muitas vendas ao mercado) derruba o preço; `netVolume < 0` (muitas compras) sobe.
 * Decai exponencialmente no tempo até voltar a 1.
 */
export function volumeFactor(netVolume: number): number {
  return Math.max(0.5, Math.min(2.0, 1 - netVolume * VOLUME_STEP));
}

/** Volume residual após `elapsedMs` (meia-vida de 1 hora por padrão). */
export function decayedVolume(netVolume: number, elapsedMs: number, halfLifeMs = 3_600_000): number {
  if (netVolume === 0 || elapsedMs <= 0) return netVolume;
  return netVolume * Math.pow(0.5, elapsedMs / halfLifeMs);
}

/** Menor distância em hexágonos entre `at` e qualquer mercado/fonte que tenha um dos biomas de origem (0 se local). */
export function distanceToOrigin(def: CommodityDef, market: RegionalMarket, allMarkets: readonly RegionalMarket[]): number {
  if (def.originBiomes.some((b) => market.localBiomes.includes(b))) return 0;
  let best = 50;
  for (const other of allMarkets) {
    if (other.id === market.id) continue;
    if (def.originBiomes.some((b) => other.localBiomes.includes(b))) {
      best = Math.min(best, hexDistance(market.at, other.at));
    }
  }
  return best;
}

/** Cotação de uma commodity num mercado: sempre `sellPrice < buyPrice` (sem laço degenerado no mesmo mercado). */
export function quoteCommodity(def: CommodityDef, market: RegionalMarket, distance: number, netVolume = 0): CommodityQuote {
  const isLocal = distance <= 0;
  const mid = Math.max(2, Math.round(def.basePrice * scarcityFactor(distance) * volumeFactor(netVolume)));
  const sellPrice = Math.max(1, floorMoney(mid * (1 - SPREAD)));
  const rawBuy = Math.max(sellPrice + 1, ceilMoney(mid * (1 + SPREAD)));
  const importTax = isLocal ? 0 : floorMoney(rawBuy * market.importTaxRate);
  return {
    commodityId: def.id,
    name: def.name,
    category: def.category,
    isLocal,
    distance: Math.max(0, distance),
    sellPrice,
    buyPrice: rawBuy + importTax,
    importTax,
  };
}

/** FR-002: valida referências de item e biomas de origem das commodities do conteúdo. */
export function commodityErrors(commodities: readonly CommodityDef[], items: ReadonlySet<string>, biomes: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const c of commodities) {
    if (seen.has(c.id)) errors.push(`commodity ${c.id}: id repetido`);
    seen.add(c.id);
    if (!items.has(c.id)) errors.push(`commodity ${c.id}: item inexistente`);
    if (c.originBiomes.length === 0) errors.push(`commodity ${c.id}: sem bioma de origem`);
    for (const b of c.originBiomes) if (!biomes.has(b)) errors.push(`commodity ${c.id}: bioma desconhecido ${b}`);
    if (!(Number.isInteger(c.basePrice) && c.basePrice > 0)) errors.push(`commodity ${c.id}: basePrice inválido`);
    if (!(c.rarity > 0 && c.rarity <= 1)) errors.push(`commodity ${c.id}: rarity fora de (0, 1]`);
  }
  return errors;
}

/** O volume cabe num contador do mundo: minuto da última troca × 4096 + volume em décimos (spec 061; DEC-142). */
const VOLUME_LIMIT = 100;
const VOLUME_SCALE = 10;
const VOLUME_SPAN = 4096;
const MINUTE_MS = 60_000;

export const volumeCounter = (merchantId: string, itemId: string): string => `vol:${merchantId}:${itemId}`;

export function packVolume(volume: number, now: number): number {
  const kept = Math.max(-VOLUME_LIMIT, Math.min(VOLUME_LIMIT, volume));
  return Math.floor(now / MINUTE_MS) * VOLUME_SPAN + Math.round(kept * VOLUME_SCALE) + VOLUME_SPAN / 2;
}

/** O volume de agora, já decaído; contador nunca gravado (0) é mercado parado. */
export function volumeAt(value: number, now: number): number {
  if (value <= 0) return 0;
  const volume = ((value % VOLUME_SPAN) - VOLUME_SPAN / 2) / VOLUME_SCALE;
  return decayedVolume(volume, now - Math.floor(value / VOLUME_SPAN) * MINUTE_MS);
}

const marketsOf = (economy: EconomyRules): RegionalMarket[] => economy.merchants.map((m) => ({ id: m.id, name: m.name, at: m.at, localBiomes: m.localBiomes ?? [], importTaxRate: m.importTaxRate ?? 0 }));

/** A cotação de uma commodity num mercador em função do volume; null se o item não é commodity. */
export function quoter(economy: EconomyRules, merchantId: string, itemId: string): ((volume: number) => CommodityQuote) | null {
  const def = economy.commodities?.find((d) => d.id === itemId);
  const markets = marketsOf(economy);
  const market = markets.find((m) => m.id === merchantId);
  if (!def || !market) return null;
  const distance = distanceToOrigin(def, market, markets);
  return (volume) => quoteCommodity(def, market, distance, volume);
}

/** Preço de um lote, unidade a unidade, e o volume que fica: vender baixa o preço da próxima; comprar sobe (FR-001). */
export function lotPrice(quote: (volume: number) => CommodityQuote, side: 'sell' | 'buy', quantity: number, volume: number): { readonly gross: number; readonly volume: number } {
  const step = side === 'sell' ? 1 : -1;
  let gross = 0;
  for (let i = 0; i < quantity; i++) {
    const unit = quote(volume + i * step);
    gross += side === 'sell' ? unit.sellPrice : unit.buyPrice;
  }
  return { gross, volume: volume + quantity * step };
}

/**
 * O mercado regional de verdade (spec 023 FR-004; DEC-131): o preço que cada mercador cobra e paga por uma commodity é
 * a cotação dele (escassez pela distância até a origem e imposto de importação). Antes, a troca usava o preço fixo do
 * conteúdo e a cotação só aparecia numa consulta que o jogo não mostrava. Aqui o volume é 0: é o preço de mercado parado,
 * o do catálogo; a troca e a consulta somam o volume de agora (spec 061).
 */
export function regionalEconomy(economy: EconomyRules): EconomyRules {
  const defs = new Map((economy.commodities ?? []).map((d) => [d.id, d]));
  if (defs.size === 0) return economy;
  const markets = marketsOf(economy);
  const quote = (market: RegionalMarket, itemId: string): CommodityQuote | null => {
    const def = defs.get(itemId);
    return def ? quoteCommodity(def, market, distanceToOrigin(def, market, markets), 0) : null;
  };
  return {
    ...economy,
    merchants: economy.merchants.map((m, i) => ({
      ...m,
      buys: m.buys.map((b) => ({ ...b, price: quote(markets[i]!, b.itemId)?.sellPrice ?? b.price })),
      sells: m.sells.map((s) => ({ ...s, price: quote(markets[i]!, s.itemId)?.buyPrice ?? s.price })),
    })),
  };
}
