'use client';
/**
 * Janelas de itens lado a lado (spec 075 FR-005): baú, porão do barco e mercador à esquerda, o inventário à direita.
 * Arrasta-se de uma grade para a outra; clique direito leva a pilha; Shift leva uma unidade. O servidor decide tudo.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BoxActions, BoxContents } from '@/lib/game-client/box';
import { itemName } from '@/lib/game-client/inventory-view';
import { stackKeyOf, stacksOf, type GridItem } from '@/lib/game-client/item-grid';
import type { Catalog, CharacterState, TradeRequest } from '@/lib/game-client/protocol';
import type { MerchantOption, TradeLine } from '@/lib/game-client/trade-view';
import { formatKg } from '@/lib/game-client/view-model';
import { ItemDetail, ItemTip, useItemTip } from './ItemDetail';
import { ContractsPanel, type ContractsPanelProps } from './ContractsPanel';
import { DragGhost, ItemGrid, useGridCols, useGridLayout, useItemDrag, type Drag, type Drop } from './ItemGrid';

/** Moldura da janela: no desktop, flutua no meio; no celular, ocupa a tela. Fecha com Esc, com o X ou clicando fora. */
function ItemWindow({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-1.5" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-label={title} className="flex max-h-full flex-col gap-2 overflow-y-auto rounded-lg border-2 border-amber-700/70 bg-[#1b1612] p-3 shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-4">
          <h2 className="font-headline text-lg font-bold tracking-wide text-amber-100">{title}</h2>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Fechar janela" onClick={onClose}><X className="h-4 w-4" aria-hidden="true" /></Button>
        </header>
        {children}
      </section>
    </div>
  );
}

type Side = 'box' | 'inv';

interface SideProps {
  readonly label: string;
  readonly title: string;
  readonly note: string;
  readonly owner: string;
  readonly items: readonly GridItem[];
  readonly rows: number;
  readonly badgeOf?: (item: GridItem) => string | null;
  readonly dimOf?: (item: GridItem) => boolean;
}

interface TwoGridsProps {
  readonly catalog: Catalog;
  readonly box: SideProps;
  readonly inv: SideProps;
  /** Levar do lado em que está para o outro; `one`, só uma unidade. */
  carry(side: Side, item: GridItem, one: boolean): void;
  hintOf(side: Side, item: GridItem): string | null;
  /** Os botões do item escolhido (o caminho do toque e do teclado). */
  actions(side: Side, item: GridItem): ReactNode;
}

function TwoGrids(props: TwoGridsProps) {
  const { catalog, box, inv, carry, hintOf, actions } = props;
  const cols = useGridCols();
  const layouts = { box: useGridLayout(box.owner, box.items, cols), inv: useGridLayout(inv.owner, inv.items, cols) };
  const [chosen, setChosen] = useState<{ side: Side; key: string } | null>(null);
  const tip = useItemTip();
  const [tipSide, setTipSide] = useState<Side>('inv');
  const drag = useItemDrag((d: Drag, to: Drop) => {
    const from = d.from as Side;
    if (to.zone === 'slot') return;
    if (to.zone === from) return layouts[from].move(d.item.key, to.cell);
    carry(from, d.item, false);
  });
  const name = (id: string) => itemName(id, catalog);
  const sides = { box, inv };
  const current = chosen ? sides[chosen.side].items.find((i) => i.key === chosen.key) : undefined;
  const pane = (side: Side) => (
    <div className="flex min-h-0 flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs"><h3 className="font-headline font-bold tracking-wide">{sides[side].title}</h3><span className="tabular-nums text-muted-foreground">{sides[side].note}</span></div>
      <ItemGrid label={sides[side].label} zone={side} placed={layouts[side].placed} cols={cols} minRows={sides[side].rows} selected={chosen?.side === side ? chosen.key : null} drag={drag} nameOf={name}
        badgeOf={sides[side].badgeOf} dimOf={sides[side].dimOf} onSelect={(key) => setChosen({ side, key })} onQuick={(item) => { tip.hover(null); carry(side, item, false); }} onTake={(item, one) => carry(side, item, one)}
        onHover={(item, e) => { setTipSide(side); tip.hover(item, e); }} />
    </div>
  );
  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 lg:flex-row lg:items-start">{pane('box')}{pane('inv')}</div>
      {current && chosen ? <ItemDetail item={current} catalog={catalog}>{actions(chosen.side, current)}</ItemDetail> : <p className="shrink-0 text-xs text-muted-foreground">Arraste de um lado para o outro. Clique direito leva tudo; Shift+clique leva um.</p>}
      <ItemTip tip={drag.drag ? null : tip.tip} catalog={catalog} hint={(item) => hintOf(tipSide, item)} />
      <DragGhost drag={drag.drag} />
    </>
  );
}

