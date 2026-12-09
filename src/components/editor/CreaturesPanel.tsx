'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Catalog, CatalogCreature } from '@/lib/game-client/protocol';
import { creatureDraft, describeCreature, type CreatureDraft, type LootDraft } from '@/lib/game-client/creature-draft';
import { formatSeconds, formatSkill } from '@/lib/game-client/view-model';

export interface CreaturesPanelProps {
  catalog: Catalog;
  onSave(draft: CreatureDraft): Promise<boolean>;
}

type Option = { value: string; label: string };
const SELECT = 'w-full rounded-md border bg-background px-3 py-2 text-sm';

function CreaturesTable({ catalog, onEdit }: { catalog: Catalog; onEdit(id: string): void }) {
  const creatures = catalog.creatures ?? [];
  if (creatures.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma criatura no servidor.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1">Criatura</th>
          <th>Skill</th>
          <th>Tempo</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {creatures.map((c) => (
          <tr key={c.id} className="border-t align-top">
            <td className="py-1">
              <span className="font-medium">{c.name}</span>
              <span className="block text-xs text-muted-foreground">{describeCreature(c, catalog)}</span>
            </td>
            <td>{formatSkill(c.skill)}</td>
            <td>{formatSeconds(c.huntTimeMs)}</td>
            <td>
              <Button size="sm" variant="ghost" onClick={() => onEdit(c.id)}>
                Editar
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

/** Biomas de terra do catálogo (o servidor recusa água) e os que a criatura já tem. */
function BiomeChecks({ catalog, selected, onChange }: { catalog: Catalog; selected: readonly string[]; onChange(biomes: string[]): void }) {
  const biomes = catalog.biomes.filter((b) => b.traversal === 'LAND' || selected.includes(b.id));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((b) => b !== id) : [...selected, id]);
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">Biomas onde vive</legend>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {biomes.map((b) => (
          <label key={b.id} className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={selected.includes(b.id)} onChange={() => toggle(b.id)} />
            {b.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Loot: item, chance e quantidade por linha; adicionar e remover sem sair do formulário. */
function LootRows({ rows, items, onChange }: { rows: readonly LootDraft[]; items: readonly Option[]; onChange(rows: LootDraft[]): void }) {
  const put = (i: number, patch: Partial<LootDraft>) => onChange(rows.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Loot (só na vitória)</legend>
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[1fr_4rem_4rem_auto] items-end gap-2">
          <Field id={`creature-loot-${i}`} label={`Loot ${i + 1}`}>
            <select id={`creature-loot-${i}`} className={SELECT} value={row.itemId} onChange={(e) => put(i, { itemId: e.target.value })}>
              {[{ value: '', label: '—' }, ...items].map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id={`creature-chance-${i}`} label={`Chance ${i + 1} (%)`}>
            <Input id={`creature-chance-${i}`} inputMode="decimal" value={row.chancePercent} onChange={(e) => put(i, { chancePercent: e.target.value })} />
          </Field>
          <Field id={`creature-qty-${i}`} label={`Quantidade ${i + 1}`}>
            <Input id={`creature-qty-${i}`} inputMode="numeric" value={row.quantity} onChange={(e) => put(i, { quantity: e.target.value })} />
          </Field>
          <Button type="button" size="sm" variant="ghost" aria-label={`Remover loot ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            ×
          </Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onChange([...rows, { itemId: '', chancePercent: '100', quantity: '1' }])}>
        Adicionar loot
      </Button>
    </fieldset>
  );
}

type FieldSpec = { key: keyof CreatureDraft; label: string };
const NUMBERS: readonly FieldSpec[] = [
  { key: 'skill', label: 'Skill (pontos)' },
  { key: 'health', label: 'Vida' },
  { key: 'damage', label: 'Dano' },
  { key: 'attribute', label: 'Atributo' },
  { key: 'armor', label: 'Armadura' },
  { key: 'huntTimeSeconds', label: 'Tempo (segundos)' },
  { key: 'gainChancePercent', label: 'Chance de ganho (%)' },
  { key: 'gainAmount', label: 'Ganho de skill (pontos)' },
];

function CreatureForm({ current, catalog, onSave, onNew }: { current: CatalogCreature | null; catalog: Catalog; onSave(d: CreatureDraft): Promise<boolean>; onNew(): void }) {
  const [draft, setDraft] = useState<CreatureDraft>(creatureDraft(current));
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(creatureDraft(current)), [current, catalog]);
  const items = catalog.items.map((i) => ({ value: i.id, label: i.name }));
  const submit = (e: { preventDefault(): void }) => {
    e.preventDefault();
    setBusy(true);
    void onSave(draft).finally(() => setBusy(false));
  };
  return (
    <form className="space-y-3" aria-label="Editar criatura" onSubmit={submit}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{current ? `Editar ${current.name}` : 'Nova criatura'}</h2>
        {current ? (
          <Button type="button" size="sm" variant="link" onClick={onNew}>
            Nova criatura
          </Button>
        ) : null}
      </div>
      {/* Mundo vivo (FR-014): dito antes de gravar, não descoberto depois. */}
      <p className="text-xs text-muted-foreground">Vale para caçadas novas; quem já está caçando termina com a criatura do início.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field id="creature-id" label="Id">
          <Input id="creature-id" value={draft.id} readOnly={current !== null} placeholder="ex.: wild-boar" onChange={(e) => setDraft({ ...draft, id: e.target.value })} />
        </Field>
        <Field id="creature-name" label="Nome">
          <Input id="creature-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
      </div>
      <BiomeChecks catalog={catalog} selected={draft.biomes} onChange={(biomes) => setDraft({ ...draft, biomes })} />
      <div className="grid grid-cols-4 gap-2">
        {NUMBERS.map(({ key, label }) => (
          <Field key={key} id={`creature-${key}`} label={label}>
            <Input id={`creature-${key}`} inputMode="decimal" value={String(draft[key])} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
          </Field>
        ))}
      </div>
      <LootRows rows={draft.loot} items={items} onChange={(loot) => setDraft({ ...draft, loot })} />
      <Button type="submit" disabled={busy}>
        Salvar criatura
      </Button>
    </form>
  );
}

/** Editor de Criaturas (spec 006 FR-014): criaturas vigentes e o formulário de edição ou criação. */
export function CreaturesPanel({ catalog, onSave }: CreaturesPanelProps) {
  const [editing, setEditing] = useState<string | null>(null);
  // No celular, lista ou formulário, um de cada vez (DEC-55); no desktop (md), lado a lado.
  const [formOpen, setFormOpen] = useState(false);
  const current = editing ? ((catalog.creatures ?? []).find((c) => c.id === editing) ?? null) : null;
  const open = (id: string | null) => {
    setEditing(id);
    setFormOpen(true);
  };
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-4 md:grid-cols-[1fr_400px]">
      <div data-testid="creatures-list" className={`${formOpen ? 'hidden ' : ''}min-h-0 space-y-2 overflow-y-auto md:block`}>
        <Button type="button" size="sm" variant="outline" className="md:hidden" onClick={() => open(null)}>
          Criar criatura
        </Button>
        <CreaturesTable catalog={catalog} onEdit={open} />
      </div>
      <div data-testid="creatures-form" className={`${formOpen ? '' : 'hidden '}min-h-0 space-y-2 overflow-y-auto md:block`}>
        <Button type="button" variant="link" className="h-auto p-0 md:hidden" onClick={() => setFormOpen(false)}>
          Voltar à lista
        </Button>
        <CreatureForm current={current} catalog={catalog} onSave={onSave} onNew={() => setEditing(null)} />
      </div>
    </div>
  );
}
