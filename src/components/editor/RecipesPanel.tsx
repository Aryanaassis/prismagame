'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Catalog, CatalogRecipe } from '@/lib/game-client/protocol';
import { describeRecipe, recipeDraft, type InputDraft, type RecipeDraft } from '@/lib/game-client/recipe-draft';
import { formatSeconds, formatSkill, skillLabel } from '@/lib/game-client/view-model';

export interface RecipesPanelProps {
  catalog: Catalog;
  onSave(draft: RecipeDraft): Promise<boolean>;
}

type Option = { value: string; label: string };
const SELECT = 'w-full rounded-md border bg-background px-3 py-2 text-sm';

function RecipesTable({ catalog, onEdit }: { catalog: Catalog; onEdit(id: string): void }) {
  const recipes = catalog.recipes ?? [];
  if (recipes.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma receita no servidor.</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1">Receita</th>
          <th>Skill</th>
          <th>Tempo</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {recipes.map((r) => (
          <tr key={r.id} className="border-t align-top">
            <td className="py-1">
              <span className="font-medium">{r.name}</span>
              <span className="block text-xs text-muted-foreground">{describeRecipe(r, catalog)}</span>
            </td>
            <td>{`${skillLabel(r.skillId)} ${formatSkill(r.difficulty)}`}</td>
            <td>{formatSeconds(r.baseTimeMs)}</td>
            <td>
              <Button size="sm" variant="ghost" onClick={() => onEdit(r.id)}>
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

function Select({ id, value, options, onChange }: { id: string; value: string; options: readonly Option[]; onChange(v: string): void }) {
  return (
    <select id={id} className={SELECT} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Insumos: item e quantidade por linha; adicionar e remover sem sair do formulário. */
function InputRows({ rows, items, onChange }: { rows: readonly InputDraft[]; items: readonly Option[]; onChange(rows: InputDraft[]): void }) {
  const put = (i: number, patch: Partial<InputDraft>) => onChange(rows.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Insumos</legend>
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[1fr_4.5rem_auto] items-end gap-2">
          <Field id={`recipe-input-${i}`} label={`Insumo ${i + 1}`}>
            <Select id={`recipe-input-${i}`} value={row.itemId} options={[{ value: '', label: '—' }, ...items]} onChange={(itemId) => put(i, { itemId })} />
          </Field>
          <Field id={`recipe-qty-${i}`} label={`Quantidade ${i + 1}`}>
            <Input id={`recipe-qty-${i}`} inputMode="numeric" value={row.quantity} onChange={(e) => put(i, { quantity: e.target.value })} />
          </Field>
          <Button type="button" size="sm" variant="ghost" aria-label={`Remover insumo ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            ×
          </Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => onChange([...rows, { itemId: '', quantity: '1' }])}>
        Adicionar insumo
      </Button>
    </fieldset>
  );
}

/** Opções dos seletores a partir do catálogo vigente (o servidor valida as referências de novo). */
function formOptions(catalog: Catalog, draft: RecipeDraft) {
  const items = catalog.items.map((i) => ({ value: i.id, label: i.name }));
  const skillIds = new Set(['crafting', draft.skillId, ...catalog.resources.map((r) => r.requiredSkillId), ...(catalog.recipes ?? []).map((r) => r.skillId)]);
  const skills = [...skillIds].filter(Boolean).map((id) => ({ value: id, label: skillLabel(id) }));
  const tags = new Set([...catalog.items.flatMap((i) => (i.toolTag ? [i.toolTag] : [])), ...(draft.requiredToolTag ? [draft.requiredToolTag] : [])]);
  const tools = [{ value: '', label: 'nenhuma' }, ...[...tags].map((t) => ({ value: t, label: t }))];
  return { items, skills, tools, stations: stationOptions(catalog, draft.station) };
}

/** Estações (spec 054): os objetos que alguma obra coloca, mais a da receita aberta. */
function stationOptions(catalog: Catalog, current: string): Option[] {
  const placed = (catalog.structures ?? []).flatMap((s) => ('object' in s.places ? [s.places.object] : []));
  const ids = [...new Set([...placed, ...(current ? [current] : [])])];
  return [{ value: '', label: 'nenhuma' }, ...ids.map((o) => ({ value: o, label: catalog.objects?.find((x) => x.id === o)?.name ?? o }))];
}

type FieldSpec = { key: keyof RecipeDraft; label: string; numeric?: boolean };
const NUMBERS: readonly FieldSpec[] = [
  { key: 'difficulty', label: 'Dificuldade (pontos)' },
  { key: 'minSkill', label: 'Skill mínima (pontos)' },
  { key: 'outputQuantity', label: 'Quantidade produzida', numeric: true },
  { key: 'baseTimeSeconds', label: 'Tempo (segundos)' },
  { key: 'gainChancePercent', label: 'Chance de ganho (%)' },
  { key: 'gainAmount', label: 'Ganho de skill (pontos)' },
];

function TextFields({ draft, set, specs }: { draft: RecipeDraft; set(d: RecipeDraft): void; specs: readonly FieldSpec[] }) {
  return (
    <>
      {specs.map(({ key, label, numeric }) => (
        <Field key={key} id={`recipe-${key}`} label={label}>
          <Input id={`recipe-${key}`} inputMode={numeric ? 'numeric' : 'decimal'} value={String(draft[key])} onChange={(e) => set({ ...draft, [key]: e.target.value })} />
        </Field>
      ))}
    </>
  );
}

function RecipeForm({ current, catalog, onSave, onNew }: { current: CatalogRecipe | null; catalog: Catalog; onSave(d: RecipeDraft): Promise<boolean>; onNew(): void }) {
  const [draft, setDraft] = useState<RecipeDraft>(recipeDraft(current));
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(recipeDraft(current)), [current, catalog]);
  const { items, skills, tools, stations } = formOptions(catalog, draft);
  const submit = (e: { preventDefault(): void }) => {
    e.preventDefault();
    setBusy(true);
    void onSave(draft).finally(() => setBusy(false));
  };
  return (
    <form className="space-y-3" aria-label="Editar receita" onSubmit={submit}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{current ? `Editar ${current.name}` : 'Nova receita'}</h2>
        {current ? (
          <Button type="button" size="sm" variant="link" onClick={onNew}>
            Nova receita
          </Button>
        ) : null}
      </div>
      {/* Mundo vivo (DEC-48, FR-015): dito antes de gravar, não descoberto depois. */}
      <p className="text-xs text-muted-foreground">Vale para criações novas; quem já está criando termina com a receita do início.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field id="recipe-id" label="Id">
          <Input id="recipe-id" value={draft.id} readOnly={current !== null} placeholder="ex.: iron-axe" onChange={(e) => setDraft({ ...draft, id: e.target.value })} />
        </Field>
        <Field id="recipe-name" label="Nome">
          <Input id="recipe-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field id="recipe-skill" label="Skill">
          <Select id="recipe-skill" value={draft.skillId} options={skills} onChange={(skillId) => setDraft({ ...draft, skillId })} />
        </Field>
        <Field id="recipe-tool" label="Ferramenta exigida">
          <Select id="recipe-tool" value={draft.requiredToolTag} options={tools} onChange={(requiredToolTag) => setDraft({ ...draft, requiredToolTag })} />
        </Field>
        <Field id="recipe-station" label="Estação ao lado">
          <Select id="recipe-station" value={draft.station} options={stations} onChange={(station) => setDraft({ ...draft, station })} />
        </Field>
      </div>
      <InputRows rows={draft.inputs} items={items} onChange={(inputs) => setDraft({ ...draft, inputs })} />
      <div className="grid grid-cols-2 gap-2">
        <Field id="recipe-output" label="Produto">
          <Select id="recipe-output" value={draft.outputItemId} options={[{ value: '', label: '—' }, ...items]} onChange={(outputItemId) => setDraft({ ...draft, outputItemId })} />
        </Field>
        <TextFields draft={draft} set={setDraft} specs={NUMBERS} />
      </div>
      <Button type="submit" disabled={busy}>
        Salvar receita
      </Button>
    </form>
  );
}

/** Editor de Receitas (spec 005 FR-015): receitas vigentes e o formulário de edição ou criação. */
export function RecipesPanel({ catalog, onSave }: RecipesPanelProps) {
  const [editing, setEditing] = useState<string | null>(null);
  // No celular, lista ou formulário, um de cada vez (DEC-55); no desktop (md), lado a lado.
  const [formOpen, setFormOpen] = useState(false);
  const current = editing ? ((catalog.recipes ?? []).find((r) => r.id === editing) ?? null) : null;
  const open = (id: string | null) => {
    setEditing(id);
    setFormOpen(true);
  };
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-4 md:grid-cols-[1fr_360px]">
      <div data-testid="recipes-list" className={`${formOpen ? 'hidden ' : ''}min-h-0 space-y-2 overflow-y-auto md:block`}>
        <Button type="button" size="sm" variant="outline" className="md:hidden" onClick={() => open(null)}>
          Criar receita
        </Button>
        <RecipesTable catalog={catalog} onEdit={open} />
      </div>
      <div data-testid="recipes-form" className={`${formOpen ? '' : 'hidden '}min-h-0 space-y-2 overflow-y-auto md:block`}>
        <Button type="button" variant="link" className="h-auto p-0 md:hidden" onClick={() => setFormOpen(false)}>
          Voltar à lista
        </Button>
        <RecipeForm current={current} catalog={catalog} onSave={onSave} onNew={() => setEditing(null)} />
      </div>
    </div>
  );
}
