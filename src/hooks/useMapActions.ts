'use client';
/** Liga o ponteiro do mapa à sessão (spec 074 FR-003): o que o clique faria em cada hexágono e quem executa. */
import { useCallback, useRef, useState } from 'react';
import { pointerAction, type PointerAction } from '@/lib/game-client/pointer-action';
import type { Axial, Tile } from '@/lib/game-client/protocol';
import type { GameSession } from './useGame';
import { useIntent } from './useIntent';

/** A janela de itens aberta: o baú de um hexágono, o porão de um barco ou a banca de um mercador. */
export type OpenWindow = { readonly kind: 'chest' | 'trade' | 'talk'; readonly at: Axial } | { readonly kind: 'hold'; readonly vesselId: string };

export interface MapActions {
  actionAt(tile: Tile): PointerAction | null;
  run(action: PointerAction): void;
  /** Esquece a ação que esperava a chegada (o jogador mandou fazer outra coisa). */
  forget(): void;
  readonly window: OpenWindow | null;
  open(window: OpenWindow | null): void;
}

export function useMapActions(session: GameSession, onCraft: () => void): MapActions {
  const { character, catalog, viewport } = session;
  const [window, open] = useState<OpenWindow | null>(null);

  const act = ({ intent, coord }: PointerAction): void => {
    switch (intent?.kind) {
      case 'move': return void session.move(coord, intent.level ?? character?.level);
      case 'gather': return void session.gather(intent.resourceId, coord);
      case 'hunt': return void session.hunt(intent.creatureId);
      case 'attack': return void session.pvpAttack(intent.characterId);
      case 'explore': return void session.explore(intent.portalId);
      case 'dungeon': return void (intent.portalId === null ? session.leaveDungeon() : session.enterDungeon(intent.portalId));
      case 'chest':
      case 'trade': return open({ kind: intent.kind, at: coord });
      case 'craft': return onCraft();
      default: return undefined;
    }
  };

  // sem lugar livre ao lado, pede-se o próprio hexágono: o servidor diz por que não dá
  const coordOf = useRef<Axial>({ q: 0, r: 0 });
  const { run: start, forget } = useIntent({ character, catalog, tiles: viewport?.tiles ?? [], move: (to) => session.move(to, character?.level), act, onUnreachable: () => void session.move(coordOf.current, character?.level) });

  const actionAt = useCallback((tile: Tile): PointerAction | null => {
    if (!character || !catalog) return null;
    const others = viewport?.characters?.filter((c) => c.characterId !== character.id);
    return pointerAction({ tile, character, catalog, fauna: viewport?.fauna, characters: others, portals: viewport?.portals });
  }, [character, catalog, viewport?.fauna, viewport?.characters, viewport?.portals]);

  const run = useCallback((action: PointerAction) => { coordOf.current = action.coord; start(action); }, [start]);
  return { actionAt, run, forget, window, open };
}
