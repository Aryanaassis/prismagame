import type { 
  Item, 
  InventoryItem, 
  Skill, 
  Player, 
  AxialCoordinates,
  PlayerAction,
  Faction,
  Quest,
  Enemy
} from '../types';

describe('Type definitions', () => {
  describe('Item interface', () => {
    it('should have correct structure', () => {
      const item: Item = {
        id: 'test-item',
        name: 'Test Item',
        description: 'A test item',
        imageUrl: '/test.png',
        aiHint: 'test hint',
        type: 'weapon',
        slot: 'mainHand',
        stats: {
          attack: 10,
          defense: 5
        },
        value: 100
      };

      expect(item.id).toBe('test-item');
      expect(item.type).toBe('weapon');
      expect(item.stats?.attack).toBe(10);
    });

    it('should allow optional properties', () => {
      const minimalItem: Item = {
        id: 'minimal',
        name: 'Minimal Item',
        description: 'Minimal description',
        imageUrl: '/minimal.png',
        aiHint: 'minimal hint',
        type: 'resource'
      };

      expect(minimalItem.stats).toBeUndefined();
      expect(minimalItem.value).toBeUndefined();
    });
  });

  describe('InventoryItem interface', () => {
    it('should have correct structure', () => {
      const inventoryItem: InventoryItem = {
        id: 'item-1',
        quantity: 5
      };

      expect(inventoryItem.id).toBe('item-1');
      expect(inventoryItem.quantity).toBe(5);
    });
  });

  describe('Skill interface', () => {
    it('should have correct structure', () => {
      const skill: Skill = {
        id: 'woodcutting',
        name: 'Woodcutting',
        value: 50.5,
        isLocked: false
      };

      expect(skill.id).toBe('woodcutting');
      expect(skill.value).toBe(50.5);
      expect(skill.isLocked).toBe(false);
    });

    it('should allow valid skill IDs', () => {
      const validSkills: Skill[] = [
        { id: 'woodcutting', name: 'Woodcutting', value: 0, isLocked: false },
        { id: 'mining', name: 'Mining', value: 0, isLocked: false },
        { id: 'swordsmanship', name: 'Swordsmanship', value: 0, isLocked: false }
      ];

      expect(validSkills).toHaveLength(3);
    });
  });

  describe('AxialCoordinates interface', () => {
    it('should have correct structure', () => {
      const coords: AxialCoordinates = {
        q: 10,
        r: -5
      };

      expect(coords.q).toBe(10);
      expect(coords.r).toBe(-5);
    });
  });

  describe('Player interface', () => {
    it('should have complete structure', () => {
      const player: Player = {
        id: 'player-1',
        name: 'Test Player',
        level: 5,
        attributePoints: 10,
        hp: { current: 80, max: 100 },
        mp: { current: 50, max: 100 },
        exp: { current: 250, max: 500 },
        stats: {
          strength: 15,
          dexterity: 12,
          intelligence: 10,
          constitution: 14
        },
        gold: 1000,
        equipment: {
          mainHand: null,
          offHand: null,
          head: null,
          body: null,
          legs: null,
          feet: null,
          ring1: null,
          ring2: null
        },
        inventory: [
          { id: 'wood', quantity: 10 },
          { id: 'stone', quantity: 5 }
        ],
        position: { q: 0, r: 0 },
        worldPosition: { q: 100, r: 50 },
        skills: [
          { id: 'woodcutting', name: 'Woodcutting', value: 25.0, isLocked: false }
        ],
        skillPointsCap: 7000,
        factionId: null,
        currentView: { type: 'world' },
        factions: [],
        strongholds: [],
        currentAction: null,
        travel: null
      };

      expect(player.id).toBe('player-1');
      expect(player.level).toBe(5);
      expect(player.hp.current).toBe(80);
      expect(player.skills).toHaveLength(1);
    });
  });

  describe('PlayerAction interface', () => {
    it('should have correct structure for movement', () => {
      const action: PlayerAction = {
        type: 'moving',
        startTime: Date.now(),
        endTime: Date.now() + 5000,
        from: { q: 0, r: 0 },
        to: { q: 1, r: 0 }
      };

      expect(action.type).toBe('moving');
      expect(action.from?.q).toBe(0);
      expect(action.to?.q).toBe(1);
    });

    it('should have correct structure for resource gathering', () => {
      const action: PlayerAction = {
        type: 'mining',
        startTime: Date.now(),
        endTime: Date.now() + 3000
      };

      expect(action.type).toBe('mining');
      expect(action.from).toBeUndefined();
      expect(action.to).toBeUndefined();
    });
  });

  describe('Faction interface', () => {
    it('should have correct structure', () => {
      const faction: Faction = {
        id: 'faction-1',
        name: 'Test Faction',
        tag: 'TEST',
        leaderId: 'player-1',
        treasury: 5000,
        lastMaintenanceCheck: null
      };

      expect(faction.name).toBe('Test Faction');
      expect(faction.tag).toBe('TEST');
      expect(faction.treasury).toBe(5000);
    });
  });

  describe('Quest interface', () => {
    it('should have correct structure', () => {
      const quest: Quest = {
        id: 'quest-1',
        title: 'Test Quest',
        description: 'A test quest',
        objectives: [
          {
            id: 'obj-1',
            description: 'Collect 10 wood',
            type: 'harvest',
            targetId: 'wood',
            quantity: 10
          }
        ],
        rewards: {
          exp: 100,
          gold: 50
        }
      };

      expect(quest.title).toBe('Test Quest');
      expect(quest.objectives).toHaveLength(1);
      expect(quest.rewards.exp).toBe(100);
    });
  });

  describe('Enemy interface', () => {
    it('should have correct structure', () => {
      const enemy: Enemy = {
        id: 'enemy-1',
        name: 'Goblin',
        hp: 50,
        attack: 8,
        defense: 3,
        rewards: {
          exp: 25,
          gold: 10,
          loot: [
            { id: 'goblin-ear', quantity: 1 }
          ]
        }
      };

      expect(enemy.name).toBe('Goblin');
      expect(enemy.hp).toBe(50);
      expect(enemy.rewards.loot).toHaveLength(1);
    });
  });
});