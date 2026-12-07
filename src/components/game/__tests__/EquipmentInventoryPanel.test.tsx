import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import EquipmentInventoryPanel from '../EquipmentInventoryPanel';
import { usePlayer } from '@/contexts/PlayerContext';
import { Player, Item, InventoryItem } from '@/lib/types';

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
  Card: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="card" className={className}>{children}</div>
  ),
  CardContent: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="card-content" className={className}>{children}</div>
  ),
  CardHeader: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="card-header" className={className}>{children}</div>
  ),
  CardTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="card-title" className={className}>{children}</div>
  ),
}));

jest.mock('@/components/ui/button', () => ({
  Button: ({ children, variant, size, onClick }: { 
    children: React.ReactNode; 
    variant: string; 
    size: string; 
    onClick: () => void;
  }) => (
    <button data-testid="button" data-variant={variant} data-size={size} onClick={onClick}>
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
  ScrollArea: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-testid="scroll-area" className={className}>{children}</div>
  ),
}));

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Dices: () => <div data-testid="dices-icon">Dices</div>,
  HelpCircle: () => <div data-testid="help-circle-icon">HelpCircle</div>,
  Shield: () => <div data-testid="shield-icon">Shield</div>,
  Shirt: () => <div data-testid="shirt-icon">Shirt</div>,
  Swords: () => <div data-testid="swords-icon">Swords</div>,
  Footprints: () => <div data-testid="footprints-icon">Footprints</div>,
  Bot: () => <div data-testid="bot-icon">Bot</div>,
  Gem: () => <div data-testid="gem-icon">Gem</div>,
  ShieldOff: () => <div data-testid="shield-off-icon">ShieldOff</div>,
}));

// Mock utils
jest.mock('@/lib/utils', () => ({
  cn: (...classes: string[]) => classes.filter(Boolean).join(' '),
}));

const mockUsePlayer = usePlayer as jest.MockedFunction<typeof usePlayer>;

