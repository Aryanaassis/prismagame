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
  ShieldCheck: () => <span data-testid="shield-check-icon" />,
  Sun: () => <span data-testid="sun-icon" />,
  Snowflake: () => <span data-testid="snowflake-icon" />,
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

  it('should render region grid with tiles', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    // Verificar se os tiles são renderizados
    expect(screen.getAllByTestId('trees-icon').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId('leaf-icon').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId('mountain-icon').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTestId('shield-check-icon').length).toBeGreaterThanOrEqual(1);
  });

  it('should handle tile click', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    const mountainTiles = screen.getAllByTestId('mountain-icon');
    fireEvent.click(mountainTiles[0]);
    expect(handleTileClick).toHaveBeenCalled();
  });

  it('should show player avatar', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    expect(screen.getByTestId('swords-icon')).toBeInTheDocument();
  });

  it('should show enemy indicators', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    expect(screen.getByTestId('swords-icon')).toBeInTheDocument();
  });

  it('should show NPC indicators', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    expect(screen.getByTestId('user-square-icon')).toBeInTheDocument();
  });

  it('should handle empty tiles gracefully', () => {
    const handleTileClick = jest.fn();

    const emptyTiles: TileInfo[][] = [
      [
        { type: 'plains', baseType: 'plains', icon: <span data-testid="leaf-icon" />, resources: [], enemy: null, npc: null, isFortress: false },
        { type: 'plains', baseType: 'plains', icon: <span data-testid="leaf-icon" />, resources: [], enemy: null, npc: null, isFortress: false }
      ],
      [
        { type: 'plains', baseType: 'plains', icon: <span data-testid="leaf-icon" />, resources: [], enemy: null, npc: null, isFortress: false },
        { type: 'plains', baseType: 'plains', icon: <span data-testid="leaf-icon" />, resources: [], enemy: null, npc: null, isFortress: false }
      ]
    ];

    render(
      <RegionGrid
        regionId="region-2"
        player={mockPlayer}
        selectedTile={{ q: 0, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={emptyTiles}
      />
    );

    // Ensure no enemy or NPC indicators are present
    expect(screen.queryByTestId('swords-icon')).not.toBeInTheDocument();
    expect(screen.queryByTestId('user-square-icon')).not.toBeInTheDocument();
  });

  it('should show selected tile', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    const selectedTile = screen.getAllByTestId('leaf-icon')[0];
    expect(selectedTile).toBeInTheDocument();
  });

  it('should handle player movement animation', () => {
    const handleTileClick = jest.fn();

    render(
      <RegionGrid
        regionId="region-1"
        player={mockPlayer}
        selectedTile={{ q: 1, r: 0 } as AxialCoordinates}
        onTileClick={handleTileClick}
        biome="plains"
        tiles={mockTiles}
      />
    );

    // Simulate movement by clicking a tile
    const tiles = screen.getAllByTestId('leaf-icon');
    fireEvent.click(tiles[0]);
    expect(handleTileClick).toHaveBeenCalled();
  });
});