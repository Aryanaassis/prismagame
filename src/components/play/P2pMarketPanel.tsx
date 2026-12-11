'use client';
/** Mercado entre Jogadores local por cidade (spec 036; spec 033): ordens abertas, comprar, cancelar e vender. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { CityData, MarketOrderData, Quality } from '@/lib/game-client/protocol';

export interface SellOrderInput { itemId: string; quality: Quality; quantity: number; unitPrice: number }

export interface P2pMarketPanelProps {
  me: string;
  loadCities(): Promise<readonly CityData[] | null>;
  loadOrders(cityId: string): Promise<readonly MarketOrderData[] | null>;
  post(cityId: string, order: SellOrderInput): Promise<void>;
  buy(cityId: string, orderId: string, quantity: number): Promise<void>;
  cancel(cityId: string, orderId: string): Promise<void>;
}

const inputClass = 'h-8 min-w-0 rounded-md border bg-background px-2 text-sm';

function OrderRow({ order, mine, onBuy, onCancel }: { order: MarketOrderData; mine: boolean; onBuy(): void; onCancel(): void }) {
  return (
    <li className="flex items-center gap-2 rounded border px-2 py-1 text-sm">
      <span className="flex-1 truncate">{`${order.itemId} (${order.quality}) · ${order.remaining} × ${order.unitPrice}`}</span>
      {mine ? <Button size="sm" variant="ghost" onClick={onCancel}>Cancelar</Button> : <Button size="sm" onClick={onBuy}>Comprar</Button>}
    </li>
  );
}

function SellForm({ onPost }: { onPost(order: SellOrderInput): Promise<void> }) {
  const [itemId, setItemId] = useState('');
  const [quality, setQuality] = useState<Quality>('COMMON');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(1);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void onPost({ itemId: itemId.trim(), quality, quantity, unitPrice }).then(() => setItemId(''));
  };
  return (
    <form aria-label="Nova ordem de venda" onSubmit={submit} className="flex flex-wrap gap-1.5">
      <input aria-label="Item" placeholder="Item" value={itemId} onChange={(e) => setItemId(e.target.value)} className={`${inputClass} w-24 flex-1`} />
      <select aria-label="Qualidade" value={quality} onChange={(e) => setQuality(e.target.value as Quality)} className={inputClass}>
        <option value="COMMON">Comum</option>
        <option value="EXCELLENT">Excelente</option>
        <option value="MASTERWORK">Obra-prima</option>
      </select>
      <input type="number" min={1} aria-label="Quantidade" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className={`${inputClass} w-16`} />
      <input type="number" min={1} aria-label="Preço unitário" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} className={`${inputClass} w-20`} />
      <Button type="submit" size="sm" disabled={itemId.trim() === ''}>Vender</Button>
    </form>
  );
}

export function P2pMarketPanel(props: P2pMarketPanelProps) {
  const { me, loadCities, loadOrders } = props;
  const [cities, setCities] = useState<readonly CityData[]>([]);
  const [cityId, setCityId] = useState('');
  const [orders, setOrders] = useState<readonly MarketOrderData[]>([]);
  useEffect(() => { void loadCities().then((list) => { setCities(list ?? []); setCityId((cur) => cur || list?.[0]?.id || ''); }); }, [loadCities]);
  const reload = useCallback(async () => setOrders(cityId ? ((await loadOrders(cityId)) ?? []) : []), [cityId, loadOrders]);
  useEffect(() => { void reload(); }, [reload]);
  const after = (p: Promise<void>) => void p.then(reload);
  return (
    <section aria-label="Mercado entre jogadores" className="flex min-h-0 flex-1 flex-col gap-2">
      <select aria-label="Cidade do mercado" value={cityId} onChange={(e) => setCityId(e.target.value)} className={inputClass}>
        {cities.length === 0 ? <option value="">Nenhuma cidade</option> : cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <ul aria-label="Ordens abertas" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {orders.length === 0 ? <li className="text-xs text-muted-foreground">Nenhuma ordem aberta.</li> : orders.map((o) => (
          <OrderRow key={o.id} order={o} mine={o.sellerId === me} onBuy={() => after(props.buy(cityId, o.id, o.remaining))} onCancel={() => after(props.cancel(cityId, o.id))} />
        ))}
      </ul>
      {cityId ? <SellForm onPost={(order) => props.post(cityId, order).then(reload)} /> : null}
    </section>
  );
}
