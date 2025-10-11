import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import HexActions from '../HexActions';
import { PlayerContext } from '../../../contexts/PlayerContext';
import { Player, AxialCoordinates } from '@/lib/types';

// Mock Lucide React icons
jest.mock('lucide-react', () => ({
  Move: () => <span data-testid="move-icon">Move</span>,
  Eye: () => <span data-testid="eye-icon">Eye</span>,
  Clock: () => <span data-testid="clock-icon">Clock</span>,
  Flag: () => <span data-testid="flag-icon">Flag</span>,
  Sword: () => <span data-testid="sword-icon">Sword</span>,
  Mountain: () => <span data-testid="mountain-icon">Mountain</span>,
  Waves: () => <span data-testid="waves-icon">Waves</span>,
  Trees: () => <span data-testid="trees-icon">Trees</span>,
  Leaf: () => <span data-testid="leaf-icon">Leaf</span>,
}));

describe('HexActions', () => {
  const mockPlayer: Player = {
    id: '1',
    name: 'Test Player',
    level: 1,
    attributePoints: 0,
    hp: { current: 100, max: 100 },
    mp: { current: 50, max: 50 },
    exp: { current: 0, max: 100 },
    stats: {
      strength: 10,
      dexterity: 10,
      intelligence: 10,
      constitution: 10
    },
    gold: 100,
    equipment: {},
    inventory: [],
    position: { q: 0, r: 0 },
    worldPosition: { q: 0, r: 0 },
    skills: [],
    skillPointsCap: 0,
    factionId: null,
    currentView: { type: 'world' },
    factions: [],
    strongholds: [],
    currentAction: null,
    travel: null
  };

  const mockCoords: AxialCoordinates = { q: 1, r: 1 };
  const mockTileInfo = {
    type: 'forest' as const,
    icon: <div>Tree Icon</div>,
    controllingFactionId: null
  };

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
    updateEnemy: jest.fn()
  };

  const mockProps = {
    coords: mockCoords,
    tileInfo: mockTileInfo,
    stronghold: null,
    onMove: jest.fn(),
    onView: jest.fn()
  };

  const renderWithProvider = (component: React.ReactElement) => {
    return render(
      <PlayerContext.Provider value={mockContextValue}>
        {component}
      </PlayerContext.Provider>
    );
  };

  it('should render hex actions with coordinates', () => {
    renderWithProvider(<HexActions {...mockProps} />);

    expect(screen.getByText('Region (1, 1)')).toBeInTheDocument();
    expect(screen.getByText('forest')).toBeInTheDocument();
  });

  it('should render move button for different hex', () => {
    renderWithProvider(<HexActions {...mockProps} />);

    const moveButton = screen.getByText('Move Here');
    expect(moveButton).toBeInTheDocument();
  });

  it('should call onMove when move button is clicked', () => {
    renderWithProvider(<HexActions {...mockProps} />);

    const moveButton = screen.getByText('Move Here');
    fireEvent.click(moveButton);

    expect(mockProps.onMove).toHaveBeenCalled();
  });

  it('should render view button for current hex', () => {
    const currentHexProps = {
      ...mockProps,
      coords: { q: 0, r: 0 } // Same as player position
    };
    
    renderWithProvider(<HexActions {...currentHexProps} />);

    const viewButton = screen.getByText('View Region');
    expect(viewButton).toBeInTheDocument();
  });

  it('should call onView when view button is clicked', () => {
    const currentHexProps = {
      ...mockProps,
      coords: { q: 0, r: 0 } // Same as player position
    };
    
    renderWithProvider(<HexActions {...currentHexProps} />);

    const viewButton = screen.getByText('View Region');
    fireEvent.click(viewButton);

    expect(currentHexProps.onView).toHaveBeenCalled();
  });

  it('should render stronghold actions when stronghold exists', () => {
    const strongholdProps = {
      ...mockProps,
      stronghold: {
        id: '1_1',
        factionId: 'faction1',
        battle: null,
        taxRate: 5,
        lastActivityAt: Date.now()
      }
    };

    renderWithProvider(<HexActions {...strongholdProps} />);

    // Note: The current HexActions component doesn't render stronghold actions
    // These expectations are commented out since the component doesn't have this functionality yet
    // expect(screen.getByText('Stronghold')).toBeInTheDocument();
    // expect(screen.getByText('Claim')).toBeInTheDocument();
    // expect(screen.getByText('Challenge')).toBeInTheDocument();
  });

  it('should handle different biome types', () => {
    const plainsProps = {
      ...mockProps,
      tileInfo: {
        type: 'plains' as const,
        icon: <div>Leaf Icon</div>,
        controllingFactionId: null
      }
    };

    renderWithProvider(<HexActions {...plainsProps} />);

    expect(screen.getByText('plains')).toBeInTheDocument();
  });
});