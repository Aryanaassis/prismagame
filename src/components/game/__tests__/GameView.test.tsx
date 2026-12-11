import React from 'react';
import { render, screen } from '@testing-library/react';
import GameView from '../GameView';
import { PlayerContext } from '../../../contexts/PlayerContext';
import { Player } from '@/lib/types';

// Mock Lucide React icons
jest.mock('lucide-react', () => ({
  Mountain: () => <div data-testid="mountain-icon">Mountain</div>,
  Waves: () => <div data-testid="waves-icon">Waves</div>,
  Trees: () => <div data-testid="trees-icon">Trees</div>,
  Leaf: () => <div data-testid="leaf-icon">Leaf</div>,
  User: () => <div data-testid="user-icon">User</div>,
  Sun: () => <div data-testid="sun-icon">Sun</div>,
  Snowflake: () => <div data-testid="snowflake-icon">Snowflake</div>,
  Move: () => <div data-testid="move-icon">Move</div>,
  Clock: () => <div data-testid="clock-icon">Clock</div>,
  X: () => <div data-testid="x-icon">X</div>,
  Flame: () => <div data-testid="flame-icon">Flame</div>,
}));

// Mock child components
jest.mock('../RegionView', () => {
  return function MockRegionView() {
    return <div data-testid="region-view">Region View</div>;
  };
});

jest.mock('../BottomBar', () => {
  return function MockBottomBar() {
    return <div data-testid="bottom-bar">Bottom Bar</div>;
  };
});

jest.mock('../MobileSheet', () => {
  return function MockMobileSheet() {
    return <div data-testid="mobile-sheet">Mobile Sheet</div>;
  };
});

jest.mock('../HexActions', () => {
  return function MockHexActions() {
    return <div data-testid="hex-actions">Hex Actions</div>;
  };
});

describe('GameView', () => {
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

  const mockContextValue = {
    player: mockPlayer,
    updatePlayer: jest.fn(),
    setCurrentView: jest.fn(),
    handleMoveToHex: jest.fn(),
    handleMoveWithinRegion: jest.fn(),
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
    panOffset: { x: 0, y: 0 },
    hasDragged: false,
    onPanStart: jest.fn(),
    onPanMove: jest.fn(),
    onPanEnd: jest.fn()
  };

  const renderWithProvider = (component: React.ReactElement) => {
    return render(
      <PlayerContext.Provider value={mockContextValue as unknown as React.ContextType<typeof PlayerContext>}>
        {component}
      </PlayerContext.Provider>
    );
  };

  it('should render the game view with hex grid', () => {
    renderWithProvider(<GameView {...mockProps} />);

    expect(screen.getByText('Sua posição: (0, 0). Arraste para explorar.')).toBeInTheDocument();
    
    // Should render multiple hex tiles
    const hexTiles = screen.getAllByText(/Trees|Leaf/);
    expect(hexTiles.length).toBeGreaterThan(0);
  });

  it('should render the main game container', () => {
    renderWithProvider(<GameView {...mockProps} />);

    const gameContainer = screen.getByText('Sua posição: (0, 0). Arraste para explorar.');
    expect(gameContainer).toBeInTheDocument();
  });

  it('should render the game content area', () => {
    renderWithProvider(<GameView {...mockProps} />);

    const gameContent = screen.getByText('Sua posição: (0, 0). Arraste para explorar.');
    expect(gameContent).toBeInTheDocument();
  });
});