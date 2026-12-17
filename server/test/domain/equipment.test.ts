import { inUse, slotOf, wornGear } from '../../src/domain/equipment';
import type { TransportSpec } from '../../src/domain/transport';

const spear = { itemId: 'spear', damage: 8, attribute: 'strength' as const, quality: 'COMMON' as const };
const fine = { ...spear, quality: 'MASTERWORK' as const };
const dagger = { itemId: 'dagger', damage: 5, attribute: 'dexterity' as const, quality: 'COMMON' as const };
const coat = { itemId: 'coat', armor: 40, quality: 'COMMON' as const };
const GEAR = { weapons: [spear, fine, dagger], armors: [coat] };
const T = (id: string, kind: 'MOUNT' | 'VEHICLE'): TransportSpec => ({ id, name: id, kind, speedFactor: 1, carryBonusGrams: 1 });
const TRANSPORTS = new Map([['mule', T('mule', 'MOUNT')], ['horse', T('horse', 'MOUNT')], ['cart', T('cart', 'VEHICLE')]]);
const stack = (itemId: string, quantity = 1) => ({ itemId, quantity });

describe('equipamento (spec 075 FR-003)', () => {
  it('sem escolha, tudo conta (o melhor ganha na luta); escolhido, só ele; vazio, nada', () => {
    expect(wornGear(GEAR)).toEqual(GEAR);
    expect(wornGear(GEAR, { weapon: { itemId: 'dagger', quality: 'COMMON' } })).toEqual({ weapons: [dagger], armors: [coat] });
    expect(wornGear(GEAR, { weapon: { itemId: 'spear', quality: 'MASTERWORK' }, armor: null })).toEqual({ weapons: [fine], armors: [] });
  });

  it('escolha de algo que não se carrega mais vale como automático', () => {
    expect(wornGear(GEAR, { weapon: { itemId: 'axe', quality: 'COMMON' } }).weapons).toEqual(GEAR.weapons);
  });

  it('transporte fora de uso sai da conta; o resto do inventário fica', () => {
    const stacks = [stack('wood', 3), stack('mule'), stack('horse'), stack('cart'), stack('ghost', 0)];
    expect(inUse(stacks, undefined, TRANSPORTS)).toBe(stacks);
    expect(inUse(stacks, { weapon: null }, TRANSPORTS)).toBe(stacks);
    expect(inUse(stacks, { mount: { itemId: 'horse', quality: 'COMMON' } }, TRANSPORTS).map((s) => s.itemId)).toEqual(['wood', 'horse', 'cart', 'ghost']);
    expect(inUse(stacks, { mount: null, vehicle: null }, TRANSPORTS).map((s) => s.itemId)).toEqual(['wood', 'ghost']);
    expect(inUse(stacks, { vehicle: { itemId: 'sumiu', quality: 'COMMON' } }, TRANSPORTS).map((s) => s.itemId)).toEqual(['wood', 'mule', 'horse', 'cart', 'ghost']);
  });

  it('o lugar de cada item', () => {
    expect([slotOf('spear', GEAR, TRANSPORTS), slotOf('coat', GEAR, TRANSPORTS), slotOf('mule', GEAR, TRANSPORTS), slotOf('cart', GEAR, TRANSPORTS)]).toEqual(['weapon', 'armor', 'mount', 'vehicle']);
    expect([slotOf('wood', GEAR, TRANSPORTS), slotOf('mule', GEAR, undefined)]).toEqual([null, null]);
  });
});
