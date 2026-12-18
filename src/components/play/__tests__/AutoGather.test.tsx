import { act, fireEvent, render, screen } from '@testing-library/react';
import { ActiveActions } from '../ActivityPanels';
import { HexMap } from '../HexMap';
import { createGameApi, type FetchLike } from '@/lib/game-client/api';
import { GATHER_LABEL, cycleGather, gatherChoice, gatherMode } from '@/lib/game-client/gather-mode';
import { resolveShortcut } from '@/lib/game-client/desktop-shortcuts';
import { journalEntry } from '@/lib/game-client/journal';
import type { CharacterState } from '@/lib/game-client/protocol';

const JOB = { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: { q: 1, r: 0 }, startedAt: 0, completesAt: 6000, auto: 'roam' as const };
const HERO = { id: 'c1', name: 'Ana', position: { q: 0, r: 0 }, isOnline: true, skills: [], inventory: {}, inventoryWeightCurrent: 0, inventoryWeightMax: 30_000, activeJob: JOB } as unknown as CharacterState;
const calls: string[] = [];
const OK = { ok: true, status: 200, text: async () => '{}' } as unknown as Response;
const recorder: FetchLike = async (url, init) => { calls.push(`${init?.method} ${url} ${init?.body ?? ''}`); return OK; };
const event = (reason: string) => ({ eventId: 1, type: 'AUTO_STOPPED' as const, characterId: 'c1', jobId: 'x', occurredAt: 0, payload: { resourceId: 'wood', reason } });

describe('coleta automática na tela (spec 079)', () => {
  beforeEach(() => localStorage.clear());

  it('o modo gira entre um golpe, até acabar e itinerante, guarda no aparelho e vai ao servidor', () => {
    const start = gatherChoice();
    const order = [start];
    for (let i = 0; i < 3; i++) { cycleGather(); order.push(gatherChoice()); }
    expect(order.slice(0, 3)).toEqual(['once', 'repeat', 'roam'].slice(['once', 'repeat', 'roam'].indexOf(start)).concat(['once', 'repeat', 'roam']).slice(0, 3));
    expect(order[3]).toBe(start);
    while (gatherChoice() !== 'roam') cycleGather();
    expect(gatherMode()).toBe('roam');
    expect(localStorage.getItem('prismma.coleta')).toBe('roam');
    while (gatherChoice() !== 'once') cycleGather();
    expect(gatherMode()).toBeUndefined();
    expect(resolveShortcut({ key: 'F' })).toEqual({ kind: 'gather' });
  });

  it('o botão do mapa mostra e troca o modo', () => {
    while (gatherChoice() !== 'once') cycleGather();
    render(<HexMap tiles={[]} position={{ q: 0, r: 0 }} selected={null} onSelect={jest.fn()} runBlocked={null} />);
    const button = screen.getByRole('button', { name: 'Modo de coleta' });
    expect(button).toHaveAttribute('title', GATHER_LABEL.once);
    act(() => { fireEvent.click(button); });
    expect(button).toHaveAttribute('title', GATHER_LABEL.repeat);
  });

  it('a faixa diz que é itinerante e oferece parar; o diário diz por que parou', () => {
    const onStop = jest.fn();
    render(<ActiveActions character={HERO} catalog={null} now={0} onStop={onStop} />);
    expect(screen.getByText('· itinerante')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Parar a coleta automática/ }));
    expect(onStop).toHaveBeenCalled();
    expect(journalEntry(event('TIRED'), null)?.text).toBe('Coleta automática parou: sem vigor para seguir (descanse ou coma)');
    expect(journalEntry(event('MISSING_SKILL'), null)?.text).toBe('Coleta automática parou: você não tem a habilidade necessária.');
  });

  it('a API manda o modo só quando há e para pela rota própria', async () => {
    const api = createGameApi(recorder);
    await api.gather('c1', 'wood', { q: 1, r: 0 });
    await api.gather('c1', 'wood', { q: 1, r: 0 }, 'repeat');
    await api.stopAuto!('c1');
    expect(calls).toEqual([
      'POST /v1/characters/c1/actions/gather {"resourceId":"wood","target":{"q":1,"r":0}}',
      'POST /v1/characters/c1/actions/gather {"resourceId":"wood","target":{"q":1,"r":0},"mode":"repeat"}',
      'POST /v1/characters/c1/actions/stop ',
    ]);
  });
});
