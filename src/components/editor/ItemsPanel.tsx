'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ATTRIBUTE_LABEL, ITEM_TYPES, itemDraft, type ItemDraft } from '@/lib/game-client/editor';
import type { Catalog, CatalogItem } from '@/lib/game-client/protocol';
import { formatKg } from '@/lib/game-client/view-model';

export interface ItemsPanelProps {
  catalog: Catalog;
  onSave(draft: ItemDraft): Promise<boolean>;
}

function ItemsTable({ items, onEdit }: { items: readonly CatalogItem[]; onEdit(id: string): void }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1">Id</th>
          <th>Nome</th>
          <th>Tipo</th>
          <th>Peso</th>
          <th>Ferramenta</th>
          <th>Combate</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} className="border-t">
            <td className="py-1 font-mono">{item.id}</td>
            <td>{item.name}</td>
            <td>{item.type}</td>
            <td>{formatKg(item.weightGrams)}</td>
            <td>{item.toolTag ?? '—'}</td>
            <td>{combatText(item)}</td>
            <td>
              <Button size="sm" variant="ghost" onClick={() => onEdit(item.id)}>
                Editar
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "dano 8 (Destreza)" ou "armadura 60" (spec 006 FR-009); "—" para o item sem combate. */
function combatText(item: CatalogItem): string {
  if (item.weaponDamage) return `dano ${item.weaponDamage.toLocaleString('pt-BR')} (${ATTRIBUTE_LABEL[item.weaponAttribute ?? ''] ?? item.weaponAttribute})`;
  return item.armorValue ? `armadura ${item.armorValue.toLocaleString('pt-BR')}` : '—';
}

/** Arma (dano e atributo) ou armadura: o servidor recusa os dois juntos. */
function CombatFields({ draft, set }: { draft: ItemDraft; set(d: ItemDraft): void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <TextField name="weaponDamage" label="Dano da arma (opcional)" draft={draft} set={set} placeholder="ex.: 8" />
      <div className="space-y-1">
        <Label htmlFor="item-weaponAttribute">Atributo da arma</Label>
        <select id="item-weaponAttribute" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={draft.weaponAttribute} onChange={(e) => set({ ...draft, weaponAttribute: e.target.value })}>
          <option value="">—</option>
          {Object.entries(ATTRIBUTE_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <TextField name="armorValue" label="Armadura (opcional)" draft={draft} set={set} placeholder="ex.: 60" />
    </div>
  );
}

function TextField({ name, label, draft, set, ...rest }: { name: keyof ItemDraft; label: string; draft: ItemDraft; set(d: ItemDraft): void; readOnly?: boolean; placeholder?: string }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={`item-${name}`}>{label}</Label>
      <Input id={`item-${name}`} value={draft[name]} onChange={(e) => set({ ...draft, [name]: e.target.value })} {...rest} />
    </div>
  );
}

function ItemForm({ current, catalog, onSave, onNew }: { current: CatalogItem | null; catalog: Catalog; onSave(d: ItemDraft): Promise<boolean>; onNew(): void }) {
  const [draft, setDraft] = useState<ItemDraft>(itemDraft(current));
  const [busy, setBusy] = useState(false);
  useEffect(() => setDraft(itemDraft(current)), [current, catalog]);
  const submit = (e: { preventDefault(): void }) => {
    e.preventDefault();
    setBusy(true);
    void onSave(draft).finally(() => setBusy(false));
  };
  return (
    <form className="space-y-3" aria-label="Editar item" onSubmit={submit}>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{current ? `Editar ${current.name}` : 'Novo item'}</h2>
        {current ? (
          <Button type="button" size="sm" variant="link" onClick={onNew}>
            Novo item
          </Button>
        ) : null}
      </div>
      {/* Campos em duas colunas: o formulário cabe sem rolar (DEC-55). */}
      <div className="grid grid-cols-2 gap-2">
        <TextField name="id" label="Id" draft={draft} set={setDraft} readOnly={current !== null} placeholder="ex.: iron-axe" />
        <TextField name="name" label="Nome" draft={draft} set={setDraft} />
        <div className="space-y-1">
          <Label htmlFor="item-type">Tipo</Label>
          <select id="item-type" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value })}>
            {ITEM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <TextField name="weightGrams" label="Peso (gramas)" draft={draft} set={setDraft} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TextField name="toolTag" label="Etiqueta de ferramenta (opcional)" draft={draft} set={setDraft} placeholder="ex.: axe" />
        <TextField name="toolSpeed" label="Velocidade da ferramenta (opcional)" draft={draft} set={setDraft} placeholder="ex.: 1,15" />
      </div>
      <CombatFields draft={draft} set={setDraft} />
      <Button type="submit" disabled={busy}>
        Salvar item
      </Button>
    </form>
  );
}

/** Editor de Itens (Cap. V): lista do catálogo vigente e formulário de edição ou criação. */
export function ItemsPanel({ catalog, onSave }: ItemsPanelProps) {
  const [editing, setEditing] = useState<string | null>(null);
  // No celular, lista ou formulário, um de cada vez (DEC-55); no desktop (md), lado a lado.
  const [formOpen, setFormOpen] = useState(false);
  const current = editing ? (catalog.items.find((i) => i.id === editing) ?? null) : null;
  const open = (id: string | null) => {
    setEditing(id);
    setFormOpen(true);
  };
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-4 md:grid-cols-[1fr_320px]">
      {/* Catálogo de tamanho não limitado: a tabela é a rolagem permitida, na própria área. */}
      <div data-testid="items-list" className={`${formOpen ? 'hidden ' : ''}min-h-0 space-y-2 overflow-y-auto md:block`}>
        <Button type="button" size="sm" variant="outline" className="md:hidden" onClick={() => open(null)}>
          Criar item
        </Button>
        <ItemsTable items={catalog.items} onEdit={open} />
      </div>
      <div data-testid="items-form" className={`${formOpen ? '' : 'hidden '}min-h-0 space-y-2 overflow-y-auto md:block`}>
        <Button type="button" variant="link" className="h-auto p-0 md:hidden" onClick={() => setFormOpen(false)}>
          Voltar à lista
        </Button>
        <ItemForm current={current} catalog={catalog} onSave={onSave} onNew={() => setEditing(null)} />
      </div>
    </div>
  );
}
