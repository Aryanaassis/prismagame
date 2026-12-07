import React from 'react';
import { ShieldCheck, Swords, UserSquare, Trees, Mountain, Leaf, Waves, Package, Store } from 'lucide-react';
import { AxialCoordinates, Player } from '@/lib/types';
import type { TileInfo } from '@/components/game/RegionGrid';
import { mockBuildingTemplates } from '@/lib/data';

interface TileDetailsProps {
  player: Player;
  tileInfo: TileInfo;
  tileCoords: AxialCoordinates;
}

const terrainIcon = (type: TileInfo['type']) => {
  switch (type) {
    case 'forest': return <Trees size={16} data-testid="trees-icon" />;
    case 'mountain': return <Mountain size={16} data-testid="mountain-icon" />;
    case 'plains': return <Leaf size={16} data-testid="leaf-icon" />;
    case 'water': return <Waves size={16} data-testid="waves-icon" />;
    case 'fortress': return <ShieldCheck size={16} data-testid="shield-check-icon" />;
    case 'desert': return <Package size={16} />;
    default: return null;
  }
};

const TileDetails: React.FC<TileDetailsProps> = ({ player, tileInfo, tileCoords }) => {
  const { q, r } = tileCoords;
  const resources = Array.from(new Set(tileInfo.resources));
  const hasResources = resources.length > 0;

  return (
    <div className="text-xs md:text-sm space-y-2 p-2 border rounded mb-2">
      <div className="flex items-center gap-2">
        {terrainIcon(tileInfo.type)}
        <span className="font-semibold">Tile ({q}, {r})</span>
        <span className="text-muted-foreground">• {tileInfo.type}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div className="space-y-1">
          <p className="font-semibold">Recursos</p>
          {hasResources ? (
            <ul className="list-disc list-inside">
              {resources.map((res) => (
                <li key={res}>{res}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nenhum</p>
          )}
        </div>

        <div className="space-y-1">
          <p className="font-semibold">Criatura</p>
          {tileInfo.enemy ? (
            <div className="flex items-center gap-2">
              <Swords size={14} data-testid="swords-icon" />
              <div>
                <p>{tileInfo.enemy.name}</p>
                <p className="text-muted-foreground">HP {tileInfo.enemy.hp} • ATK {tileInfo.enemy.attack} • DEF {tileInfo.enemy.defense}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Nenhuma</p>
          )}
        </div>

        <div className="space-y-1">
          <p className="font-semibold">NPC</p>
          {tileInfo.npc ? (
            <div className="flex items-center gap-2">
              <UserSquare size={14} data-testid="user-square-icon" />
              <div>
                <p>{tileInfo.npc.name}</p>
                <p className="text-muted-foreground">{tileInfo.npc.profession || 'NPC'}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Nenhum</p>
          )}
        </div>

        <div className="space-y-1">
          <p className="font-semibold">Construções</p>
          {tileInfo.isFortress ? (
            <div className="flex items-center gap-2">
              <ShieldCheck size={14} />
              <p>Fortaleza presente</p>
            </div>
          ) : tileInfo.building ? (
            <div className="flex items-center gap-2">
              <Store size={14} />
              <div>
                {(() => {
                  const tmpl = mockBuildingTemplates.find(t => t.id === tileInfo.building?.templateId);
                  return (
                    <>
                      <p>{tmpl?.name || 'Construção'}</p>
                      <p className="text-muted-foreground text-xs">Bioma: {tileInfo.building?.biome}</p>
                      <p className="text-muted-foreground text-xs">Tier: {tileInfo.building?.tier ?? tmpl?.provides?.tier ?? 1}</p>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">Nenhuma</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default TileDetails;