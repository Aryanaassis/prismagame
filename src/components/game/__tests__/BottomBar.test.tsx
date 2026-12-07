import React from 'react';
import { render, screen } from '@testing-library/react';
import BottomBar from '../BottomBar';
import { PlayerContext } from '@/contexts/PlayerContext';

// Mock child components to simplify testing
jest.mock('../EquipmentInventoryPanel', () => () => <div data-testid="equipment-panel">Equipment Panel</div>);
jest.mock('../ChatPanel', () => () => <div data-testid="chat-panel">Chat Panel</div>);
jest.mock('../ActionLogPanel', () => () => <div data-testid="action-log-panel">Action Log Panel</div>);
jest.mock('../SkillsPanel', () => () => <div data-testid="skills-panel">Skills Panel</div>);
jest.mock('../CraftingPanel', () => () => <div data-testid="crafting-panel">Crafting Panel</div>);
jest.mock('../QuestsPanel', () => () => <div data-testid="quests-panel">Quests Panel</div>);

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Swords: () => <div data-testid="swords-icon">Swords</div>,
  MessageSquare: () => <div data-testid="message-icon">Message</div>,
  ScrollText: () => <div data-testid="scroll-text-icon">ScrollText</div>,
  Star: () => <div data-testid="star-icon">Star</div>,
  Hammer: () => <div data-testid="hammer-icon">Hammer</div>,
  Scroll: () => <div data-testid="scroll-icon">Scroll</div>,
  FlaskConical: () => <div data-testid="flask-conical-icon">FlaskConical</div>,
}));

// Mock data
jest.mock('@/lib/data', () => ({
  mockQuests: [
    { id: 'quest-1', title: 'Test Quest 1' },
    { id: 'quest-2', title: 'Test Quest 2' },
  ],
}));

const mockPlayerContext = {
  player: {
    id: 'player-1',
    name: 'Test Player',
    level: 1,
    xp: 0,
    maxXp: 100,
    health: 100,
    maxHealth: 100,
    energy: 100,
    maxEnergy: 100,
    factionId: 'faction-1',
    currentView: 'region',
    position: { q: 0, r: 0 },
    attributes: {
      strength: 10,
      dexterity: 10,
      intelligence: 10,
      constitution: 10,
      wisdom: 10,
      charisma: 10,
    },
    attributePoints: 0,
    equipment: {
      weapon: null,
      armor: null,
      accessory: null,
    },
    inventory: [],
    skills: [],
    unlockedSkills: [],
    activeEffects: [],
  },
  quests: [],
  handleUpdateQuests: jest.fn(),
  handleEquipItem: jest.fn(),
  handleUnequipItem: jest.fn(),
  handleCraftItem: jest.fn(),
  handleUseItem: jest.fn(),
};

const MockPlayerProvider = ({ children, value = mockPlayerContext }: { children: React.ReactNode; value?: any }) => (
  <PlayerContext.Provider value={value}>
    {children}
  </PlayerContext.Provider>
);

describe('BottomBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render all tab triggers', () => {
    render(
      <MockPlayerProvider>
        <BottomBar />
      </MockPlayerProvider>
    );

    expect(screen.getByText('Equipment')).toBeInTheDocument();
    expect(screen.getByText('Crafting')).toBeInTheDocument();
    expect(screen.getByText('Quests')).toBeInTheDocument();
    expect(screen.getByText('Chat')).toBeInTheDocument();
    expect(screen.getByText('Logs')).toBeInTheDocument();
  });

  it('should render equipment panel by default', () => {
    render(
      <MockPlayerProvider>
        <BottomBar />
      </MockPlayerProvider>
    );

    expect(screen.getByTestId('equipment-panel')).toBeInTheDocument();
  });

  it('should render all tab icons', () => {
    render(
      <MockPlayerProvider>
        <BottomBar />
      </MockPlayerProvider>
    );

    expect(screen.getByTestId('swords-icon')).toBeInTheDocument();
    expect(screen.getByTestId('hammer-icon')).toBeInTheDocument();
    expect(screen.getByTestId('scroll-icon')).toBeInTheDocument();
    expect(screen.getByTestId('message-icon')).toBeInTheDocument();
    expect(screen.getByTestId('scroll-text-icon')).toBeInTheDocument();
    expect(screen.getByTestId('flask-conical-icon')).toBeInTheDocument();
  });

  it('should handle missing player context gracefully', () => {
    // This test ensures the component doesn't crash if context is missing
    // The actual error handling is done by the usePlayer hook
    expect(() => {
      render(<BottomBar />);
    }).toThrow('usePlayer must be used within a GameProvider');
  });
});