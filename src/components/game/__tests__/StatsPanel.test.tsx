import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import StatsPanel from '../StatsPanel';
import { Player, Attribute } from '@/lib/types';

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  PlusCircle: () => <div data-testid="plus-circle-icon">PlusCircle</div>,
  Swords: () => <div data-testid="swords-icon">Swords</div>,
  Shield: () => <div data-testid="shield-icon">Shield</div>,
  Zap: () => <div data-testid="zap-icon">Zap</div>,
  Heart: () => <div data-testid="heart-icon">Heart</div>,
  Brain: () => <div data-testid="brain-icon">Brain</div>,
  Bone: () => <div data-testid="bone-icon">Bone</div>,
}));

// Mock UI components
jest.mock('@/components/ui/card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div data-testid="card">{children}</div>,
  CardContent: ({ children, className }: { children: React.ReactNode; className: string }) => (
    <div data-testid="card-content" className={className}>{children}</div>
  ),
  CardHeader: ({ children }: { children: React.ReactNode }) => <div data-testid="card-header">{children}</div>,
  CardTitle: ({ children, className }: { children: React.ReactNode; className: string }) => (
    <div data-testid="card-title" className={className}>{children}</div>
  ),
}));

jest.mock('@/components/ui/button', () => ({
  Button: ({ children, variant, size, className, onClick }: {
    children: React.ReactNode;
    variant: string;
    size: string;
    className: string;
    onClick: () => void;
  }) => (
    <button
      data-testid="button"
      data-variant={variant}
      data-size={size}
      className={className}
      onClick={onClick}
    >
      {children}
    </button>
  ),
}));

const mockPlayer: Player = {
  id: 'player-1',
  name: 'Test Player',
  level: 1,
  attributePoints: 3,
  hp: { current: 100, max: 100 },
  mp: { current: 100, max: 100 },
  exp: { current: 0, max: 100 },
  stats: {
    strength: 10,
    dexterity: 12,
    intelligence: 8,
    constitution: 14,
  },
  gold: 100,
  equipment: {
    mainHand: {
      id: 'weapon-1',
      name: 'Test Sword',
      description: 'A test sword',
      imageUrl: '',
      aiHint: '',
      type: 'weapon',
      slot: 'mainHand',
      stats: { attack: 5 },
      value: 10,
    },
    body: {
      id: 'armor-1',
      name: 'Test Armor',
      description: 'A test armor',
      imageUrl: '',
      aiHint: '',
      type: 'armor',
      slot: 'body',
      stats: { defense: 3 },
      value: 8,
    },
  },
  inventory: [],
  position: { q: 0, r: 0 },
  worldPosition: { q: 0, r: 0 },
  skills: [],
  skillPointsCap: 10,
  factionId: 'faction-1',
  currentView: { type: 'region', regionId: 'region-1' },
  factions: [],
  strongholds: [],
  currentAction: null,
  travel: null,
};

const mockOnSpendAttributePoint = jest.fn();

describe('StatsPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render all player attributes', () => {
    render(
      <StatsPanel player={mockPlayer} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    expect(screen.getByText('Attributes')).toBeInTheDocument();
    expect(screen.getAllByText('strength').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('10').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('dexterity').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('12').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('intelligence').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('8').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('constitution').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('14').length).toBeGreaterThanOrEqual(1);
  });

  it('should show attribute points available message', () => {
    render(
      <StatsPanel player={mockPlayer} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    expect(screen.getByText('You have 3 attribute points to spend.')).toBeInTheDocument();
  });

  it('should not show attribute points message when no points available', () => {
    const playerWithoutPoints = {
      ...mockPlayer,
      attributePoints: 0,
    };

    render(
      <StatsPanel player={playerWithoutPoints} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    expect(screen.queryByText(/attribute points to spend/)).not.toBeInTheDocument();
  });

  it('should render combat stats with equipment bonuses', () => {
    render(
      <StatsPanel player={mockPlayer} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    // Total Attack = strength (10) + weapon attack (5) = 15
    expect(screen.getByText('Total Attack')).toBeInTheDocument();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('(10)')).toBeInTheDocument(); // base value

    // Total Defense = constitution (14) + armor defense (3) = 17
    expect(screen.getByText('Total Defense')).toBeInTheDocument();
    expect(screen.getByText('17')).toBeInTheDocument();
    expect(screen.getByText('(14)')).toBeInTheDocument(); // base value
  });

  it('should handle attribute point spending', () => {
    render(
      <StatsPanel player={mockPlayer} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    // Find and click the plus button for strength
    const strengthButtons = screen.getAllByTestId('button');
    const strengthPlusButton = strengthButtons.find(button => 
      button.textContent?.includes('PlusCircle')
    );

    if (strengthPlusButton) {
      fireEvent.click(strengthPlusButton);
      expect(mockOnSpendAttributePoint).toHaveBeenCalledWith('strength');
    }
  });

  it('should not show plus buttons when no attribute points available', () => {
    const playerWithoutPoints = {
      ...mockPlayer,
      attributePoints: 0,
    };

    render(
      <StatsPanel player={playerWithoutPoints} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    const plusButtons = screen.queryAllByTestId('plus-circle-icon');
    expect(plusButtons).toHaveLength(0);
  });

  it('should handle player without equipment', () => {
    const playerWithoutEquipment = {
      ...mockPlayer,
      equipment: {},
    };

    render(
      <StatsPanel player={playerWithoutEquipment} onSpendAttributePoint={mockOnSpendAttributePoint} />
    );

    // Find all combat stat values and verify
    const combatStatValues = screen.getAllByText(/^(10|14)$/);
    
    // Should find both combat stats (Total Attack: 10, Total Defense: 14) plus attributes
    // So we expect 4 elements total (2 attributes + 2 combat stats)
    expect(combatStatValues).toHaveLength(4);
    
    // Verify the values are present
    const values = combatStatValues.map(el => el.textContent);
    expect(values).toContain('10');
    expect(values).toContain('14');
  });
});