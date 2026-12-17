'use client';
import { useMemo, useState } from 'react';
import { Boxes, CircleHelp, FlaskConical, Shield, Shirt, Sword, Wrench, type LucideIcon } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { fedText, foodOf, foodText } from '@/lib/game-client/nourishment';
import type { Catalog, CharacterState, Quality } from '@/lib/game-client/protocol';
import { INVENTORY_SORTS, filterRows, inventoryRows, itemTypeLabel, sortRows, typesPresent, type InventoryRow, type InventorySort } from '@/lib/game-client/inventory-view';
import { formatKg } from '@/lib/game-client/view-model';
import { qualityLabel } from '@/lib/game-client/craft-view';
import { ActiveActions } from './ActivityPanels';
import { CraftPanel } from './CraftPanel';
import { Ornament } from './Cockpit';

const TYPE_ICON: Readonly<Record<string, LucideIcon>> = { TOOL: Wrench, RESOURCE: Boxes, CONSUMABLE: FlaskConical, EQUIPMENT: Shield, WEAPON: Sword, ARMOR: Shirt };

/** Lista de escolha compacta (spec 007 FR-007): filtro e ordem cabem numa linha só. */
function Choice({ label, value, options, onChange }: { label: string; value: string; options: ReadonlyArray<{ id: string; label: string }>; onChange(value: string): void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="h-8 min-w-0 rounded border bg-card px-1.5 text-xs text-foreground">
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

interface ToolbarProps {
  types: readonly string[];
  filter: string;
  sort: InventorySort;
  onFilter(type: string): void;
  onSort(sort: InventorySort): void;
}

function Toolbar(props: ToolbarProps) {
  const { types, filter, sort, onFilter, onSort } = props;
  return (
    <div className="flex shrink-0 items-center justify-end gap-2">
      <Choice label="Filtrar por tipo" value={filter} options={[{ id: 'ALL', label: 'Todos' }, ...types.map((t) => ({ id: t, label: itemTypeLabel(t) }))]} onChange={onFilter} />
      <Choice label="Ordenar por" value={sort} options={INVENTORY_SORTS} onChange={(s) => onSort(s as InventorySort)} />
    </div>
  );
}

function ItemList({ rows, selected, onSelect }: { rows: readonly InventoryRow[]; selected: string | null; onSelect(id: string): void }) {
  return (
    // Lista de tamanho não limitado: a rolagem permitida pela DEC-55, só dentro desta área.
    // Espaços de mochila (spec 007 FR-007): ícone do tipo, nome, qualidade quando não é Comum, quantidade no canto
    // quando passa de 1. Grade de tamanho não limitado: rola só aqui dentro (DEC-55).
    <ul aria-label="Itens" className="grid min-h-0 flex-1 auto-rows-min grid-cols-4 gap-2 overflow-y-auto">
      {rows.map((row) => {
        const Icon = TYPE_ICON[row.type] ?? CircleHelp;
        const quality = row.quality === 'COMMON' ? '' : ` ${qualityLabel(row.quality)}`;
        return (
          <li key={row.id}>
            <button
              type="button"
              aria-label={`${row.name}${quality} ×${row.quantity}`}
              aria-pressed={selected === row.id}
              onClick={() => onSelect(row.id)}
              className={`relative flex aspect-square w-full flex-col items-center justify-center gap-1 rounded border bg-background p-1 text-center ${selected === row.id ? 'border-accent/70' : 'hover:border-muted-foreground/50'}`}
            >
              <Icon className="h-6 w-6 text-foreground" aria-hidden />
              <span className="line-clamp-2 text-[11px] leading-tight text-muted-foreground">{row.name}</span>
              {quality ? <span className="text-[10px] leading-none text-accent">{qualityLabel(row.quality)}</span> : null}
              {row.quantity > 1 ? <span className="absolute right-1 top-0.5 text-xs font-bold tabular-nums">{row.quantity}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Comer uma unidade da pilha (spec 069); some no que não é comida. */
function EatCommand({ row, busy, onEat }: { row: InventoryRow; busy: boolean; onEat(itemId: string, quality: Quality): void }) {
  const food = foodOf(row.itemId);
  if (!food) return null;
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" disabled={busy} onClick={() => onEat(row.itemId, row.quality as Quality)}>Comer</Button>
      <span className="text-xs text-muted-foreground">{busy ? 'Termine a ação atual primeiro.' : foodText(food)}</span>
    </div>
  );
}

/** O efeito da última refeição, enquanto dura. */
function FedLine({ until, now }: { until: number | undefined; now: number }) {
  const text = fedText(until, now);
  return text ? <p className="text-xs text-accent">{text}</p> : null;
}

/** Detalhe do item. O único botão é Comer (spec 069): o servidor ainda não aceita equipar nem destruir (FR-014). */
function ItemDetail({ row, busy, onEat }: { row: InventoryRow; busy: boolean; onEat?(itemId: string, quality: Quality): void }) {
  const weight = row.unitGrams === null || row.totalGrams === null ? '—' : `${formatKg(row.unitGrams)} cada · ${formatKg(row.totalGrams)} no total`;
  const facts: [string, string][] = [
    ['Tipo', itemTypeLabel(row.type)],
    ['Qualidade', qualityLabel(row.quality)],
    ['Quantidade', String(row.quantity)],
    ['Peso', weight],
  ];
  if (row.toolTag) facts.push(['Ferramenta para', row.toolTag]);
  if (row.toolSpeed !== null) facts.push(['Velocidade da ferramenta', `×${row.toolSpeed.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`]);
  return (
    <section aria-label="Detalhes do item" className="shrink-0 space-y-1 border-t pt-2">
      <h3 className="font-headline text-base font-bold tracking-wide">{row.name}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
        {facts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {onEat ? <EatCommand row={row} busy={busy} onEat={onEat} /> : null}
    </section>
  );
}

function ItemsTab({ character, catalog, onEat }: { character: CharacterState; catalog: Catalog | null; onEat?(itemId: string, quality: Quality): void }) {
  const [filter, setFilter] = useState('ALL');
  const [sort, setSort] = useState<InventorySort>('name');
  const [selected, setSelected] = useState<string | null>(null);
  const all = useMemo(() => inventoryRows(character.inventory, catalog, character.stacks), [character.inventory, character.stacks, catalog]);
  const types = typesPresent(all);
  const rows = sortRows(filterRows(all, types.includes(filter) ? filter : 'ALL'), sort);
  const current = all.find((r) => r.id === selected) ?? null;
  if (all.length === 0) return <p className="text-sm text-muted-foreground">Inventário vazio.</p>;
  return (
    <>
      <Toolbar types={types} filter={filter} sort={sort} onFilter={setFilter} onSort={setSort} />
      <ItemList rows={rows} selected={current?.id ?? null} onSelect={setSelected} />
      {current ? <ItemDetail row={current} busy={character.activeJob !== null} onEat={onEat} /> : <p className="shrink-0 text-xs text-muted-foreground">Toque num item para ver os detalhes.</p>}
    </>
  );
}

type InventoryTab = 'items' | 'craft';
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
  onCraft(recipeId: string): void;
  onEat?(itemId: string, quality: Quality): void;
}

/**
 * Tela de Inventário (Manifesto Cap. III 2.2; spec 004 FR-014): carga, filtro, ordenação e detalhe. A aba "Criar"
 * mora aqui porque é daqui que saem os insumos (spec 005, DEC-56 Q8).
 */
export function InventoryScreen(props: InventoryScreenProps) {
  const { character, catalog, now: clock, nearby, onCraft, onEat } = props;
  const [tab, setTab] = useState<InventoryTab>('items');
  const { inventoryWeightCurrent: now, inventoryWeightMax: max } = character;
  return (
    <section aria-label="Inventário" className="relative flex min-h-0 flex-1 flex-col gap-2 rounded-md border bg-card p-3">
      <Ornament />
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-headline text-lg font-bold tracking-wide">Inventário</h2>
        <p className="text-sm tabular-nums">{`${formatKg(now)} / ${formatKg(max)}`}</p>
      </div>
      <Progress value={Math.min(100, (now / max) * 100)} aria-label="Peso do inventário" className="h-1" />
      {/* quem cria por aqui vê o andamento sem voltar ao Mapa (achado ao vivo, spec 005 T-503) */}
      {character.activeJob ? <ActiveActions character={character} catalog={catalog} now={clock} /> : null}
      <FedLine until={character.fedUntil} now={clock} />
      <Tabs tab={tab} onTab={setTab} />
      {tab === 'items' ? <ItemsTab character={character} catalog={catalog} onEat={onEat} /> : <CraftPanel character={character} catalog={catalog} nearby={nearby} onCraft={onCraft} />}
    </section>
  );
}
