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
