'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { JOURNEY_START, attention, currentJourneyStep, dismissJourney, journeyKey, onEvent, onOpen, parseJourney, type JourneyState } from '@/lib/game-client/journey';
import type { GameEvent } from '@/lib/game-client/protocol';

function load(characterId: string | null): JourneyState {
  if (!characterId || typeof window === 'undefined') return JOURNEY_START;
  try {
    return parseJourney(window.localStorage.getItem(journeyKey(characterId)));
  } catch {
    return JOURNEY_START; // armazenamento bloqueado (navegação privada): a jornada vale só nesta sessão
  }
}

function save(characterId: string, state: JourneyState) {
  try {
    window.localStorage.setItem(journeyKey(characterId), JSON.stringify(state));
  } catch {
    // idem: sem armazenamento, nada a fazer
  }
}

/**
 * Jornada Inaugural (spec 004 FR-016) ligada à sessão: aplica cada evento uma vez, marca a tela aberta como vista e
 * guarda o estado por personagem no navegador.
 */
export function useJourney(characterId: string | null, events: readonly GameEvent[], screen: string) {
  const [journey, setJourney] = useState(() => ({ id: characterId, state: load(characterId) }));
  const applied = useRef(new Set<number>());
  if (journey.id !== characterId) {
    applied.current = new Set();
    setJourney({ id: characterId, state: load(characterId) });
  }
  useEffect(() => {
    // mais antigo primeiro: a ordem em que aconteceram
    const fresh = events.filter((e) => e.characterId === characterId && !applied.current.has(e.eventId)).reverse();
    fresh.forEach((e) => applied.current.add(e.eventId));
    setJourney((j) => {
      if (j.id !== characterId) return j;
      const state = onOpen(fresh.reduce(onEvent, j.state), screen);
      return state === j.state ? j : { ...j, state };
    });
  }, [events, screen, characterId]);
  useEffect(() => {
    if (journey.id) save(journey.id, journey.state);
  }, [journey]);
  const dismiss = useCallback(() => {
    setJourney((j) => ({ ...j, state: dismissJourney(j.state) }));
  }, []);
  return { ...attention(journey.state), step: currentJourneyStep(journey.state), dismiss };
}
