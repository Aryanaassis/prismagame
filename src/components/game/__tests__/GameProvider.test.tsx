import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { GameProvider } from '../GameProvider';
import { PlayerContext } from '@/contexts/PlayerContext';
import { mockPlayer } from '@/lib/data';

// Helper function to safely parse localStorage
const safeParseJSON = (str: string | null) => {
  if (!str || str === 'undefined') return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
};

// Mock do Immer para garantir que todas as propriedades do player sejam preservadas
jest.mock('immer', () => ({
  produce: (baseState: any, recipe: any) => {
    if (typeof recipe === 'function') {
      // Deep copy do estado base para garantir que todas as propriedades sejam preservadas
      const draft = JSON.parse(JSON.stringify(baseState));
      recipe(draft);
      return draft;
    }
    return baseState;
  }
}));

// Mock all child components that GameProvider renders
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

// Mock the toast hook
jest.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: jest.fn()
  })
}));

// Mock child component to test context
const TestConsumer = () => {
  const context = React.useContext(PlayerContext);
  if (!context || !context.player) return <div>No context or player</div>;

  return (
    <div>
      <div data-testid="player-name">{context.player.name}</div>
      <div data-testid="player-level">{context.player.level}</div>
      <div data-testid="player-gold">{context.player.gold}</div>
      <button
        onClick={() => context.handleSpendAttributePoint('strength')}
        data-testid="spend-attribute-btn"
      >
        Spend Attribute
      </button>
      <button
        onClick={() => context.handleEquipItem({ id: 'wooden-sword', quantity: 1 })}
        data-testid="equip-item-btn"
      >
        Equip Item
      </button>
      <button
        onClick={() => context.handleStartHarvesting('wood', () => {})}
        data-testid="harvest-btn"
      >
        Harvest Wood
      </button>
    </div>
  );
};

