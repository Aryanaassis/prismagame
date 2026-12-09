'use client';
import { useMemo, useState } from 'react';
import { Boxes, CircleHelp, FlaskConical, Shield, Wrench, type LucideIcon } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import type { Catalog, CharacterState } from '@/lib/game-client/protocol';
import { INVENTORY_SORTS, filterRows, inventoryRows, itemTypeLabel, sortRows, typesPresent, type InventoryRow, type InventorySort } from '@/lib/game-client/inventory-view';
import { formatKg } from '@/lib/game-client/view-model';
import { qualityLabel } from '@/lib/game-client/craft-view';
import { ActiveActions } from './ActivityPanels';
import { CraftPanel } from './CraftPanel';

const TYPE_ICON: Readonly<Record<string, LucideIcon>> = { TOOL: Wrench, RESOURCE: Boxes, CONSUMABLE: FlaskConical, EQUIPMENT: Shield };

function Chip({ label, pressed, onClick }: { label: string; pressed: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-8 rounded-full border px-3 text-xs ${pressed ? 'border-accent bg-accent text-accent-foreground' : 'text-muted-foreground'}`}
    >
      {label}
    </button>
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
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="group" aria-label="Filtrar por tipo" className="flex flex-wrap gap-1">
        {['ALL', ...types].map((t) => (
          <Chip key={t} label={t === 'ALL' ? 'Todos' : itemTypeLabel(t)} pressed={filter === t} onClick={() => onFilter(t)} />
        ))}
      </div>
      <div role="group" aria-label="Ordenar por" className="flex gap-1">
        {INVENTORY_SORTS.map((s) => (
          <Chip key={s.id} label={s.label} pressed={sort === s.id} onClick={() => onSort(s.id)} />
        ))}
      </div>
    </div>
  );
}

function ItemList({ rows, selected, onSelect }: { rows: readonly InventoryRow[]; selected: string | null; onSelect(id: string): void }) {
  return (
    // Lista de tamanho não limitado: a rolagem permitida pela DEC-55, só dentro desta área.
    <ul aria-label="Itens" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto text-sm">
      {rows.map((row) => {
        const Icon = TYPE_ICON[row.type] ?? CircleHelp;
        return (
          <li key={row.id}>
            <button
              type="button"
              aria-pressed={selected === row.id}
              onClick={() => onSelect(row.id)}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left ${selected === row.id ? 'bg-accent/15 text-foreground' : 'hover:bg-muted'}`}
            >
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex-1 truncate">{row.name}</span>
              {row.quality === 'COMMON' ? null : <span className="text-xs text-accent">{qualityLabel(row.quality)}</span>}
              <span className="tabular-nums text-muted-foreground">×{row.quantity}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Detalhe do item. Sem botões: o servidor ainda não aceita usar, equipar nem destruir (FR-014). */
function ItemDetail({ row }: { row: InventoryRow }) {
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
      <h3 className="font-headline text-lg font-semibold">{row.name}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
        {facts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ItemsTab({ character, catalog }: { character: CharacterState; catalog: Catalog | null }) {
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
      {current ? <ItemDetail row={current} /> : <p className="shrink-0 text-xs text-muted-foreground">Toque num item para ver os detalhes.</p>}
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
  onCraft(recipeId: string): void;
}

/**
 * Tela de Inventário (Manifesto Cap. III 2.2; spec 004 FR-014): carga, filtro, ordenação e detalhe. A aba "Criar"
 * mora aqui porque é daqui que saem os insumos (spec 005, DEC-56 Q8).
 */
export function InventoryScreen({ character, catalog, now: clock, onCraft }: InventoryScreenProps) {
  const [tab, setTab] = useState<InventoryTab>('items');
  const { inventoryWeightCurrent: now, inventoryWeightMax: max } = character;
  return (
    <section aria-label="Inventário" className="flex min-h-0 flex-1 flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-headline text-base font-semibold">Inventário</h2>
        <p className="text-sm tabular-nums">{`${formatKg(now)} / ${formatKg(max)}`}</p>
      </div>
      <Progress value={Math.min(100, (now / max) * 100)} aria-label="Peso do inventário" className="h-1.5" />
      {/* quem cria por aqui vê o andamento sem voltar ao Mapa (achado ao vivo, spec 005 T-503) */}
      {character.activeJob ? <ActiveActions character={character} catalog={catalog} now={clock} /> : null}
      <Tabs tab={tab} onTab={setTab} />
      {tab === 'items' ? <ItemsTab character={character} catalog={catalog} /> : <CraftPanel character={character} catalog={catalog} onCraft={onCraft} />}
    </section>
  );
}
