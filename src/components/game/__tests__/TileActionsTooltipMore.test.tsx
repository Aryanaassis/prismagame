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

describe('TileActions tooltips for additional enemies', () => {
  const basePlayer: any = {
    id: 'player-1',
    position: { q: 0, r: 0 },
    worldPosition: { q: 0, r: 0 },
    factionId: 'f1',
    strongholds: [],
    hp: { current: 100, max: 100 },
    currentAction: null,
  };
  const tileCoords = { q: 0, r: 0 };

  it('shows Weak/Resist tags for rock-golem in mountain', () => {
    const tileInfo: any = {
      type: 'mountain',
      baseType: 'mountain',
      icon: <span />,
      resources: [],
      enemy: null,
      npc: null,
      isFortress: false,
    };

    render(
      <TileActions
        player={basePlayer}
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
    const tooltip = document.querySelector('[data-enemy-id="rock-golem-tooltip"]') as HTMLElement | null;
    expect(tooltip).toBeTruthy();
    const text = tooltip?.textContent || '';
    expect(text).toMatch(/Weak:/);
    expect(text).toMatch(/water/);
    expect(text).toMatch(/magic/);
    expect(text).toMatch(/Resist:/);
    expect(text).toMatch(/piercing/);
    expect(text).toMatch(/slashing/);
  });

  it('shows Weak/Resist tags for desert-beetle in desert', () => {
    const tileInfo: any = {
      type: 'desert',
      baseType: 'desert',
      icon: <span />,
      resources: [],
      enemy: null,
      npc: null,
      isFortress: false,
    };

    render(
      <TileActions
        player={basePlayer}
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
    const tooltip = document.querySelector('[data-enemy-id="desert-beetle-tooltip"]') as HTMLElement | null;
    expect(tooltip).toBeTruthy();
    const text = tooltip?.textContent || '';
    expect(text).toMatch(/Weak:/);
    expect(text).toMatch(/fire/);
    expect(text).toMatch(/Resist:/);
    expect(text).toMatch(/piercing/);
  });
});