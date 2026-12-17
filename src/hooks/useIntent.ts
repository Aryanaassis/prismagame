'use client';
/**
 * Clique esquerdo que age (spec 074 FR-003): de perto, faz na hora; de longe, anda até ao lado e então faz. Uma intenção
 * por vez: outro clique troca, chegar a outro lugar esquece.
 */
import { useCallback, useEffect, useRef } from 'react';
import { hexDistance } from '@/lib/game-client/hex-layout';
import type { Axial, Catalog, CharacterState, Tile } from '@/lib/game-client/protocol';
import { standBeside, type PointerAction } from '@/lib/game-client/pointer-action';

interface IntentDeps {
  readonly character: CharacterState | null;
  readonly catalog: Catalog | null;
  readonly tiles: readonly Tile[];
  move(to: Axial): Promise<void>;
  /** Faz a ação, já ao alcance. */
  act(action: PointerAction): void;
  /** Não há onde ficar para agir ali. */
  onUnreachable(): void;
}

interface Pending {
  readonly action: PointerAction;
  /** O personagem já apareceu andando: a partir daí, parado quer dizer que chegou (ou que parou antes). */
  walking: boolean;
}

export function useIntent(deps: IntentDeps): { run(action: PointerAction): void; forget(): void } {
  const { character } = deps;
  const latest = useRef(deps);
  latest.current = deps;
  const pending = useRef<Pending | null>(null);

  const forget = useCallback(() => { pending.current = null; }, []);
  const run = useCallback((action: PointerAction) => {
    const { character: who, catalog, tiles, move, act, onUnreachable } = latest.current;
    pending.current = null;
    if (!who || !catalog || !action.intent) return;
    if (!action.near || (who.activeJob === null && hexDistance(who.position, action.coord) <= 1)) return act(action);
    const spot = standBeside(action.coord, who, tiles, catalog);
    if (!spot) return onUnreachable();
    pending.current = { action, walking: false };
    void move(spot);
  }, []);

  useEffect(() => {
    const waiting = pending.current;
    if (!waiting || !character) return;
    if (character.activeJob !== null) { waiting.walking = true; return; }
    const close = hexDistance(character.position, waiting.action.coord) <= 1;
    if (!close && !waiting.walking) return;
    pending.current = null;
    if (close) latest.current.act(waiting.action);
  }, [character]);

  return { run, forget };
}