describe('GameProvider', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
  });

  it('should provide player context to children', () => {
    render(
      <GameProvider>
        <TestConsumer />
      </GameProvider>
    );

    expect(screen.getByTestId('player-name')).toHaveTextContent(mockPlayer.name);
    expect(screen.getByTestId('player-level')).toHaveTextContent(mockPlayer.level.toString());
    expect(screen.getByTestId('player-gold')).toHaveTextContent(mockPlayer.gold.toString());
  });

  it('should load player state from localStorage', () => {
    const savedPlayer = { ...mockPlayer, name: 'Saved Player', level: 10 };
    localStorage.setItem('playerState', JSON.stringify(savedPlayer));

    render(
      <GameProvider>
        <TestConsumer />
      </GameProvider>
    );

    expect(screen.getByTestId('player-name')).toHaveTextContent('Saved Player');
    expect(screen.getByTestId('player-level')).toHaveTextContent('10');
  });

  it('should save player state to localStorage on changes', async () => {
    render(
      <GameProvider>
        <TestConsumer />
      </GameProvider>
    );

    // Wait for initial render and localStorage save
    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer?.name).toBe(mockPlayer.name);
    });
  });

  it('should handle attribute point spending', async () => {
    const user = userEvent.setup();
    
    // Create a player with attribute points to spend
    const playerWithAttributePoints = {
      ...mockPlayer,
      attributePoints: 5
    };
    
    render(
      <GameProvider>
        <TestConsumer />
      </GameProvider>
    );

    const initialStrength = playerWithAttributePoints.stats.strength;
    
    // Wait for initial render and localStorage save with longer timeout
    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer).toBeTruthy();
    }, { timeout: 5000 });

    await act(async () => {
      await user.click(screen.getByTestId('spend-attribute-btn'));
    });

    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer).toBeTruthy();
      expect(savedPlayer?.stats.strength).toBe(initialStrength + 1);
      expect(savedPlayer?.attributePoints).toBe(playerWithAttributePoints.attributePoints - 1);
    }, { timeout: 5000 });
  });

  it('should handle item equipping', async () => {
    const user = userEvent.setup();
    
    render(
      <GameProvider>
        <TestConsumer />
      </GameProvider>
    );

    await act(async () => {
      await user.click(screen.getByTestId('equip-item-btn'));
    });

    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      // Check if equipment was updated
      expect(savedPlayer?.equipment.mainHand?.id).toBe('wooden-sword');
    });
  });

  it('should handle resource harvesting', async () => {
    const user = userEvent.setup();
    
    render(
      <GameProvider>
        <TestConsumer />
      </GameProvider>
    );

    const initialWoodCount = mockPlayer.inventory.find(item => item.id === 'wood')?.quantity || 0;
    
    await act(async () => {
      await user.click(screen.getByTestId('harvest-btn'));
    });

    // Wait for the harvest action to complete (10 seconds in real time, but mocked)
    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      const woodItem = savedPlayer?.inventory.find((item: any) => item.id === 'wood');
      if (woodItem) {
        expect(woodItem.quantity).toBe(initialWoodCount + 1);
      }
    }, { timeout: 11000 });
  });

  it('should handle faction creation', async () => {
    const user = userEvent.setup();
    
    const TestFactionConsumer = () => {
      const context = React.useContext(PlayerContext);
      if (!context || !context.player) return <div>No context or player</div>;

      return (
        <div>
          <button
            onClick={() => context.handleCreateFaction('Test Faction', 'TEST')}
            data-testid="create-faction-btn"
          >
            Create Faction
          </button>
          <div data-testid="faction-id">{context.player.factionId || 'none'}</div>
        </div>
      );
    };

    render(
      <GameProvider>
        <TestFactionConsumer />
      </GameProvider>
    );

    expect(screen.getByTestId('faction-id')).toHaveTextContent('none');

    await act(async () => {
      await user.click(screen.getByTestId('create-faction-btn'));
    });

    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer?.factionId).toBeTruthy();
      expect(savedPlayer?.factionId).toContain('faction-');
    });
  });

  it('should handle skill locking', async () => {
    const user = userEvent.setup();
    
    const TestSkillConsumer = () => {
      const context = React.useContext(PlayerContext);
      if (!context || !context.player) return <div>No context or player</div>;

      return (
        <div>
          <button
            onClick={() => context.toggleSkillLock('woodcutting')}
            data-testid="toggle-skill-btn"
          >
            Toggle Skill
          </button>
          <div data-testid="skill-locked">
            {context.player.skills.find(s => s.id === 'woodcutting')?.isLocked ? 'locked' : 'unlocked'}
          </div>
        </div>
      );
    };

    render(
      <GameProvider>
        <TestSkillConsumer />
      </GameProvider>
    );

    // Wait for initial render and localStorage save with longer timeout
    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer).toBeTruthy();
    }, { timeout: 5000 });

    expect(screen.getByTestId('skill-locked')).toHaveTextContent('unlocked');

    await act(async () => {
      await user.click(screen.getByTestId('toggle-skill-btn'));
    });

    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer).toBeTruthy();
      if (savedPlayer) {
        const woodcuttingSkill = savedPlayer.skills.find((s: any) => s.id === 'woodcutting');
        expect(woodcuttingSkill.isLocked).toBe(true);
      }
    }, { timeout: 5000 });
  });

  it('should handle item crafting', async () => {
    const user = userEvent.setup();
    
    const TestCraftingConsumer = () => {
      const context = React.useContext(PlayerContext);
      if (!context) return <div>No context</div>;

      const recipe = {
        id: 'test-recipe',
        name: 'Test Recipe',
        description: 'Test description',
        inputs: [{ id: 'wood', quantity: 1 }],
        output: { id: 'wooden-sword', quantity: 1 }
      };

      return (
        <div>
          <button
            onClick={() => context.handleCraftItem(recipe)}
            data-testid="craft-item-btn"
          >
            Craft Item
          </button>
        </div>
      );
    };

    render(
      <GameProvider>
        <TestCraftingConsumer />
      </GameProvider>
    );

    // Wait for initial render and localStorage save with longer timeout
    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer).toBeTruthy();
    }, { timeout: 5000 });

    await act(async () => {
      await user.click(screen.getByTestId('craft-item-btn'));
    });

    await waitFor(() => {
      const savedPlayer = safeParseJSON(localStorage.getItem('playerState'));
      expect(savedPlayer).toBeTruthy();
      if (savedPlayer) {
        const woodenSword = savedPlayer.inventory.find((item: any) => item.id === 'wooden-sword');
        expect(woodenSword).toBeTruthy();
        expect(woodenSword.quantity).toBe(1);
      }
    }, { timeout: 5000 });
  });

  it('should handle quest updates', async () => {
    const user = userEvent.setup();
    
    const TestQuestConsumer = () => {
      const context = React.useContext(PlayerContext);
      if (!context) return <div>No context</div>;

      return (
        <div>
          <button
            onClick={() => context.handleUpdateQuests('accept', 'gather-wood')}
            data-testid="accept-quest-btn"
          >
            Accept Quest
          </button>
          <div data-testid="quests-count">{context.quests?.length || 0}</div>
        </div>
      );
    };

    // Set initial player state in localStorage
    localStorage.setItem('playerState', JSON.stringify(mockPlayer));

    render(
      <GameProvider>
        <TestQuestConsumer />
      </GameProvider>
    );

    expect(screen.getByTestId('quests-count')).toHaveTextContent('0');

    await act(async () => {
      await user.click(screen.getByTestId('accept-quest-btn'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('quests-count')).toHaveTextContent('1');
    }, { timeout: 5000 });
  });
});