import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { GameProvider } from '../GameProvider';
import { PlayerContext } from '@/contexts/PlayerContext';
import { mockPlayer } from '@/lib/data';

// Mock child components that GameProvider renders to simplify testing
jest.mock('@/components/game/PlayerProfilePanel', () => ({
  __esModule: true,
  default: ({ player }: { player: any }) => <div data-testid="player-profile">Player Profile: {player?.name || 'Unknown'}</div>
}));

jest.mock('@/components/game/StatsPanel', () => ({
  __esModule: true,
  default: ({ player, onSpendAttributePoint }: { player: any, onSpendAttributePoint: any }) => (
    <div data-testid="stats-panel">
      Stats Panel: {player?.name || 'Unknown'}
      <button onClick={() => onSpendAttributePoint('strength')}>Add Strength</button>
    </div>
  )
}));

jest.mock('@/components/game/SkillsPanel', () => ({
  __esModule: true,
  default: ({ player, onToggleLock }: { player: any, onToggleLock: any }) => (
    <div data-testid="skills-panel">
      Skills Panel: {player?.name || 'Unknown'}
      <button onClick={() => onToggleLock('mining')}>Toggle Mining</button>
    </div>
  )
}));

jest.mock('@/components/game/QuestsPanel', () => ({
  __esModule: true,
  default: ({ quests, playerQuests, onUpdateQuests }: { quests: any, playerQuests: any, onUpdateQuests: any }) => (
    <div data-testid="quests-panel">
      Quests Panel
      <button onClick={() => onUpdateQuests('accept', 'quest-1')}>Accept Quest</button>
    </div>
  )
}));

// Mock the toast hook to avoid side effects
jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: jest.fn()
  })
}));

// Helper to safely parse localStorage
const safeParseJSON = (str: string | null) => {
  if (!str || str === 'undefined') return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
};

const TestUseAntidoteConsumer = () => {
  const context = React.useContext(PlayerContext);
  if (!context || !context.player) return <div>No context or player</div>;

  return (
    <button
      onClick={() => context.handleUseItem({ id: 'anti-venom-potion', quantity: 1 })}
      data-testid="use-antidote-btn"
    >
      Use Antidote
    </button>
  );
};

describe('Anti-venom potion usage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('cures poison, grants temporary resistance, heals, and consumes item', async () => {
    const user = userEvent.setup();

    // Seed player poisoned with one anti-venom in inventory and slightly damaged
    const seededPlayer = {
      ...mockPlayer,
      hp: { current: 45, max: 50 },
      ailments: { poisoned: true },
      inventory: [...mockPlayer.inventory, { id: 'anti-venom-potion', quantity: 1 }]
    };
    localStorage.setItem('playerState', JSON.stringify(seededPlayer));

    render(
      <GameProvider>
        <TestUseAntidoteConsumer />
      </GameProvider>
    );

    const start = Date.now();

    const btn = await screen.findByTestId('use-antidote-btn');
    await act(async () => {
      await user.click(btn);
    });

    await waitFor(() => {
      const saved = safeParseJSON(localStorage.getItem('playerState')) as typeof seededPlayer | null;
      expect(saved).toBeTruthy();
      if (!saved) return;

      // Poison cured
      expect(saved.ailments.poisoned).toBe(false);

      // Temporary poison resistance applied ~3 minutes
      const resistUntil = (saved.ailments as any).poisonResistUntil as number | undefined;
      expect(resistUntil).toBeDefined();
      expect(typeof resistUntil).toBe('number');
      // within ~3 minutes from click time (allow small drift)
      const expected = start + 3 * 60 * 1000;
      expect(resistUntil).toBeGreaterThan(expected - 2000);
      expect(resistUntil).toBeLessThan(expected + 2000);

      // Healed by 8, capped at max
      expect(saved.hp.current).toBe(50);

      // Item consumed (removed from inventory)
      const invAntidote = saved.inventory.find((i: any) => i.id === 'anti-venom-potion');
      expect(invAntidote).toBeUndefined();
    }, { timeout: 5000 });
  });
});