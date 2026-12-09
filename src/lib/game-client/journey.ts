/**
 * Jornada Inaugural (Manifesto Cap. III Art. 3; spec 004 FR-016). Puro: o que brilha e o que pisca, a partir dos
 * eventos do servidor e das telas abertas. Nenhum texto de tutorial: só luz. O estado "já visto" fica no cliente,
 * por personagem (`journeyKey`).
 */
import type { Axial, GameEvent, Tile } from './protocol';

export type Mark = 'idle' | 'pending' | 'done';

export interface JourneyState {
  /** A primeira ação apaga o brilho do primeiro olhar. */
  readonly introDone: boolean;
  readonly inventory: Mark;
  readonly skills: Mark;
}

export const JOURNEY_START: JourneyState = { introDone: false, inventory: 'idle', skills: 'idle' };

export function journeyKey(characterId: string): string {
  return `prismma.journey.v1.${characterId}`;
}

const MARKS: readonly unknown[] = ['idle', 'pending', 'done'];

export function parseJourney(raw: string | null): JourneyState {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<JourneyState> | null;
    if (v && typeof v.introDone === 'boolean' && MARKS.includes(v.inventory) && MARKS.includes(v.skills)) return { introDone: v.introDone, inventory: v.inventory!, skills: v.skills! };
  } catch {
    // texto corrompido: recomeça
  }
  return JOURNEY_START;
}

/** Vizinhos na ordem fixa, leste primeiro, no sentido anti-horário (grade axial). */
const NEIGHBOURS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

/** Primeiro vizinho com algum recurso: o hexágono que o primeiro olhar destaca. */
export function introTarget(tiles: readonly Tile[], position: Axial): Axial | null {
  for (const d of NEIGHBOURS) {
    const coord = { q: position.q + d.q, r: position.r + d.r };
    const tile = tiles.find((t) => t.coord.q === coord.q && t.coord.r === coord.r);
    if (tile && Object.values(tile.resources).some((n) => n > 0)) return coord;
  }
  return null;
}

const arm = (mark: Mark, when: boolean): Mark => (mark === 'idle' && when ? 'pending' : mark);
const num = (v: unknown) => (typeof v === 'number' ? v : 0);

export function onEvent(state: JourneyState, event: GameEvent): JourneyState {
  if (event.type === 'ACTION_CANCELLED') return state;
  const gathered = event.type === 'ACTION_COMPLETED' && num(event.payload.quantity) > 0;
  const next: JourneyState = {
    introDone: true,
    inventory: arm(state.inventory, gathered),
    skills: arm(state.skills, gathered && num(event.payload.skillGain) > 0),
  };
  const same = next.introDone === state.introDone && next.inventory === state.inventory && next.skills === state.skills;
  return same ? state : next;
}

/** Abrir a tela marca o aviso como visto. */
export function onOpen(state: JourneyState, screen: string): JourneyState {
  if (screen === 'inventory' && state.inventory === 'pending') return { ...state, inventory: 'done' };
  if (screen === 'skills' && state.skills === 'pending' && state.inventory !== 'pending') return { ...state, skills: 'done' };
  return state;
}

/** O que chama a atenção agora. Skills só pisca depois de o Inventário ser visto (Art. 3: "Ao fechar, …"). */
export function attention(state: JourneyState): { intro: boolean; inventory: boolean; skills: boolean } {
  return { intro: !state.introDone, inventory: state.inventory === 'pending', skills: state.skills === 'pending' && state.inventory !== 'pending' };
}