const burden = (c: CharacterState) => `${formatKg(c.inventoryWeightCurrent)} / ${formatKg(c.inventoryWeightMax)}`;

interface BoxWindowProps {
  /** "Baú", "Porão". */
  readonly title: string;
  /** Dono da arrumação guardada neste aparelho. */
  readonly owner: string;
  readonly box: BoxActions;
  readonly character: CharacterState;
  readonly catalog: Catalog;
  onClose(): void;
}

/** Baú (spec 053) ou porão do barco (spec 070): depois de cada ação, relê o que há dentro. */
export function BoxWindow(props: BoxWindowProps) {
  const { title, owner, box, character, catalog, onClose } = props;
  const [contents, setContents] = useState<BoxContents | 'failed' | null>(null);
  const reload = async () => setContents((await box.load()) ?? 'failed');
  // `box` é recriado a cada renderização; o que muda o baú é o lugar
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void reload(); }, [owner]);
  const inside = useMemo(() => (contents && contents !== 'failed' ? contents.items.map((s) => ({ ...s, key: stackKeyOf(s) })) : []), [contents]);
  const carried = useMemo(() => stacksOf(character), [character]);
  const carry = (side: Side, { itemId, quality, quantity }: GridItem, one: boolean) => {
    const stack = { itemId, quality, quantity: one ? 1 : quantity };
    void (side === 'box' ? box.withdraw(stack) : box.deposit(stack)).then(reload);
  };
  const verb = (side: Side) => (side === 'box' ? 'Retirar' : 'Guardar');
  if (contents === null) return null;
  if (contents === 'failed') return <ItemWindow title={title} onClose={onClose}><p className="text-sm text-muted-foreground">Não foi possível abrir.</p></ItemWindow>;
  return (
    <ItemWindow title={title} onClose={onClose}>
      <TwoGrids
        catalog={catalog}
        box={{ label: `No ${title.toLowerCase()}`, title, note: `${formatKg(contents.usedGrams)} / ${formatKg(contents.capacityGrams)}`, owner, items: inside, rows: 6 }}
        inv={{ label: 'No inventário', title: 'Inventário', note: burden(character), owner: character.id, items: carried, rows: 6 }}
        carry={carry}
        hintOf={(side) => `Clique direito: ${verb(side).toLowerCase()}`}
        actions={(side, item) => {
          const name = itemName(item.itemId, catalog);
          return (
            <>
              <Button size="sm" aria-label={`${verb(side)} tudo: ${name}`} onClick={() => carry(side, item, false)}>{`${verb(side)}${item.quantity > 1 ? ' tudo' : ''}`}</Button>
              {item.quantity > 1 ? <Button size="sm" variant="secondary" aria-label={`${verb(side)} 1: ${name}`} onClick={() => carry(side, item, true)}>{`${verb(side)} 1`}</Button> : null}
            </>
          );
        }}
      />
    </ItemWindow>
  );
}

