// src/components/game/HexActions.tsx
'use client';

import { Button } from '@/components/ui/button';
import { Eye, Move, Clock, Route } from 'lucide-react';
import { AxialCoordinates, StrongholdClaim } from '@/lib/types';
import { BiomeType, getTileInfo } from './GameView';
import { usePlayer } from '@/contexts/PlayerContext';
import { getSpeedMultiplier, getEncumbrancePenalty } from '@/lib/player-speed';
import { getWorldTimePerHexMinutes } from '@/components/game/movement';

interface HexActionsProps {
  coords: AxialCoordinates;
  tileInfo: { type: BiomeType };
  stronghold: StrongholdClaim | null | undefined;
  // Novo fluxo: traçar caminho e iniciar movimento
  onTracePath?: () => void;
  onStartTravel?: () => void;
  // Compatibilidade legada: mover diretamente
  onMove?: () => void;
  onView: () => void;
}

const HexActions = ({ coords, tileInfo, stronghold, onTracePath, onStartTravel, onMove, onView }: HexActionsProps) => {
  const { player, strongholds } = usePlayer();
  const isPlayerAtHex = player.worldPosition.q === coords.q && player.worldPosition.r === coords.r;
  const canInteract = !player.travel;

  let inactivityText = 'Untouched';
  if (stronghold?.lastActivityAt) {
      const days = Math.floor((Date.now() - stronghold.lastActivityAt) / (1000 * 60 * 60 * 24));
      inactivityText = `Inactive for ${days} days`;
  }
  
  const from = player.worldPosition;
  const to = coords;
  const distance = Math.max(Math.abs(from.q - to.q), Math.abs(from.r - to.r), Math.abs(-from.q-from.r - (-to.q-to.r)));
  const destinationTileInfo = getTileInfo(to.q, to.r, strongholds);
  const timePerHex = getWorldTimePerHexMinutes(destinationTileInfo.type);
  const speedMultiplier = getSpeedMultiplier(player);
  const travelTimeInMinutes = (distance * timePerHex) / Math.max(1, speedMultiplier);


  return (
    <div className="flex flex-col gap-2 p-2">
      <div className="border-b pb-2 mb-2 text-center">
        <p className="font-bold">Region ({coords.q}, {coords.r})</p>
        <p className="text-sm capitalize text-muted-foreground">{tileInfo.type}</p>
        {!isPlayerAtHex && (
          <p className="text-[10px] text-muted-foreground">
            {(() => {
              const enc = getEncumbrancePenalty(player);
              const encText = enc > 0 ? `, encumbrance: -${Math.round(enc * 100)}%` : '';
              return `Velocidade: x${player.settings?.devInfiniteSpeed ? '∞' : Math.max(1, speedMultiplier).toFixed(2)}${encText}, terreno: ${destinationTileInfo.type} ${timePerHex.toFixed(1)} min/hex`;
            })()}
          </p>
        )}
         {!isPlayerAtHex && travelTimeInMinutes > 0 && (
          <p className="text-xs text-accent flex items-center justify-center gap-1 mt-1">
            <Clock size={12}/> {travelTimeInMinutes.toFixed(1)} min travel
          </p>
        )}
      </div>
      {!isPlayerAtHex && (
        <div className="flex gap-2">
          {onTracePath && onStartTravel ? (
            <>
              <Button size="sm" onClick={onTracePath} disabled={!canInteract}>
                <Route className="mr-2" /> Traçar Caminho até aqui
              </Button>
              <Button size="sm" variant="secondary" onClick={onStartTravel} disabled={!canInteract}>
                <Move className="mr-2" /> Iniciar Movimento
              </Button>
            </>
          ) : (
            <Button size="sm" onClick={onMove} disabled={!canInteract}>
              <Move className="mr-2" /> Move Here
            </Button>
          )}
        </div>
      )}
      {isPlayerAtHex && (
        <Button size="sm" variant="secondary" onClick={onView} disabled={!canInteract}>
          <Eye className="mr-2" /> View Region
        </Button>
      )}
    </div>
  );
};

export default HexActions;
