import React from 'react';
import { render } from '@testing-library/react';
import TileActions from '../../game/TileActions';
import { HUNT_TABLES, ENEMY_TIERS, mockEnemies } from '@/lib/data';

jest.mock('@/contexts/PlayerContext', () => ({
  usePlayer: () => ({
    enemies: mockEnemies,
    handleClaimStronghold: jest.fn(),
    handleChallengeStronghold: jest.fn(),
    factions: [],
  }),
}));

describe('TileActions biomes smoke test', () => {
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

  const biomes: Array<'forest' | 'plains' | 'mountain' | 'water' | 'desert'> = [
    'forest', 'plains', 'mountain', 'water', 'desert'
  ];

  it('renders creatures per biome with stats, tier and chance', () => {
    for (const biome of biomes) {
      const tileInfo: any = {
        type: biome,
        baseType: biome,
        icon: <span />,
        resources: [],
        enemy: null,
        npc: null,
        isFortress: false,
      };

      const { container } = render(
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

      const table = HUNT_TABLES[biome];
      for (const { id, chance } of table) {
        const li = container.querySelector(`[data-enemy-id="${id}"]`);
        expect(li).toBeTruthy();
        const title = li?.getAttribute('title') || '';
        expect(title).toMatch(/HP\s+\d+/);
        expect(title).toMatch(/ATK\s+\d+/);
        expect(title).toMatch(/DEF\s+\d+/);

        // Tier text present for enemies with known mapping
        const tier = ENEMY_TIERS[id];
        if (tier) {
          expect(li?.textContent || '').toContain(`Tier ${tier}`);
        }

        // Chance percentage visible in the row text
        expect(li?.textContent || '').toMatch(new RegExp(`${chance}%`));
      }
    }
  });
});