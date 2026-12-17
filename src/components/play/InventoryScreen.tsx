'use client';
import { useEffect, useMemo, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { fedText, foodOf } from '@/lib/game-client/nourishment';
import { itemName } from '@/lib/game-client/inventory-view';
import { stacksOf, type GridItem } from '@/lib/game-client/item-grid';
import type { Catalog, CharacterState, EquipSlot, GearRef, Quality } from '@/lib/game-client/protocol';
import { slotFor, wornItems } from '@/lib/game-client/worn';
import { formatKg } from '@/lib/game-client/view-model';
import { ActiveActions } from './ActivityPanels';
import { CraftPanel } from './CraftPanel';
import { EquipmentDoll } from './EquipmentDoll';
import { ItemDetail, ItemTip, useItemTip } from './ItemDetail';
import { DragGhost, ItemGrid, useGridCols, useGridLayout, useItemDrag, type Drag, type Drop } from './ItemGrid';
import { Ornament } from './Cockpit';

/** O efeito da última refeição, enquanto dura. */
function FedLine({ until, now }: { until: number | undefined; now: number }) {
  const text = fedText(until, now);
  return text ? <p className="text-xs text-accent">{text}</p> : null;
}

interface ItemsTabProps {
  character: CharacterState;
  catalog: Catalog | null;
  onEat(itemId: string, quality: Quality): void;
  /** null tira do lugar; undefined volta ao automático. */
  onEquip(slot: EquipSlot, item: GearRef | null | undefined): void;
}

const NO_CATALOG: Catalog = { items: [], resources: [], biomes: [], moveTimeMs: 0 };

/** O que dá para fazer com um item na mochila: comer, vestir ou nada. */
function useItemUse({ character, catalog, onEat, onEquip }: ItemsTabProps) {
  const known = catalog ?? NO_CATALOG;
  const busy = character.activeJob !== null;
  const worn = wornItems(character, known);
  const slotOfItem = (item: GridItem) => slotFor(item.itemId, known);
  const isWorn = (item: GridItem) => { const slot = slotOfItem(item); return slot !== null && worn[slot]?.key === item.key; };
  const wear = (item: GridItem) => { const slot = slotOfItem(item); if (slot && !busy) onEquip(slot, { itemId: item.itemId, quality: item.quality }); };
  const quick = (item: GridItem) => {
    if (busy) return;
    if (foodOf(item.itemId)) return onEat(item.itemId, item.quality);
    const slot = slotOfItem(item);
    if (slot) return isWorn(item) ? onEquip(slot, null) : wear(item);
  };
  const hint = (item: GridItem): string | null => hintFor(Boolean(foodOf(item.itemId)), slotOfItem(item) !== null, isWorn(item));
  return { known, busy, slotOfItem, isWorn, wear, quick, hint };
}

function hintFor(food: boolean, wearable: boolean, worn: boolean): string | null {
  if (food) return 'Clique direito: comer';
  if (wearable) return worn ? 'Em uso. Clique direito: tirar' : 'Clique direito: equipar';
  return null;
}

type ItemUse = ReturnType<typeof useItemUse>;

/** O que se faz com o item escolhido: comer, vestir ou tirar. */
function ItemButtons({ item, use, onEat, onEquip }: { item: GridItem; use: ItemUse; onEat: ItemsTabProps['onEat']; onEquip: ItemsTabProps['onEquip'] }) {
  const slot = use.slotOfItem(item);
  const food = foodOf(item.itemId) !== null;
  const worn = use.isWorn(item);
  return (
    <>
      {food ? <Button size="sm" disabled={use.busy} onClick={() => onEat(item.itemId, item.quality)}>Comer</Button> : null}
      {slot ? <Button size="sm" disabled={use.busy} onClick={() => (worn ? onEquip(slot, null) : use.wear(item))}>{worn ? 'Tirar' : 'Equipar'}</Button> : null}
      {use.busy && (slot || food) ? <span className="text-xs text-muted-foreground">Termine a ação atual primeiro.</span> : null}
    </>
  );
}

/** Soltar um item: no lugar do boneco, veste; na grade, muda de lugar ou, vindo do boneco, tira. */
function dropItem(d: Drag, to: Drop, use: ItemUse, grid: { move(key: string, at: Drop['cell']): void }, onEquip: ItemsTabProps['onEquip']): void {
  if (to.zone === 'slot') { if (d.from === 'inv' && use.slotOfItem(d.item) === to.slot) use.wear(d.item); return; }
  if (d.from === 'inv') return grid.move(d.item.key, to.cell);
  const slot = use.slotOfItem(d.item);
  if (slot && !use.busy) onEquip(slot, null);
}

function ItemsTab(props: ItemsTabProps) {
  const { character, catalog, onEat, onEquip } = props;
  const items = useMemo(() => stacksOf(character), [character]);
  const cols = useGridCols();
  const grid = useGridLayout(character.id, items, cols);
  const use = useItemUse(props);
  const { tip, hover } = useItemTip();
  const [selected, setSelected] = useState<string | null>(null);
  const drag = useItemDrag((d: Drag, to: Drop) => dropItem(d, to, use, grid, onEquip));

  const current = items.find((i) => i.key === selected) ?? null;
  const name = (id: string) => itemName(id, catalog);
  return (
    <>
      <EquipmentDoll character={character} catalog={use.known} drag={drag} nameOf={name} onEquip={(s, item) => { hover(null); if (!use.busy) onEquip(s, item); }} onHover={hover} />
      <ItemGrid label="Itens" zone="inv" placed={grid.placed} cols={cols} minRows={6} selected={current?.key ?? null} drag={drag} nameOf={name} badgeOf={(i) => (use.isWorn(i) ? '✓' : null)} onSelect={setSelected} onQuick={(i) => { hover(null); use.quick(i); }} onHover={hover} />
      <div className="flex shrink-0 items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{items.length === 0 ? 'Inventário vazio.' : current ? '' : 'Toque num item para ver os detalhes.'}</p>
        <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={grid.tidy}><LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />Organizar</Button>
      </div>
      {current ? (
        <ItemDetail item={current} catalog={catalog}><ItemButtons item={current} use={use} onEat={onEat} onEquip={onEquip} /></ItemDetail>
      ) : null}
      <ItemTip tip={drag.drag ? null : tip} catalog={catalog} hint={use.hint} />
      <DragGhost drag={drag.drag} />
    </>
  );
}

export type InventoryTab = 'items' | 'craft';
const TABS: ReadonlyArray<{ id: InventoryTab; label: string }> = [
  { id: 'items', label: 'Itens' },
  { id: 'craft', label: 'Criar' },
];

function Tabs({ tab, onTab }: { tab: InventoryTab; onTab(tab: InventoryTab): void }) {
  return (
    <div role="tablist" aria-label="Abas do inventário" className="flex shrink-0 gap-1 border-b">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          onClick={() => onTab(t.id)}
          className={`-mb-px border-b-2 px-3 py-1 text-sm ${tab === t.id ? 'border-accent text-foreground' : 'border-transparent text-muted-foreground'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

interface InventoryScreenProps {
  character: CharacterState;
  catalog: Catalog | null;
  /** Relógio da tela, para a barra da ação em andamento. */
  now: number;
  /** Objetos a até 1 hexágono (bancada, forja, fogueira; spec 054). */
  nearby?: ReadonlySet<string>;
  /** Pedido de fora para mostrar uma aba (clicar na bancada abre Criar); cada `seq` novo vale uma vez. */
  openTab?: { readonly tab: InventoryTab; readonly seq: number } | null;
  onCraft(recipeId: string): void;
  onEat?(itemId: string, quality: Quality): void;
  onEquip?(slot: EquipSlot, item: GearRef | null | undefined): void;
}

/**
 * Tela de Inventário (Manifesto Cap. III 2.2; spec 075): o que se usa em cima, a mochila em grade embaixo. A aba "Criar"
 * mora aqui porque é daqui que saem os insumos (spec 005, DEC-56 Q8).
 */
export function InventoryScreen(props: InventoryScreenProps) {
  const { character, catalog, now: clock, nearby, openTab = null, onCraft, onEat = () => undefined, onEquip = () => undefined } = props;
  const [tab, setTab] = useState<InventoryTab>('items');
  useEffect(() => { if (openTab) setTab(openTab.tab); }, [openTab]);
  const { inventoryWeightCurrent: now, inventoryWeightMax: max } = character;
  return (
    <section aria-label="Inventário" className="relative flex min-h-0 flex-1 flex-col gap-2 rounded-md border bg-card p-3">
      <Ornament />
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-headline text-lg font-bold tracking-wide">Inventário</h2>
        <p className="text-sm tabular-nums">{`${formatKg(now)} / ${formatKg(max)}`}</p>
      </div>
      <Progress value={Math.min(100, (now / max) * 100)} aria-label="Peso do inventário" className="h-1 shrink-0" />
      {/* quem cria por aqui vê o andamento sem voltar ao Mapa (achado ao vivo, spec 005 T-503) */}
      {character.activeJob ? <ActiveActions character={character} catalog={catalog} now={clock} /> : null}
      <FedLine until={character.fedUntil} now={clock} />
      <Tabs tab={tab} onTab={setTab} />
      {tab === 'items' ? <ItemsTab character={character} catalog={catalog} onEat={onEat} onEquip={onEquip} /> : <CraftPanel character={character} catalog={catalog} nearby={nearby} onCraft={onCraft} />}
    </section>
  );
}
