'use client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import type { Catalog, CharacterState, Tile } from '@/lib/game-client/protocol';
import { biomeStyle } from '@/lib/game-client/biomes';
import { formatKg, formatSkill, skillLabel, tileActions } from '@/lib/game-client/view-model';
import { terrainLabel } from './HexMap';


export function TileMenu({ tile, character, catalog, onGather, onMove }: {
  tile: Tile;
  character: CharacterState;
  catalog: Catalog;
  onGather(resourceId: string): void;
  onMove(tile: Tile): void;
}) {
  const actions = tileActions(tile, character, catalog);
  const biome = biomeStyle(tile.terrain);
  return (
    <section aria-label="Hexágono selecionado" className="space-y-2 rounded-lg border bg-card p-3">
      <div className="flex items-center gap-3">
        {/* Arte placeholder (DEC-24) em miniatura, para caber na tela (DEC-55); biomas sem arte mostram só o texto. */}
        {biome.image ? <img src={biome.image} alt={`Paisagem: ${biome.name}`} className="h-10 w-14 shrink-0 rounded object-cover" /> : null}
        <h2 className="font-headline text-base font-semibold">
          {terrainLabel(tile.terrain)} ({tile.coord.q}, {tile.coord.r})
        </h2>
      </div>
      <div className="space-y-2">
        {actions.length === 0 ? <p className="text-sm text-muted-foreground">Longe demais para agir aqui.</p> : null}
        {actions.map((a) => (
          <div key={a.kind === 'gather' ? a.resourceId : 'move'}>
            <Button className="h-9 w-full" disabled={!a.enabled} onClick={() => (a.kind === 'gather' ? onGather(a.resourceId) : onMove(tile))}>
              {a.label}
            </Button>
            {a.hint ? <p className="mt-0.5 text-xs text-muted-foreground">{a.hint}</p> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

export function InventoryPanel({ character, catalog }: { character: CharacterState; catalog: Catalog | null }) {
  const entries = Object.entries(character.inventory);
  const name = (id: string) => catalog?.items.find((i) => i.id === id)?.name ?? id;
  return (
    <Card className="flex min-h-0 flex-1 flex-col">
      <CardHeader className="p-3 pb-2">
        <CardTitle className="text-base">Inventário</CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-2 p-3 pt-0">
        <Progress value={Math.min(100, (character.inventoryWeightCurrent / character.inventoryWeightMax) * 100)} aria-label="Peso do inventário" />
        <p className="text-xs text-muted-foreground">
          {formatKg(character.inventoryWeightCurrent)} / {formatKg(character.inventoryWeightMax)}
        </p>
        {/* Lista de tamanho não limitado: rolagem permitida pela DEC-55, só dentro da área do inventário. */}
        <ul className="min-h-0 flex-1 overflow-y-auto text-sm">
          {entries.map(([id, qty]) => (
            <li key={id} className="flex justify-between">
              <span>{name(id)}</span>
              <span>×{qty}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function SkillsPanel({ character, onToggleLock }: { character: CharacterState; onToggleLock(skillId: string, isLocked: boolean): void }) {
  return (
    <Card>
      <CardHeader className="p-3 pb-2">
        <CardTitle className="text-base">Habilidades</CardTitle>
      </CardHeader>
      <CardContent className="p-3 pt-0">
        <ul className="space-y-2 text-sm">
          {character.skills.map((s) => (
            <li key={s.skillId} className="flex items-center justify-between gap-2">
              <span>{skillLabel(s.skillId)}</span>
              <span className="tabular-nums">{formatSkill(s.value)}</span>
              <Switch
                checked={s.isLocked}
                aria-label={`Travar ${skillLabel(s.skillId)}`}
                onCheckedChange={(checked) => onToggleLock(s.skillId, checked)}
              />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

