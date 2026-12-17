'use client';
/** O que está em uso (spec 075 FR-003): arma, armadura, montaria, veículo e o cinto de ferramentas. */
import type { MouseEvent } from 'react';
import { Footprints, Shirt, ShoppingCart, Sword, Wrench, type LucideIcon } from 'lucide-react';
import type { GridItem } from '@/lib/game-client/item-grid';
import type { Catalog, CharacterState, EquipSlot } from '@/lib/game-client/protocol';
import { SLOT_LABEL, toolLabel, toolsInUse, wornItems, type Worn } from '@/lib/game-client/worn';
import { CELL, ItemButton, type DragApi } from './ItemGrid';
import { ItemIcon } from './ItemIcon';

const EMPTY_ICON: Readonly<Record<EquipSlot, LucideIcon>> = { weapon: Sword, armor: Shirt, mount: Footprints, vehicle: ShoppingCart };
const SLOT_SIZE: Readonly<Record<EquipSlot, readonly [w: number, h: number]>> = { weapon: [2, 3], armor: [2, 3], mount: [2, 2], vehicle: [2, 2] };

interface DollProps {
  readonly character: CharacterState;
  readonly catalog: Catalog;
  readonly drag: DragApi;
  nameOf(itemId: string): string;
  /** null tira o item do lugar; undefined volta ao automático. */
  onEquip(slot: EquipSlot, item: { itemId: string; quality: GridItem['quality'] } | null | undefined): void;
  onHover(item: GridItem | null, e?: MouseEvent): void;
}

function Slot({ slot, worn, empty, props }: { slot: EquipSlot; worn: Worn | null; empty: boolean; props: DollProps }) {
  const { drag, nameOf, onEquip, onHover } = props;
  const [w, h] = SLOT_SIZE[slot];
  const Icon = EMPTY_ICON[slot];
  const name = SLOT_LABEL[slot];
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div data-drop="slot" data-slot={slot} role="group" aria-label={name} style={{ width: w * CELL, height: h * CELL }} className={`relative rounded-sm border bg-[#17110c] shadow-[inset_0_2px_8px_#000] ${drag.drag ? 'border-amber-400/70' : 'border-amber-900/70'}`}>
        {worn ? (
          <ItemButton item={{ ...worn, quantity: 1 }} name={nameOf(worn.itemId)} selected={false} className="h-full w-full" onSelect={() => onEquip(slot, null)} onQuick={() => onEquip(slot, null)} onGrab={(e) => drag.begin(e, worn, 'slot')} onHover={onHover} />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-amber-100/15"><Icon className="h-1/2 w-1/2" aria-hidden="true" /></span>
        )}
      </div>
      {empty ? (
        <button type="button" className="text-[10px] leading-none text-sky-300/90 hover:underline" aria-label={`${name}: usar o melhor`} onClick={() => onEquip(slot, undefined)}>usar o melhor</button>
      ) : (
        <span className="text-[10px] leading-none text-muted-foreground">{worn && !worn.auto ? `${name} ✓` : name}</span>
      )}
    </div>
  );
}

export function EquipmentDoll(props: DollProps) {
  const { character, catalog, nameOf, onHover } = props;
  const worn = wornItems(character, catalog);
  const slot = (id: EquipSlot) => <Slot slot={id} worn={worn[id]} empty={character.loadout?.[id] === null} props={props} />;
  return (
    <section aria-label="Equipamento" className="shrink-0 space-y-1.5">
      <div className="flex items-end justify-between">
        {slot('weapon')}
        {slot('armor')}
        <div className="flex flex-col justify-end">{slot('mount')}</div>
        <div className="flex flex-col justify-end">{slot('vehicle')}</div>
      </div>
      <ul aria-label="Ferramentas" className="flex gap-1">
        {toolsInUse(character, catalog).map(({ tag, item }) => (
          <li key={tag} title={item ? `${toolLabel(tag)}: ${nameOf(item.itemId)}` : `Sem ${toolLabel(tag).toLowerCase()}`} onMouseEnter={(e) => onHover(item, e)} onMouseLeave={() => onHover(null)} className="flex h-9 flex-1 items-center justify-center rounded-sm border border-amber-900/70 bg-[#17110c] p-0.5">
            <ToolFace tag={tag} item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ToolFace({ tag, item }: { tag: string; item: GridItem | null }) {
  if (!item) return <><Wrench className="h-4 w-4 text-amber-100/15" aria-hidden="true" /><span className="sr-only">{`Sem ${toolLabel(tag).toLowerCase()}`}</span></>;
  return <><ItemIcon itemId={item.itemId} className="h-full w-auto max-w-full" /><span className="sr-only">{toolLabel(tag)}</span></>;
}
