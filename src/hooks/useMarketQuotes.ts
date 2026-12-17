'use client';
import { useEffect, useState } from 'react';
import type { MarketQuotesData } from '@/lib/game-client/protocol';

/**
 * Cotação viva do Relicário ao lado (spec 061 FR-003): lida ao abrir o menu e de novo quando o saldo muda (uma troca
 * mexe no preço). Longe dele, nada se pergunta: o servidor recusaria, porque o preço só se sabe estando lá (spec 023).
 */
export function useMarketQuotes(load: (merchantId: string) => Promise<MarketQuotesData | null>, merchantId: string | null, coins: number | undefined): MarketQuotesData | null {
  const [quotes, setQuotes] = useState<MarketQuotesData | null>(null);
  useEffect(() => {
    if (!merchantId) return setQuotes(null);
    let live = true;
    void load(merchantId).then((q) => { if (live) setQuotes(q); });
    return () => { live = false; };
    // `load` é recriado a cada renderização da sessão; o que muda o preço é o mercador e a troca
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchantId, coins]);
  return quotes?.merchantId === merchantId ? quotes : null;
}