describe('EquipmentInventoryPanel', () => {
  const mockPlayer: Player = {
    id: 'player-1',
    name: 'Test Player',
    level: 5,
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
    equipment: {
      mainHand: {
        id: 'sword-1',
        name: 'Iron Sword',
        description: 'A sharp iron sword',
        imageUrl: '/sword.png',
        aiHint: 'weapon',
        type: 'weapon',
        slot: 'mainHand',
        stats: { attack: 8 },
        value: 40,
      },
      body: {
        id: 'armor-1',
        name: 'Leather Armor',
        description: 'Basic leather armor',
        imageUrl: '/armor.png',
        aiHint: 'armor',
        type: 'armor',
        slot: 'body',
        stats: { defense: 3 },
        value: 20,
      },
    },
    inventory: [
      { id: 'potion-1', quantity: 3 },
      { id: 'shield-1', quantity: 1 },
      { id: 'ring-1', quantity: 1 },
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

  const mockItems: Item[] = [
    {
      id: 'potion-1',
      name: 'Health Potion',
      description: 'Restores 50 HP',
      imageUrl: '/potion.png',
      aiHint: 'consumable',
      type: 'consumable',
      effects: { heal: 50 },
      value: 10,
    },
    {
      id: 'shield-1',
      name: 'Wooden Shield',
      description: 'A basic wooden shield',
      imageUrl: '/shield.png',
      aiHint: 'shield',
      type: 'shield',
      slot: 'offHand',
      stats: { defense: 2 },
      value: 15,
    },
    {
      id: 'ring-1',
      name: 'Silver Ring',
      description: 'A magical silver ring',
      imageUrl: '/ring.png',
      aiHint: 'accessory',
      type: 'accessory',
      slot: 'ring1',
      value: 50,
    },
    {
      id: 'sword-1',
      name: 'Iron Sword',
      description: 'A sharp iron sword',
      imageUrl: '/sword.png',
      aiHint: 'weapon',
      type: 'weapon',
      slot: 'mainHand',
      stats: { attack: 8 },
      value: 40,
    },
    {
      id: 'armor-1',
      name: 'Leather Armor',
      description: 'Basic leather armor',
      imageUrl: '/armor.png',
      aiHint: 'armor',
      type: 'armor',
      slot: 'body',
      stats: { defense: 3 },
      value: 20,
    },
  ];

  const mockOnEquip = jest.fn();
  const mockOnUnequip = jest.fn();
  const mockOnUse = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePlayer.mockReturnValue({
      items: mockItems,
    } as any);
  });

  it('should render equipment and inventory sections', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    expect(screen.getByText('Equipment')).toBeInTheDocument();
    expect(screen.getByText('Inventory (Backpack)')).toBeInTheDocument();
  });

  it('should render equipped items', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    // Should render equipped items
    expect(screen.getByLabelText('Iron Sword')).toBeInTheDocument();
    expect(screen.getByLabelText('Leather Armor')).toBeInTheDocument();
  });

  it('should render inventory items', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    // Should render inventory items
    expect(screen.getByLabelText('Health Potion')).toBeInTheDocument();
    expect(screen.getByLabelText('Wooden Shield')).toBeInTheDocument();
    expect(screen.getByLabelText('Silver Ring')).toBeInTheDocument();
  });

  it('should show quantity for stackable items', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    // Health potion should show quantity 3
    const potionImages = screen.getAllByLabelText('Health Potion');
    // The quantity badge should be present
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('should call onUnequip when clicking equipped item', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    const swordImage = screen.getByLabelText('Iron Sword');
    fireEvent.click(swordImage);

    expect(mockOnUnequip).toHaveBeenCalledWith('mainHand');
  });

  it('should call onEquip when clicking equippable inventory item', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    const shieldImage = screen.getByLabelText('Wooden Shield');
    fireEvent.click(shieldImage);

    expect(mockOnEquip).toHaveBeenCalledWith({ id: 'shield-1', quantity: 1 });
  });

  it('should call onUse when clicking consumable inventory item', () => {
    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    const potionImage = screen.getByLabelText('Health Potion');
    fireEvent.click(potionImage);

    expect(mockOnUse).toHaveBeenCalledWith({ id: 'potion-1', quantity: 3 });
  });

  it('should handle empty equipment slots', () => {
    const playerWithEmptyEquipment = {
      ...mockPlayer,
      equipment: {},
    };

    render(
      <EquipmentInventoryPanel
        player={playerWithEmptyEquipment}
        onEquip={mockOnEquip}
        onUnequip={mockOnUnequip}
        onUse={mockOnUse}
      />
    );

    // Should render equipment section without errors
    expect(screen.getByText('Equipment')).toBeInTheDocument();
    // The equipment slots should be present but empty
    expect(screen.getAllByTestId('card-content')).toHaveLength(2);
  });

  it('should handle empty inventory', () => {
    const playerWithEmptyInventory = {
      ...mockPlayer,
      inventory: [],
    };

    render(
      <EquipmentInventoryPanel 
        player={playerWithEmptyInventory} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    // Should render only equipped items
    expect(screen.getByLabelText('Iron Sword')).toBeInTheDocument();
    expect(screen.getByLabelText('Leather Armor')).toBeInTheDocument();
    expect(screen.queryByLabelText('Health Potion')).toBeNull();
    expect(screen.queryByLabelText('Wooden Shield')).toBeNull();
    expect(screen.queryByLabelText('Silver Ring')).toBeNull();
  });

  it('should handle items without details', () => {
    mockUsePlayer.mockReturnValue({
      items: [], // No item details available
    } as any);

    render(
      <EquipmentInventoryPanel 
        player={mockPlayer} 
        onEquip={mockOnEquip} 
        onUnequip={mockOnUnequip} 
        onUse={mockOnUse} 
      />
    );

    // Should render without errors even when item details are missing
    expect(screen.getByText('Equipment')).toBeInTheDocument();
    expect(screen.getByText('Inventory (Backpack)')).toBeInTheDocument();
  });
});