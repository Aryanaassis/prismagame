'use client';
/**
 * Painel do baú (spec 053 FR-006): fechado por padrão, para o menu caber na tela; aberto, lê o conteúdo do servidor
 * e oferece Retirar (do baú) e Guardar (do inventário). Depois de cada ação, relê o baú; o servidor decide tudo.
 */
import { useState } from 'react';
import { ChevronDown, ChevronRight, Package } from 'lucide-react';
import type { Catalog } from '@/lib/game-client/protocol';

export type ChestQuality = 'COMMON' | 'EXCELLENT' | 'MASTERWORK';

export interface ChestStack {
  readonly itemId: string;
  readonly quality: ChestQuality;
  readonly quantity: number;
}

export interface ChestContents {
  readonly items: readonly ChestStack[];
  readonly usedGrams: number;
  readonly capacityGrams: number;
}

export interface ChestActions {
  load(): Promise<ChestContents | null>;
  deposit(stack: ChestStack): Promise<void>;
  withdraw(stack: ChestStack): Promise<void>;
}

const QUALITY_LABEL: Readonly<Record<ChestQuality, string>> = { COMMON: '', EXCELLENT: ' (excelente)', MASTERWORK: ' (obra-prima)' };

/** "wood" ou "wood#EXCELLENT", como o servidor grava a pilha. */
function parseStack(key: string, quantity: number): ChestStack {
  const [itemId = key, quality = 'COMMON'] = key.split('#');
  return { itemId, quality: (quality in QUALITY_LABEL ? quality : 'COMMON') as ChestQuality, quantity };
}

const kg = (grams: number) => (grams / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function StackRow({ stack, catalog, verb, onRun }: { stack: ChestStack; catalog: Catalog; verb: 'Guardar' | 'Retirar'; onRun(stack: ChestStack): void }) {
  const name = catalog.items.find((i) => i.id === stack.itemId)?.name ?? stack.itemId;
  const button = 'rounded border border-border/60 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground';
  return (
    <li className="flex items-center gap-1 px-1.5 py-0.5 text-xs">
      <span className="min-w-0 flex-1 truncate">{`${stack.quantity} ${name}${QUALITY_LABEL[stack.quality]}`}</span>
      <button type="button" aria-label={`${verb} 1: ${name}`} className={button} onClick={() => onRun({ ...stack, quantity: 1 })}>1</button>
      {stack.quantity > 1 ? <button type="button" aria-label={`${verb} tudo: ${name}`} className={button} onClick={() => onRun(stack)}>Tudo</button> : null}
    </li>
  );
}

export function ChestPanel({ chest, inventory, catalog, title = 'Baú' }: { title?: string; chest: ChestActions; inventory: Readonly<Record<string, number>>; catalog: Catalog }) {
  const [open, setOpen] = useState(false);
  const [contents, setContents] = useState<ChestContents | null | 'failed'>(null);
  const reload = async () => setContents((await chest.load()) ?? 'failed');
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void reload();
  };
  const act = async (run: (stack: ChestStack) => Promise<void>, stack: ChestStack) => {
    await run(stack);
    await reload();
  };
  const carried = Object.entries(inventory).filter(([, q]) => q > 0).map(([key, q]) => parseStack(key, q));
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <div>
      <button type="button" aria-expanded={open} aria-label={`Abrir ${title.toLowerCase()}`} onClick={toggle} className="flex w-full items-center gap-1 px-1.5 pb-0.5 pt-1.5 text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground">
        <Chevron className="h-3 w-3" aria-hidden="true" />
        <Package className="h-3 w-3" aria-hidden="true" />
        {title}
      </button>
      {open && contents === 'failed' ? <p className="px-1.5 py-1 text-xs text-muted-foreground">Não foi possível abrir.</p> : null}
      {open && contents && contents !== 'failed' ? (
        <div className="rounded border border-border/40 bg-black/20 py-1">
          <p className="px-1.5 text-[11px] text-muted-foreground">{`${kg(contents.usedGrams)} de ${kg(contents.capacityGrams)} kg`}</p>
          {contents.items.length === 0 ? <p className="px-1.5 py-0.5 text-xs text-muted-foreground">Vazio.</p> : null}
          <ul aria-label={`No ${title.toLowerCase()}`}>{contents.items.map((s) => <StackRow key={`${s.itemId}#${s.quality}`} stack={s} catalog={catalog} verb="Retirar" onRun={(st) => void act(chest.withdraw, st)} />)}</ul>
          <p className="px-1.5 pt-1 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Inventário</p>
          <ul aria-label="No inventário">{carried.map((s) => <StackRow key={`${s.itemId}#${s.quality}`} stack={s} catalog={catalog} verb="Guardar" onRun={(st) => void act(chest.deposit, st)} />)}</ul>
        </div>
      ) : null}
    </div>
  );
}
