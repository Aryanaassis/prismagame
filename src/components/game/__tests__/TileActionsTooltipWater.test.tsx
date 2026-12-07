import React from 'react';
import { render, screen } from '@testing-library/react';
import TileActions from '../../game/TileActions';
import { mockEnemies } from '@/lib/data';

jest.mock('@/contexts/PlayerContext', () => ({
  usePlayer: () => ({
    enemies: mockEnemies,
    handleClaimStronghold: jest.fn(),
    handleChallengeStronghold: jest.fn(),
    factions: [],
  }),
}));

describe('TileActions tooltips for water biome enemies', () => {
  const player: any = {
    id: 'player-1',
    position: { q: 0, r: 0 },
    worldPosition: { q: 0, r: 0 },
    factionId: 'f1',
    strongholds: [],
    hp: { current: 100, max: 100 },
    currentAction: null,
  };
  const tileCoords = { q: 0, r: 0 };

  it('shows Weak/Resist tags for piranha in water', () => {
    const tileInfo: any = {
      type: 'water',
      baseType: 'water',
      icon: <span />,
      resources: [],
      enemy: null,
      npc: null,
      isFortress: false,
    };

    render(
      <TileActions
        player={player}
        tileInfo={tileInfo}
        tileCoords={tileCoords}
        onMove={jest.fn()}
        onHarvest={jest.fn()}
        onAttack={jest.fn()}
        onTrade={jest.fn()}
        onTalk={jest.fn()}
        onHunt={jest.fn()}
        forceTooltipOpen
      />
    );

    expect(screen.getByText('Possible creatures')).toBeInTheDocument();
    const tooltip = document.querySelector('[data-enemy-id="piranha-tooltip"]') as HTMLElement | null;
    expect(tooltip).toBeTruthy();
    const text = tooltip?.textContent || '';
    expect(text).toMatch(/Weak:/);
    expect(text).toMatch(/lightning/);
    expect(text).toMatch(/piercing/);
    expect(text).toMatch(/Resist:/);
    expect(text).toMatch(/fire/);
  });

  it('shows Weak/Resist tags for water-serpent in water', () => {
    const tileInfo: any = {
      type: 'water',
      baseType: 'water',
      icon: <span />,
      resources: [],
      enemy: null,
      npc: null,
      isFortress: false,
    };

    render(
      <TileActions
        player={player}
        tileInfo={tileInfo}
        tileCoords={tileCoords}
        onMove={jest.fn()}
        onHarvest={jest.fn()}
        onAttack={jest.fn()}
        onTrade={jest.fn()}
        onTalk={jest.fn()}
        onHunt={jest.fn()}
        forceTooltipOpen
      />
    );

    expect(screen.getByText('Possible creatures')).toBeInTheDocument();
    const tooltip = document.querySelector('[data-enemy-id="water-serpent-tooltip"]') as HTMLElement | null;
    expect(tooltip).toBeTruthy();
    const text = tooltip?.textContent || '';
    expect(text).toMatch(/Weak:/);
    expect(text).toMatch(/lightning/);
    expect(text).toMatch(/piercing/);
    expect(text).toMatch(/Resist:/);
    expect(text).toMatch(/fire/);
  });
});