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
    <Card>
      {/* Arte placeholder (DEC-24); biomas sem arte mostram só o texto. */}
      {biome.image ? <img src={biome.image} alt={`Paisagem: ${biome.name}`} className="h-24 w-full rounded-t-lg object-cover" /> : null}
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          {terrainLabel(tile.terrain)} ({tile.coord.q}, {tile.coord.r})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {actions.length === 0 ? <p className="text-sm text-muted-foreground">Longe demais para agir aqui.</p> : null}
        {actions.map((a) => (
          <div key={a.kind === 'gather' ? a.resourceId : 'move'}>
            <Button className="w-full" disabled={!a.enabled} onClick={() => (a.kind === 'gather' ? onGather(a.resourceId) : onMove(tile))}>
              {a.label}
            </Button>
            {a.hint ? <p className="mt-1 text-xs text-muted-foreground">{a.hint}</p> : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function InventoryPanel({ character, catalog }: { character: CharacterState; catalog: Catalog | null }) {
  const entries = Object.entries(character.inventory);
  const name = (id: string) => catalog?.items.find((i) => i.id === id)?.name ?? id;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Inventário</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Progress value={Math.min(100, (character.inventoryWeightCurrent / character.inventoryWeightMax) * 100)} aria-label="Peso do inventário" />
        <p className="text-xs text-muted-foreground">
          {formatKg(character.inventoryWeightCurrent)} / {formatKg(character.inventoryWeightMax)}
        </p>
        <ul className="text-sm">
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
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Habilidades</CardTitle>
      </CardHeader>
      <CardContent>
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

