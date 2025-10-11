import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import CraftingPanel from '../CraftingPanel';
import { usePlayer } from '@/contexts/PlayerContext';
import { mockRecipes } from '@/lib/data';
import { Player, Recipe } from '@/lib/types';

// Mock the usePlayer hook
jest.mock('@/contexts/PlayerContext', () => ({
  usePlayer: jest.fn(),
}));

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ src, alt, width, height, className, 'data-ai-hint': dataAiHint }: { 
    src: string; 
    alt: string; 
    width: number; 
    height: number; 
    className: string;
    'data-ai-hint': string;
  }) => (
    <img 
      data-testid="item-image"
      src={src} 
      alt={alt} 
      width={width} 
      height={height} 
      className={className}
      data-ai-hint={dataAiHint}
    />
  ),
}));

// Mock UI components
jest.mock('@/components/ui/card', () => ({
  Card: ({ children }: { children: React.ReactNode }) => <div data-testid="card">{children}</div>,
  CardContent: ({ children }: { children: React.ReactNode }) => <div data-testid="card-content">{children}</div>,
  CardHeader: ({ children }: { children: React.ReactNode }) => <div data-testid="card-header">{children}</div>,
  CardTitle: ({ children, className }: { children: React.ReactNode; className: string }) => (
    <div data-testid="card-title" className={className}>{children}</div>
  ),
}));

jest.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }: { 
    children: React.ReactNode; 
    onClick: () => void;
    disabled?: boolean;
  }) => (
    <button data-testid="craft-button" onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
}));

jest.mock('@/components/ui/tooltip', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <div data-testid="tooltip">{children}</div>,
  TooltipContent: ({ children }: { children: React.ReactNode }) => <div data-testid="tooltip-content">{children}</div>,
  TooltipProvider: ({ children }: { children: React.ReactNode }) => <div data-testid="tooltip-provider">{children}</div>,
  TooltipTrigger: ({ children, asChild }: { children: React.ReactNode; asChild?: boolean }) => (
    <div data-testid="tooltip-trigger">{children}</div>
  ),
}));

jest.mock('@/components/ui/scroll-area', () => ({
  ScrollArea: ({ children }: { children: React.ReactNode }) => <div data-testid="scroll-area">{children}</div>,
}));

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Hammer: () => <div data-testid="hammer-icon">Hammer</div>,
  CheckCircle: () => <div data-testid="check-circle-icon">CheckCircle</div>,
  XCircle: () => <div data-testid="x-circle-icon">XCircle</div>,
}));

// Mock data
jest.mock('@/lib/data', () => ({
  mockRecipes: [
    {
      id: 'recipe-1',
      name: 'Test Recipe',
      description: 'A test recipe',
      inputs: [
        { id: 'wood', quantity: 5 },
        { id: 'stone', quantity: 3 },
      ],
      output: { id: 'stone-sword', quantity: 1 },
    },
    {
      id: 'recipe-2',
      name: 'Another Recipe',
      description: 'Another test recipe',
      inputs: [
        { id: 'iron-ore', quantity: 10 },
      ],
      output: { id: 'iron-sword', quantity: 1 },
    },
  ],
}));

const mockUsePlayer = usePlayer as jest.MockedFunction<typeof usePlayer>;

