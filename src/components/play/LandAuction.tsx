'use client';
/** Leilão da terra em zona segura (spec 067): o maior lance, o menor aceito e o campo para cobrir. */
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { formatCoins } from '@/lib/game-client/costs';
import type { LandAuctionData } from '@/lib/game-client/protocol';

export interface AuctionActions {
  load(): Promise<LandAuctionData | null>;
  bid(amount: number): Promise<void>;
}

const until = (at: number) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function statusText(a: LandAuctionData): string {
  if (a.amount === null || a.endsAt === null) return `Zona segura: a terra vai a leilão por 24 h. Lance mínimo de ${formatCoins(a.minimum)} moedas.`;
  return `${a.leading ? 'Seu lance lidera' : 'Maior lance'}: ${formatCoins(a.amount)} moedas · até ${until(a.endsAt)}`;
}

export function LandAuction({ actions }: { actions: AuctionActions }) {
  const [auction, setAuction] = useState<LandAuctionData | null>(null);
  const [amount, setAmount] = useState(0);
  const { load } = actions;
  useEffect(() => {
    let live = true;
    void load().then((found) => {
      if (!live) return;
      setAuction(found);
      setAmount(found?.minimum ?? 0);
    });
    return () => { live = false; };
  }, [load]);
  if (!auction) return null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void actions.bid(amount);
  };
  return (
    <section aria-label="Leilão da terra" className="px-1.5 py-1 text-xs">
      <p className="text-muted-foreground">{statusText(auction)}</p>
      {auction.leading ? null : (
        <form aria-label="Dar lance" onSubmit={submit} className="mt-1 flex gap-1.5">
          <input type="number" aria-label="Valor do lance" min={auction.minimum} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="h-8 w-28 rounded-md border bg-background px-2 text-sm" />
          <Button type="submit" size="sm" disabled={!Number.isInteger(amount) || amount < auction.minimum}>Dar lance</Button>
        </form>
      )}
    </section>
  );
}