interface TradeWindowProps {
  readonly option: MerchantOption;
  readonly character: CharacterState;
  readonly catalog: Catalog;
  onTrade(request: TradeRequest): void;
  onClose(): void;
  /** Os contratos deste Relicário (spec 077), embaixo das grades. */
  contracts?: ContractsPanelProps;
}

/** A linha do mercador que vale para o item: comprar uma; vender uma ou tudo. */
const tradeLine = (option: MerchantOption, side: Side, item: GridItem, have: number, one: boolean): TradeLine | undefined =>
  option.lines.find((l) => l.key === (side === 'box' ? `buy:${item.itemId}` : `sell:${item.itemId}:${one ? 1 : have}`));

const netOf = (l: TradeLine | undefined): string | null => (l ? l.net.replace(/^[+−]/, '') : null);

const tradeHint = (side: Side, found: TradeLine | undefined): string | null => {
  if (!found) return side === 'inv' ? 'Este mercador não compra isto.' : null;
  return found.hint ?? `Clique direito: ${found.label} (${found.net})`;
};

function TradeButton({ line, onTrade }: { line: TradeLine; onTrade(request: TradeRequest): void }) {
  return (
    <span className="flex items-center gap-2">
      <Button size="sm" disabled={!line.enabled} aria-label={line.label} onClick={() => onTrade(line.request)}>{`${line.label} (${line.net})`}</Button>
      {line.hint ? <span className="text-xs text-muted-foreground">{line.hint}</span> : null}
    </span>
  );
}

const waresOf = (option: MerchantOption): GridItem[] => option.lines.flatMap((l) => (l.request.side === 'buy' ? [{ itemId: l.request.itemId, quality: 'COMMON' as const, quantity: 1, key: l.request.itemId }] : []));

/** Mercador (spec 020): a banca dele e o que se tem para vender, cada item com o preço já com a taxa. */
export function TradeWindow(props: TradeWindowProps) {
  const { option, character, catalog, onTrade, onClose, contracts } = props;
  const wares = useMemo(() => waresOf(option), [option]);
  const carried = useMemo(() => stacksOf(character), [character]);
  const have = (id: string) => character.inventory[id] || 0;
  const line = (side: Side, item: GridItem, one: boolean) => tradeLine(option, side, item, have(item.itemId), one);
  const carry = (side: Side, item: GridItem, one: boolean) => {
    const found = line(side, item, one);
    if (found?.enabled) onTrade(found.request);
  };
  const price = (side: Side) => (item: GridItem) => netOf(line(side, item, true));
  return (
    <ItemWindow title={option.name} onClose={onClose}>
      {option.blocked ? <p className="text-xs text-amber-300">{option.blocked}</p> : null}
      <TwoGrids
        catalog={catalog}
        box={{ label: 'À venda', title: 'À venda', note: `Preços com a taxa de ${option.fee}`, owner: `mercador:${option.name}`, items: wares, rows: 6, badgeOf: price('box'), dimOf: (i) => !line('box', i, true)?.enabled }}
        inv={{ label: 'No inventário', title: 'Inventário', note: `${character.coins ?? 0} moedas · ${burden(character)}`, owner: character.id, items: carried, rows: 6, badgeOf: price('inv'), dimOf: (i) => !line('inv', i, true) }}
        carry={carry}
        hintOf={(side, item) => tradeHint(side, line(side, item, false))}
        actions={(side, item) => [line(side, item, false), side === 'inv' && have(item.itemId) > 1 ? line(side, item, true) : undefined].map((l) => (l ? <TradeButton key={l.key} line={l} onTrade={onTrade} /> : null))}
      />
      {option.wants ? <p className="max-w-[700px] text-xs text-muted-foreground">{option.wants}</p> : null}
      {contracts ? <div className="max-h-56 min-h-0 border-t pt-2"><ContractsPanel {...contracts} /></div> : null}
    </ItemWindow>
  );
}
