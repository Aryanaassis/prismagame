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

describe('TileActions tooltip shows weaknesses/resistances', () => {
  it('renders Weak/Resist tags for goblin in forest', () => {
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
        forceTooltipOpen
      />
    );

    // Header present
    expect(screen.getByText('Possible creatures')).toBeInTheDocument();

    // Tooltip content for goblin contains Weak/Resist tags populated
    const goblinTooltip = document.querySelector('[data-enemy-id="goblin-tooltip"]') as HTMLElement | null;
    expect(goblinTooltip).toBeTruthy();
    const text = goblinTooltip?.textContent || '';
    expect(text).toMatch(/Weak:/);
    expect(text).toMatch(/fire/);
    expect(text).toMatch(/piercing/);
    expect(text).toMatch(/Resist:/);
    expect(text).toMatch(/poison/);
  });
});