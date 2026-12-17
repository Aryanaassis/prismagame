'use client';
/**
 * Aba "Criar" do Inventário (spec 005 FR-013; DEC-56 Q8): receitas com insumos (tenho / preciso), tempo, chance e o
 * motivo quando não dá. É só dica: o servidor valida, retira os insumos e sorteia.
 */
import { Button } from '@/components/ui/button';
import { ItemIcon } from './ItemIcon';
import { type CraftRow, craftRows, formatChance } from '@/lib/game-client/craft-view';
import type { Catalog, CharacterState } from '@/lib/game-client/protocol';
import { errorMessage, formatSeconds } from '@/lib/game-client/view-model';

/** O motivo do bloqueio; a estação diz qual objeto falta (spec 054 FR-006). */
const blockText = (row: CraftRow) => (row.blocked === 'NEEDS_STATION' ? `Precisa de ${row.stationName} ao lado.` : row.blocked ? errorMessage(row.blocked) : '');

function RecipeCard({ row, onCraft }: { row: CraftRow; onCraft(recipeId: string): void }) {
  return (
    <li aria-label={row.name} className="space-y-1 rounded-md border px-2 py-1.5">
      <div className="flex items-center gap-2">
        <ItemIcon itemId={row.outputItemId} className="h-8 w-8 shrink-0 rounded-sm bg-[#17110c] p-0.5" />
        <span className="flex-1 truncate font-medium">{row.outputQuantity > 1 ? `${row.name} ×${row.outputQuantity}` : row.name}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{`${formatSeconds(row.durationMs)} · chance ${formatChance(row.chance)}${row.stationName ? ` · na ${row.stationName}` : ''}`}</span>
      </div>
      <p className="flex flex-wrap gap-x-3 text-xs tabular-nums">
        {row.inputs.map((i) => (
          <span key={i.itemId} className={`inline-flex items-center gap-1 ${i.have < i.need ? 'text-destructive' : 'text-muted-foreground'}`}><ItemIcon itemId={i.itemId} className="h-4 w-4" />{`${i.name} ${i.have}/${i.need}`}</span>
        ))}
      </p>
      <div className="flex items-center gap-2">
        <span className="flex-1 text-xs text-muted-foreground">{blockText(row)}</span>
        <Button type="button" size="sm" className="h-7" variant={row.blocked ? 'secondary' : 'default'} disabled={row.blocked !== null} aria-label={`Criar ${row.name}`} onClick={() => onCraft(row.id)}>
          Criar
        </Button>
      </div>
    </li>
  );
}

export function CraftPanel({ character, catalog, nearby, onCraft }: { character: CharacterState; catalog: Catalog | null; nearby?: ReadonlySet<string>; onCraft(recipeId: string): void }) {
  const rows = craftRows(character, catalog, nearby);
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma receita conhecida.</p>;
  return (
    // Lista de tamanho não limitado (as receitas crescem com o conteúdo): rolagem só aqui dentro (DEC-55).
    <ul aria-label="Receitas" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto text-sm">
      {rows.map((row) => (
        <RecipeCard key={row.id} row={row} onCraft={onCraft} />
      ))}
    </ul>
  );
}
