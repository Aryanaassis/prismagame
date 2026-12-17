'use client';
/** Mercado entre Jogadores local por cidade (spec 036; spec 033): ordens abertas, comprar, cancelar e vender. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { hexDistance } from '@/lib/game-client/hex-layout';
import type { Axial, Catalog, CityData, MarketOrderData, Quality } from '@/lib/game-client/protocol';
import { QUALITY_RING } from '@/lib/game-client/item-art';
import { stackKeyOf, type GridItem } from '@/lib/game-client/item-grid';
import { ItemButton } from './ItemGrid';
import { ItemIcon } from './ItemIcon';

export interface SellOrderInput { itemId: string; quality: Quality; quantity: number; unitPrice: number }

export interface P2pMarketPanelProps {
  me: string;
  loadCities(): Promise<readonly CityData[] | null>;
  loadOrders(cityId: string): Promise<readonly MarketOrderData[] | null>;
  post(cityId: string, order: SellOrderInput): Promise<void>;
  buy(cityId: string, orderId: string, quantity: number): Promise<void>;
  cancel(cityId: string, orderId: string): Promise<void>;
  /** QoL (spec 039 FR-004): nomes amigáveis e itens do inventário para escolher sem digitar ID cru. */
  catalog?: Catalog | null;
  inventory?: Readonly<Record<string, number>>;
  /** As pilhas com qualidade, para escolher pelo desenho (spec 075). */
  stacks?: readonly GridItem[];
  /** Onde o personagem está: o mercado é local, só se vê e negocia dentro da cidade (DEC-84). Sem ela, o servidor decide. */
  at?: { readonly position: Axial; readonly level: number };
}

/** Dentro do raio da cidade, na superfície (a mesma regra do servidor). */
export const insideCity = (city: CityData, at: { readonly position: Axial; readonly level: number }): boolean => at.level === 0 && hexDistance(at.position, city.center) <= city.radius;

const inputClass = 'h-8 min-w-0 rounded-md border bg-background px-2 text-sm';

const QUALITY_SUFFIX: Readonly<Record<Quality, string>> = { COMMON: '', EXCELLENT: ' (excelente)', MASTERWORK: ' (obra-prima)' };

const labelOf = (catalog: Catalog | null | undefined, id: string) => catalog?.items.find((i) => i.id === id)?.name ?? id;

function OrderRow({ order, label, mine, onBuy, onCancel }: { order: MarketOrderData; label: string; mine: boolean; onBuy(): void; onCancel(): void }) {
  return (
    <li className="flex items-center gap-2 rounded border px-2 py-1 text-sm">
      <ItemIcon itemId={order.itemId} className={`h-7 w-7 shrink-0 rounded-sm bg-[#17110c] p-0.5 ring-1 ring-inset ${QUALITY_RING[order.quality] ?? ''}`} />
      <span className="flex-1 truncate">{`${label}${QUALITY_SUFFIX[order.quality]} · ${order.remaining} × ${order.unitPrice}`}</span>
      {mine ? <Button size="sm" variant="ghost" onClick={onCancel}>Cancelar</Button> : <Button size="sm" onClick={onBuy}>Comprar</Button>}
    </li>
  );
}

/** O que vender, escolhido pelo desenho (spec 075): cada pilha com a qualidade dela. */
function ItemPicker({ stacks, catalog, chosen, onChoose }: { stacks: readonly GridItem[]; catalog?: Catalog | null; chosen: string; onChoose(item: GridItem): void }) {
  return (
    <ul aria-label="Item" className="flex w-full flex-wrap gap-1">
      {stacks.map((s) => (
        <li key={s.key} className="h-10 w-10">
          <ItemButton item={s} name={labelOf(catalog, s.itemId)} selected={chosen === s.key} className="h-full w-full" onSelect={() => onChoose(s)} onQuick={() => onChoose(s)} />
        </li>
      ))}
    </ul>
  );
}

