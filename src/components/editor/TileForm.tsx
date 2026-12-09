'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { tileDraft, type RegionCell, type TileDraft } from '@/lib/game-client/editor';
import type { Catalog } from '@/lib/game-client/protocol';

export interface TileFormProps {
  cell: RegionCell;
  catalog: Catalog;
  onSave(draft: TileDraft): Promise<boolean>;
  onDelete(): Promise<boolean>;
}

/** Nome exibido do recurso: o do item que ele produz. */
function resourceLabel(catalog: Catalog, resourceId: string): string {
  const itemId = catalog.resources.find((r) => r.id === resourceId)?.itemId;
  return catalog.items.find((i) => i.id === itemId)?.name ?? resourceId;
}

function TerrainSelect({ catalog, value, onChange }: { catalog: Catalog; value: string; onChange(terrain: string): void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor="terrain">Terreno</Label>
      <select id="terrain" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
        {catalog.biomes.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Objeto sobre o chão (spec 008 FR-009): nenhum ou um do catálogo do servidor. */
function ObjectSelect({ catalog, value, onChange }: { catalog: Catalog; value: string; onChange(object: string): void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor="object">Objeto</Label>
      <select id="object" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Nenhum</option>
        {(catalog.objects ?? []).map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </div>
  );
}

function StockField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange(value: string): void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={`stock-${id}`}>Estoque de {label}</Label>
      <Input id={`stock-${id}`} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

/** Rascunho do hexágono, reiniciado do estado autoritativo quando a casa (ou o que o servidor devolveu) muda. */
function useTileDraft(cell: RegionCell, catalog: Catalog) {
  const resourceIds = catalog.resources.map((r) => r.id);
  const fallbackTerrain = catalog.biomes[0]?.id ?? '';
  const [draft, setDraft] = useState<TileDraft>(() => tileDraft(cell.tile, resourceIds, fallbackTerrain));
  const key = `${cell.coord.q},${cell.coord.r}:${cell.tile ? JSON.stringify(cell.tile) : 'vazio'}`;
  useEffect(() => {
    setDraft(tileDraft(cell.tile, resourceIds, fallbackTerrain));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { draft, setDraft, resourceIds };
}

/** Formulário do hexágono selecionado: terreno, objeto e estoque de cada recurso conhecido. */
export function TileForm({ cell, catalog, onSave, onDelete }: TileFormProps) {
  const { draft, setDraft, resourceIds } = useTileDraft(cell, catalog);
  const [busy, setBusy] = useState(false);
  const run = (action: () => Promise<boolean>) => {
    setBusy(true);
    void action().finally(() => setBusy(false));
  };
  return (
    <form
      className="space-y-3"
      aria-label="Editar hexágono"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => onSave(draft));
      }}
    >
      <h2 className="font-semibold">
        {cell.tile ? 'Hexágono' : 'Novo hexágono'} ({cell.coord.q}, {cell.coord.r})
      </h2>
      <TerrainSelect catalog={catalog} value={draft.terrain} onChange={(terrain) => setDraft({ ...draft, terrain })} />
      <ObjectSelect catalog={catalog} value={draft.object} onChange={(object) => setDraft({ ...draft, object })} />
      {/* Duas colunas de estoque: o formulário cabe sem rolar (DEC-55). */}
      <div className="grid grid-cols-2 gap-2">
        {resourceIds.map((id) => (
          <StockField key={id} id={id} label={resourceLabel(catalog, id)} value={draft.stocks[id] ?? ''} onChange={(v) => setDraft({ ...draft, stocks: { ...draft.stocks, [id]: v } })} />
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {cell.tile ? 'Salvar' : 'Criar'}
        </Button>
        {cell.tile ? (
          <Button type="button" variant="destructive" disabled={busy} onClick={() => run(onDelete)}>
            Apagar
          </Button>
        ) : null}
      </div>
    </form>
  );
}
