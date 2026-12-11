import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { PlayerContext } from '../PlayerContext';
import { mockPlayer } from '@/lib/data';

describe('PlayerContext', () => {
  it('should provide default context values', () => {
    const TestComponent = () => {
      const context = React.useContext(PlayerContext);
      return (
        <div>
          <div data-testid="has-context">{context ? 'yes' : 'no'}</div>
        </div>
      );
    };

    render(<TestComponent />);

    expect(screen.getByTestId('has-context')).toHaveTextContent('no');
  });

  it('should provide player context when wrapped with provider', () => {
    const mockContextValue = {
      player: mockPlayer,
      updatePlayer: jest.fn(),
      setCurrentView: jest.fn(),
      handleMoveToHex: jest.fn(),
      handleLevelUp: jest.fn(),
      quests: [],
      handleUpdateQuests: jest.fn(),
      updateQuestProgress: jest.fn(),
      factions: [],
      playerFactions: [],
      strongholds: [],
      handleCreateFaction: jest.fn(),
      handleJoinFaction: jest.fn(),
      handleLeaveFaction: jest.fn(),
      handleClaimStronghold: jest.fn(),
      handleChallengeStronghold: jest.fn(),
      handleContributeToBattle: jest.fn(),
      updateFaction: jest.fn(),
      updatePlayerFactionStatus: jest.fn(),
      updateStronghold: jest.fn(),
      handleEquipItem: jest.fn(),
      handleUnequipItem: jest.fn(),
      handleCraftItem: jest.fn(),
      handleStartHunting: jest.fn(),
      handleStartHarvesting: jest.fn(),
      handleUseItem: jest.fn(),
      handleSpendAttributePoint: jest.fn(),
      toggleSkillLock: jest.fn(),
      logs: [],
      addLog: jest.fn(),
      chatMessages: [],
      addChatMessage: jest.fn(),
      handleSellItem: jest.fn(),
      items: [],
      updateItem: jest.fn(),
      enemies: [],
      updateEnemy: jest.fn(),
    };

    const TestComponent = () => {
      const context = React.useContext(PlayerContext);
      return (
        <div>
          <div data-testid="player-name">{context?.player?.name}</div>
          <div data-testid="player-level">{context?.player?.level}</div>
        </div>
      );
    };

    render(
      <PlayerContext.Provider value={mockContextValue as unknown as React.ContextType<typeof PlayerContext>}>
        <TestComponent />
      </PlayerContext.Provider>
    );

    expect(screen.getByTestId('player-name')).toHaveTextContent(mockPlayer.name);
    expect(screen.getByTestId('player-level')).toHaveTextContent(mockPlayer.level.toString());
  });
});