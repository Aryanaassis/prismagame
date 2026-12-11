import { render, screen } from '@testing-library/react';
import { resolveShortcut } from '../desktop-shortcuts';
import { jobActionLabel, vfxForEvent } from '../vfx';
import { FloatingEffects } from '@/components/play/FloatingEffects';
import type { Catalog, GameEvent } from '../protocol';

const CAT: Catalog = {
  items: [{ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null }],
  resources: [],
  biomes: [],
  moveTimeMs: 3000,
};

const ev = (eventId: number, type: GameEvent['type'], payload: Record<string, unknown>): GameEvent => ({
  eventId,
  type,
  characterId: 'c1',
  jobId: 'j1',
  occurredAt: 100,
  payload,
});

describe('vfx & QoL (spec 039)', () => {
  it('traduz rótulos de ações e atalho C para Social', () => {
    expect(jobActionLabel('GATHER')).toBe('Coletando');
    expect(jobActionLabel('MOVE')).toBe('Caminhando');
    expect(jobActionLabel('CRAFT')).toBe('Forjando');
    expect(resolveShortcut({ key: 'c' })).toEqual({ kind: 'toggle', screen: 'social' });
  });

  it('gera popups VFX para coleta, forja, moedas, skill e golpe PvP', () => {
    const gather = vfxForEvent(ev(1, 'ACTION_COMPLETED', { itemId: 'wood', quantity: 2, skillGain: 1 }), CAT);
    expect(gather.map((p) => p.text)).toEqual(['+2 Madeira', '▲ +0.1']);

    const craft = vfxForEvent(ev(2, 'ACTION_COMPLETED', { outputItemId: 'wood', quantity: 1 }), CAT);
    expect(craft[0]).toMatchObject({ text: '✦ 1 Madeira', tone: 'craft' });

    const pvp = vfxForEvent(ev(3, 'PVP_HIT', { damage: 18, coinLoot: 25 }), CAT);
    expect(pvp.map((p) => p.text)).toEqual(['⚔️ -18 HP', '+25 moedas']);
  });

  it('FloatingEffects exibe apenas eventos novos após a montagem', () => {
    const first = ev(10, 'ACTION_COMPLETED', { itemId: 'wood', quantity: 1 });
    const { rerender } = render(<FloatingEffects events={[first]} catalog={CAT} />);
    expect(screen.queryByTestId('floating-vfx')).toBeNull();

    const second = ev(11, 'ACTION_COMPLETED', { itemId: 'wood', quantity: 3 });
    rerender(<FloatingEffects events={[second, first]} catalog={CAT} />);
    expect(screen.getByText('+3 Madeira')).toBeInTheDocument();
  });
});