describe('CraftingPanel', () => {
  const mockPlayer: Player = {
    id: 'player-1',
    name: 'Test Player',
    level: 1,
    attributePoints: 0,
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
    equipment: {},
    inventory: [
      { id: 'wood', quantity: 10 },
      { id: 'stone', quantity: 5 },
      { id: 'iron-ore', quantity: 2 },
    ],
    position: { q: 0, r: 0 },
    worldPosition: { q: 0, r: 0 },
    skills: [],
    skillPointsCap: 10,
    factionId: null,
    currentView: { type: 'region', regionId: 'region-1' },
    factions: [],
    strongholds: [],
    currentAction: null,
    travel: null,
  };

  const mockItems = [
    {
      id: 'wood',
      name: 'Wood',
      description: 'A piece of wood',
      imageUrl: '/wood.png',
      aiHint: 'wood material',
      type: 'resource' as const,
      value: 1,
    },
    {
      id: 'stone',
      name: 'Stone',
      description: 'A piece of stone',
      imageUrl: '/stone.png',
      aiHint: 'stone material',
      type: 'resource' as const,
      value: 2,
    },
    {
      id: 'iron-ore',
      name: 'Iron Ore',
      description: 'Iron ore',
      imageUrl: '/iron-ore.png',
      aiHint: 'iron material',
      type: 'resource' as const,
      value: 5,
    },
    {
      id: 'stone-sword',
      name: 'Stone Sword',
      description: 'A stone sword',
      imageUrl: '/stone-sword.png',
      aiHint: 'weapon',
      type: 'weapon' as const,
      slot: 'mainHand' as const,
      stats: { attack: 5 },
      value: 20,
    },
    {
      id: 'iron-sword',
      name: 'Iron Sword',
      description: 'An iron sword',
      imageUrl: '/iron-sword.png',
      aiHint: 'weapon',
      type: 'weapon' as const,
      slot: 'mainHand' as const,
      stats: { attack: 8 },
      value: 40,
    },
  ];

  const mockOnCraft = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePlayer.mockReturnValue({
      items: mockItems,
    } as any);
  });

  it('should render all recipes', () => {
    render(<CraftingPanel player={mockPlayer} onCraft={mockOnCraft} />);

    expect(screen.getByText('Crafting')).toBeInTheDocument();
    expect(screen.getByText('Test Recipe')).toBeInTheDocument();
    expect(screen.getByText('Another Recipe')).toBeInTheDocument();
  });

  it('should render craft buttons', () => {
    render(<CraftingPanel player={mockPlayer} onCraft={mockOnCraft} />);

    const craftButtons = screen.getAllByTestId('craft-button');
    expect(craftButtons).toHaveLength(2);
    expect(craftButtons[0]).toHaveTextContent('Craft');
    expect(craftButtons[1]).toHaveTextContent('Craft');
  });

  it('should enable craft button when player has required items', () => {
    render(<CraftingPanel player={mockPlayer} onCraft={mockOnCraft} />);

    const craftButtons = screen.getAllByTestId('craft-button');
    // First recipe should be craftable (has wood: 10/5, stone: 5/3)
    expect(craftButtons[0]).not.toBeDisabled();
    // Second recipe should not be craftable (has iron-ore: 2/10)
    expect(craftButtons[1]).toBeDisabled();
  });

  it('should call onCraft when craft button is clicked', () => {
    render(<CraftingPanel player={mockPlayer} onCraft={mockOnCraft} />);

    const craftButtons = screen.getAllByTestId('craft-button');
    fireEvent.click(craftButtons[0]);

    expect(mockOnCraft).toHaveBeenCalledWith(mockRecipes[0]);
  });

  it('should render item requirements with correct status', () => {
    render(<CraftingPanel player={mockPlayer} onCraft={mockOnCraft} />);

    // First recipe requirements
    expect(screen.getByText('5x Wood')).toBeInTheDocument();
    expect(screen.getByText('3x Stone')).toBeInTheDocument();

    // Second recipe requirements
    expect(screen.getByText('10x Iron Ore')).toBeInTheDocument();
  });

  it('should render item images', () => {
    render(<CraftingPanel player={mockPlayer} onCraft={mockOnCraft} />);

    const images = screen.getAllByTestId('item-image');
    expect(images).toHaveLength(2); // One for each recipe output
  });

  it('should handle player without required items', () => {
    const playerWithoutItems = {
      ...mockPlayer,
      inventory: [
        { id: 'wood', quantity: 2 }, // Not enough for first recipe
        { id: 'stone', quantity: 1 }, // Not enough for first recipe
        { id: 'iron-ore', quantity: 5 }, // Not enough for second recipe
      ],
    };

    render(<CraftingPanel player={playerWithoutItems} onCraft={mockOnCraft} />);

    const craftButtons = screen.getAllByTestId('craft-button');
    // Both recipes should be disabled
    expect(craftButtons[0]).toBeDisabled();
    expect(craftButtons[1]).toBeDisabled();
  });

  it('should handle empty inventory', () => {
    const playerWithEmptyInventory = {
      ...mockPlayer,
      inventory: [],
    };

    render(<CraftingPanel player={playerWithEmptyInventory} onCraft={mockOnCraft} />);

    const craftButtons = screen.getAllByTestId('craft-button');
    // Both recipes should be disabled
    expect(craftButtons[0]).toBeDisabled();
    expect(craftButtons[1]).toBeDisabled();
  });
});