function SellForm({ onPost, catalog, inventory, stacks = [] }: { onPost(order: SellOrderInput): Promise<void>; catalog?: Catalog | null; inventory?: Readonly<Record<string, number>>; stacks?: readonly GridItem[] }) {
  const owned = Object.entries(inventory ?? {}).filter(([, n]) => n > 0);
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
      {stacks.length > 0 ? (
        <ItemPicker stacks={stacks} catalog={catalog} chosen={stackKeyOf({ itemId, quality })} onChoose={(s) => { setItemId(s.itemId); setQuality(s.quality); setQuantity(s.quantity); }} />
      ) : owned.length > 0 ? (
        <select aria-label="Item" value={itemId} onChange={(e) => setItemId(e.target.value)} className={`${inputClass} w-28 flex-1`}>
          <option value="">Escolher item…</option>
          {owned.map(([id, n]) => <option key={id} value={id}>{`${labelOf(catalog, id)} (${n})`}</option>)}
        </select>
      ) : (
        <input aria-label="Item" placeholder="Item" value={itemId} onChange={(e) => setItemId(e.target.value)} className={`${inputClass} w-24 flex-1`} />
      )}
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

function filterOrders(orders: readonly MarketOrderData[], filter: string, catalog?: Catalog | null): readonly MarketOrderData[] {
  const query = filter.trim().toLowerCase();
  if (!query) return orders;
  return orders.filter((o) => labelOf(catalog, o.itemId).toLowerCase().includes(query) || o.itemId.toLowerCase().includes(query));
}

const isAway = (city: CityData | undefined, at: P2pMarketPanelProps['at']): boolean => Boolean(city && at && !insideCity(city, at));

function startingCity(cities: readonly CityData[], at: P2pMarketPanelProps['at']): string {
  const here = at ? cities.find((c) => insideCity(c, at)) : undefined;
  return (here ?? cities[0])?.id ?? '';
}

/** A cidade do mercado (a de onde se está, se houver) e as ordens dela; de fora da cidade, nada se pede ao servidor. */
function useMarket({ loadCities, loadOrders, at }: Pick<P2pMarketPanelProps, 'loadCities' | 'loadOrders' | 'at'>) {
  const [cities, setCities] = useState<readonly CityData[]>([]);
  const [cityId, setCityId] = useState('');
  const [orders, setOrders] = useState<readonly MarketOrderData[]>([]);
  useEffect(() => {
    void loadCities().then((list) => {
      setCities(list ?? []);
      setCityId((cur) => cur || startingCity(list ?? [], at));
    });
    // a cidade de onde se está só escolhe a inicial: andar não recarrega a lista
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadCities]);
  const city = cities.find((c) => c.id === cityId);
  const away = isAway(city, at);
  const reload = useCallback(async () => {
    const list = cityId && !away ? await loadOrders(cityId) : null;
    setOrders(list ?? []);
  }, [away, cityId, loadOrders]);
  useEffect(() => { void reload(); }, [reload]);
  return { cities, city, cityId, setCityId, away, orders, reload };
}

export function P2pMarketPanel(props: P2pMarketPanelProps) {
  const { catalog } = props;
  const { cities, city, cityId, setCityId, away, orders, reload } = useMarket(props);
  const [filter, setFilter] = useState('');
  return (
    <section aria-label="Mercado entre jogadores" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex gap-1.5">
        <select aria-label="Cidade do mercado" value={cityId} onChange={(e) => setCityId(e.target.value)} className={`${inputClass} flex-1`}>
          {cities.length === 0 ? <option value="">Nenhuma cidade</option> : cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input aria-label="Filtrar ordens" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} className={`${inputClass} w-28`} />
      </div>
      {away && city ? (
        <p className="text-xs text-muted-foreground">{`O mercado é local: vá até ${city.name} (centro ${city.center.q}, ${city.center.r}) para ver as ordens e negociar.`}</p>
      ) : (
        <OrderList {...props} cityId={cityId} orders={filterOrders(orders, filter, catalog)} after={(p) => void p.then(reload)} />
      )}
      {city && !away ? <p className="text-xs text-muted-foreground">{`Quem vende paga ${city.marketTaxPct}% à cidade${city.importTaxPct ? ` e mais ${city.importTaxPct}% se a commodity vier de outra região` : ''}.`}</p> : null}
      {city && !away ? <SellForm onPost={(order) => props.post(cityId, order).then(reload)} catalog={catalog} inventory={props.inventory} stacks={props.stacks} /> : null}
    </section>
  );
}

function OrderList({ me, cityId, orders, catalog, buy, cancel, after }: Pick<P2pMarketPanelProps, 'me' | 'catalog' | 'buy' | 'cancel'> & { cityId: string; orders: readonly MarketOrderData[]; after(p: Promise<void>): void }) {
  return (
    <ul aria-label="Ordens abertas" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
      {orders.length === 0 ? <li className="text-xs text-muted-foreground">Nenhuma ordem aberta.</li> : orders.map((o) => (
        <OrderRow key={o.id} order={o} label={labelOf(catalog, o.itemId)} mine={o.sellerId === me} onBuy={() => after(buy(cityId, o.id, o.remaining))} onCancel={() => after(cancel(cityId, o.id))} />
      ))}
    </ul>
  );
}
