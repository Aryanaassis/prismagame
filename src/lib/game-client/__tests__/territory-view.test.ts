import { ownerLabel, ownershipOf, towerAttackLabel } from '../territory-view';
import type { Tile } from '../protocol';

const tile = (owner?: Tile['owner']): Tile => ({ coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {}, ...(owner ? { owner } : {}) });
const me = { characterId: 'c1', clanId: 'k1' };

describe('posse de terra no cliente (spec 030 FR-005; DEC-129)', () => {
  it('minha, do meu clã, de outro ou livre', () => {
    expect(ownershipOf(tile({ characterId: 'c1', clanId: null, name: 'Herói' }), me)).toBe('MINE');
    expect(ownershipOf(tile({ characterId: null, clanId: 'k1', name: '[ORL]' }), me)).toBe('CLAN');
    expect(ownershipOf(tile({ characterId: null, clanId: 'k2', name: '[SER]' }), me)).toBe('OTHER');
    expect(ownershipOf(tile({ characterId: 'c9', clanId: null, name: 'Outro' }), me)).toBe('OTHER');
    expect(ownershipOf(tile({ characterId: null, clanId: 'k1', name: '[ORL]' }), { characterId: 'c1', clanId: null })).toBe('OTHER');
    expect(ownershipOf(tile(), me)).toBeNull();
  });

  it('rótulo para o menu', () => {
    expect(ownerLabel(tile({ characterId: 'c1', clanId: null, name: 'Herói' }), me)).toBe('Sua terra');
    expect(ownerLabel(tile({ characterId: null, clanId: 'k1', name: '[ORL]' }), me)).toBe('Terra do seu clã [ORL]');
    expect(ownerLabel(tile({ characterId: 'c9', clanId: null, name: 'Outro' }), me)).toBe('Terra de Outro');
    expect(ownerLabel(tile(), me)).toBeNull();
  });
});

describe('Torre de Controle no cliente (spec 031; DEC-130)', () => {
  const tower = (clanId: string) => ({ ...tile(), tower: { clanId, health: 420, maxHealth: 500 } });
  it('atacar só a torre de outro clã, ao alcance', () => {
    expect(towerAttackLabel(tower('k2'), me, { q: 0, r: 0 })).toBe('Atacar Torre de Controle (420/500)');
    expect(towerAttackLabel(tower('k2'), me, { q: 1, r: 0 })).toBe('Atacar Torre de Controle (420/500)');
    expect(towerAttackLabel(tower('k1'), me, { q: 0, r: 0 })).toBeNull();
    expect(towerAttackLabel(tower('k2'), me, { q: 5, r: 0 })).toBeNull();
    expect(towerAttackLabel(tile(), me, { q: 0, r: 0 })).toBeNull();
  });
});
