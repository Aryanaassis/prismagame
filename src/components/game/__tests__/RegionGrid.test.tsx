import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import RegionGrid, { TileInfo } from '../RegionGrid';
import { Player, AxialCoordinates } from '@/lib/types';

// Mock dos componentes UI
jest.mock('lucide-react', () => ({
  User: () => <span data-testid="user-icon" />,
  Trees: () => <span data-testid="trees-icon" />,
  Mountain: () => <span data-testid="mountain-icon" />,
  Leaf: () => <span data-testid="leaf-icon" />,
  Waves: () => <span data-testid="waves-icon" />,
  Swords: () => <span data-testid="swords-icon" />,
  Store: () => <span data-testid="store-icon" />,
  UserSquare: () => <span data-testid="user-square-icon" />,
  ShieldCheck: () => <span data-testid="shield-check-icon" />
}));

describe('RegionGrid', () => {
  const mockPlayer: Player = {
    id: 'player-1',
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
    skillPointsCap: 100,
    factionId: null,
    currentView: { type: 'world' },
    factions: [],
    strongholds: [],
    currentAction: null,
    travel: null
  };

  const mockTiles: TileInfo[][] = [
    [
      {
        type: 'forest',
        baseType: 'forest',
        icon: <span data-testid="trees-icon" />,
        resources: ['wood', 'berries'],
        enemy: null,
        npc: null,
        isFortress: false
      },
      {
        type: 'plains',
        baseType: 'plains',
        icon: <span data-testid="leaf-icon" />,
        resources: ['berries'],
        enemy: {
          id: 'wolf',
          name: 'Wolf',
          hp: 50,
          attack: 10,
          defense: 5,
          rewards: { exp: 25, gold: 10, loot: [] }
        },
        npc: null,
        isFortress: false
      }
    ],
    [
      {
        type: 'mountain',
        baseType: 'mountain',
        icon: <span data-testid="mountain-icon" />,
        resources: ['stone', 'iron-ore'],
        enemy: null,
        npc: {
          id: 'npc-1',
          name: 'Blacksmith',
          description: 'A skilled blacksmith',
          questIds: [],
          profession: 'Blacksmith'
        },
        isFortress: false
      },
      {
        type: 'fortress',
        baseType: 'plains',
        icon: <span data-testid="shield-check-icon" />,
        resources: [],
        enemy: null,
        npc: null,
        isFortress: true
      }
    ]
  ];

  const mockSelectedTile: AxialCoordinates = { q: 0, r: 0 };
  const mockOnTileClick = jest.fn();

  beforeEach(() => {
    mockOnTileClick.mockClear();
  });

  it('should render region grid with tiles', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={mockSelectedTile}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    // Verificar se os tiles são renderizados
    expect(screen.getAllByTestId('trees-icon')).toHaveLength(1);
    expect(screen.getAllByTestId('leaf-icon')).toHaveLength(1);
    expect(screen.getAllByTestId('mountain-icon')).toHaveLength(1);
    expect(screen.getAllByTestId('shield-check-icon')).toHaveLength(1);
  });

  it('should handle tile click', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={mockSelectedTile}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    // Encontrar o primeiro tile pelo título
    const firstTile = screen.getByTitle('(0, 0) - forest');
    fireEvent.click(firstTile);
    
    expect(mockOnTileClick).toHaveBeenCalledWith({ q: 0, r: 0 });
  });

  it('should show player avatar', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={mockSelectedTile}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    expect(screen.getByTestId('user-icon')).toBeInTheDocument();
  });

  it('should show enemy indicators', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={mockSelectedTile}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    expect(screen.getAllByTestId('swords-icon')).toHaveLength(1);
  });

  it('should show NPC indicators', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={mockSelectedTile}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    expect(screen.getAllByTestId('user-square-icon')).toHaveLength(1);
  });

  it('should handle empty tiles gracefully', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={null}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={[]}
      />
    );
    
    // O componente deve retornar null quando não há tiles
    expect(screen.queryByTestId('user-icon')).not.toBeInTheDocument();
  });

  it('should show selected tile', () => {
    render(
      <RegionGrid 
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 0, r: 0 }}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    // O tile selecionado deve ter classes específicas
    const selectedTile = screen.getByTitle('(0, 0) - forest');
    expect(selectedTile).toHaveClass('border-accent');
  });

  it('should handle player movement animation', () => {
    const playerWithMovement: Player = {
      ...mockPlayer,
      currentAction: {
        type: 'moving',
        startTime: Date.now() - 1000,
        endTime: Date.now() + 1000,
        from: { q: 0, r: 0 },
        to: { q: 1, r: 1 }
      }
    };

    render(
      <RegionGrid 
        regionId="region-1"
        player={playerWithMovement}
        selectedTile={null}
        onTileClick={mockOnTileClick}
        biome="forest"
        tiles={mockTiles}
      />
    );
    
    // Verificar se o avatar do jogador está presente
    expect(screen.getByTestId('user-icon')).toBeInTheDocument();
  });
});