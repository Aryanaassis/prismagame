import React from 'react';
import { render, screen } from '@testing-library/react';
import TileActions from '../../game/TileActions';
import { HUNT_TABLES, mockEnemies } from '@/lib/data';

jest.mock('@/contexts/PlayerContext', () => ({
  usePlayer: () => ({
    enemies: mockEnemies,
    handleClaimStronghold: jest.fn(),
    handleChallengeStronghold: jest.fn(),
    factions: [],
  }),
}));

describe('TileActions hunt popover', () => {
  it('renders creatures list with tooltips showing stats', () => {
    const player: any = {
      id: 'player-1',
      position: { q: 0, r: 0 },
      worldPosition: { q: 0, r: 0 },
      factionId: 'f1',
      strongholds: [],
      hp: { current: 100, max: 100 },
      currentAction: null,
    };

    const tileInfo: any = {
      type: 'forest',
      baseType: 'forest',
      icon: <span />,
      resources: [],
      enemy: null,
      npc: null,
      isFortress: false,
    };

    const tileCoords = { q: 0, r: 0 };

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
      />
    );

    // Popover header
    expect(screen.getByText('Possible creatures')).toBeInTheDocument();

    // Ensure at least one forest creature shows a tooltip with stats
    const goblinEl = document.querySelector('[data-enemy-id="goblin"]') as HTMLElement | null;
    expect(goblinEl).toBeTruthy();
    expect(goblinEl?.getAttribute('title') || '').toMatch(/HP\s+\d+/);
    expect(goblinEl?.getAttribute('title') || '').toMatch(/ATK\s+\d+/);
    expect(goblinEl?.getAttribute('title') || '').toMatch(/DEF\s+\d+/);
  });
});