import { JOURNEY_START, attention, currentJourneyStep, dismissJourney, introTarget, journeyKey, onEvent, onOpen, parseJourney } from '../journey';
import type { GameEvent, Tile } from '../protocol';

const ev = (type: GameEvent['type'], payload: GameEvent['payload'] = {}): GameEvent => ({ eventId: 1, type, characterId: 'c1', jobId: 'j', occurredAt: 0, payload });
const tile = (q: number, r: number, resources: Record<string, number> = {}): Tile => ({ coord: { q, r }, terrain: 'PLAINS', resources });
const gathered = ev('ACTION_COMPLETED', { itemId: 'wood', quantity: 3, skillGain: 1 });

describe('Jornada Inaugural (spec 004 FR-016; Manifesto Cap. III Art. 3)', () => {
  it('estado por personagem, guardado no cliente; texto inválido volta ao começo', () => {
    expect(journeyKey('c1')).toBe('prismma.journey.v1.c1');
    expect(parseJourney(null)).toEqual(JOURNEY_START);
    expect(parseJourney('{quebrado')).toEqual(JOURNEY_START);
    expect(parseJourney('{"introDone":1}')).toEqual(JOURNEY_START);
    const saved = { introDone: true, inventory: 'pending', skills: 'done' };
    expect(parseJourney(JSON.stringify(saved))).toEqual(saved);
  });

  it('primeiro olhar: brilho no personagem e num vizinho com recurso (ordem fixa, leste primeiro)', () => {
    const tiles = [tile(0, 0, { wood: 5 }), tile(0, 1, { stone: 2 }), tile(1, 0, { wood: 0 }), tile(-1, 1, { herb: 1 }), tile(2, 0, { wood: 9 })];
    expect(introTarget(tiles, { q: 0, r: 0 })).toEqual({ q: -1, r: 1 });
    expect(introTarget([tile(0, 0, { wood: 5 }), tile(2, 0, { wood: 9 })], { q: 0, r: 0 })).toBeNull();
    expect(attention(JOURNEY_START)).toEqual({ intro: true, inventory: false, skills: false });
  });

  it('a primeira ação apaga o brilho; a 1ª coleta faz o Inventário piscar; Skills espera o Inventário ser aberto', () => {
    const started = onEvent(JOURNEY_START, ev('ACTION_STARTED', { resourceId: 'wood' }));
    expect(attention(started)).toEqual({ intro: false, inventory: false, skills: false });
    const after = onEvent(started, gathered);
    expect(after).toEqual({ introDone: true, inventory: 'pending', skills: 'pending' });
    expect(attention(after)).toEqual({ intro: false, inventory: true, skills: false });
    const opened = onOpen(after, 'inventory');
    expect(attention(opened)).toEqual({ intro: false, inventory: false, skills: true });
    const seen = onOpen(opened, 'skills');
    expect(seen).toEqual({ introDone: true, inventory: 'done', skills: 'done' });
    // depois de visto, uma nova coleta não pisca mais nada
    expect(onEvent(seen, gathered)).toBe(seen);
  });

  it('coleta sem rendimento, viagem e cancelamento não contam como 1ª coleta; abrir antes da hora não marca nada', () => {
    const dry = onEvent(JOURNEY_START, ev('ACTION_COMPLETED', { itemId: 'wood', quantity: 0, skillGain: 0 }));
    expect(dry).toEqual({ ...JOURNEY_START, introDone: true });
    expect(onEvent(JOURNEY_START, ev('ACTION_COMPLETED', { to: { q: 1, r: 0 } })).inventory).toBe('idle');
    expect(onEvent(JOURNEY_START, ev('ACTION_CANCELLED', { reason: 'OFFLINE' }))).toBe(JOURNEY_START);
    expect(onOpen(JOURNEY_START, 'inventory')).toBe(JOURNEY_START);
    expect(onOpen(JOURNEY_START, 'map')).toBe(JOURNEY_START);
    // coleta que rende item sem subir skill: só o Inventário
    expect(onEvent(JOURNEY_START, ev('ACTION_COMPLETED', { itemId: 'wood', quantity: 1, skillGain: 0 })).skills).toBe('idle');
  });

  it('spec 035: avança pelos 5 marcos orgânicos (Coletar -> Inventário/Skills -> Forjar -> Caçar/Negociar -> Social/Clã) e permite dispensar', () => {
    expect(currentJourneyStep(JOURNEY_START)?.step).toBe(1);
    let s = onEvent(JOURNEY_START, gathered);
    expect(currentJourneyStep(s)?.step).toBe(2);
    s = onOpen(onOpen(s, 'inventory'), 'skills');
    expect(currentJourneyStep(s)?.step).toBe(3);

    s = onEvent(s, ev('ACTION_COMPLETED', { recipeId: 'stone-axe', success: true, itemId: 'stone-axe', quantity: 1 }));
    expect(currentJourneyStep(s)?.step).toBe(4);

    s = onEvent(s, ev('ACTION_COMPLETED', { trade: { side: 'sell', itemId: 'wood', quantity: 1, gross: 10, fee: 1 } }));
    expect(currentJourneyStep(s)?.step).toBe(5);

    const done = onOpen(s, 'social');
    expect(currentJourneyStep(done)).toBeNull();
    expect(parseJourney(JSON.stringify(done))).toEqual(done);

    // Dispensar oculta o guia em qualquer passo
    const dismissed = dismissJourney(JOURNEY_START);
    expect(currentJourneyStep(dismissed)).toBeNull();
    expect(parseJourney(JSON.stringify(dismissed))).toEqual(dismissed);
  });
});
