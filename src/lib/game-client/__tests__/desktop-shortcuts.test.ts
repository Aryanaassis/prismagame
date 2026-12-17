import { formatWeightKg, hexDistance, resolveShortcut, transportSummary } from '../desktop-shortcuts';

describe('desktop-shortcuts (spec 028; DEC-91)', () => {
  it('mapeia teclas de tela, Escape e ajuda', () => {
    expect(resolveShortcut({ key: 'i' })).toEqual({ kind: 'toggle', screen: 'inventory' });
    expect(resolveShortcut({ key: 'I' })).toEqual({ kind: 'toggle', screen: 'inventory' });
    expect(resolveShortcut({ key: 'k' })).toEqual({ kind: 'toggle', screen: 'skills' });
    expect(resolveShortcut({ key: 'g' })).toEqual({ kind: 'toggle', screen: 'clan' });
    expect(resolveShortcut({ key: 'j' })).toEqual({ kind: 'toggle', screen: 'journal' });
    expect(resolveShortcut({ key: 'Escape' })).toEqual({ kind: 'close' });
    expect(resolveShortcut({ key: '?' })).toEqual({ kind: 'help' });
    expect(resolveShortcut({ key: 'x' })).toBeNull();
  });

  it('ignora atalhos quando há modificadores ou foco em campo editável', () => {
    expect(resolveShortcut({ key: 'i', ctrlKey: true })).toBeNull();
    expect(resolveShortcut({ key: 'i', metaKey: true })).toBeNull();
    expect(resolveShortcut({ key: 'i', altKey: true })).toBeNull();
    expect(resolveShortcut({ key: 'i', target: { tagName: 'INPUT' } })).toBeNull();
    expect(resolveShortcut({ key: 'j', target: { tagName: 'TEXTAREA' } })).toBeNull();
    expect(resolveShortcut({ key: 'g', target: { tagName: 'SELECT' } })).toBeNull();
    expect(resolveShortcut({ key: 'R' })).toEqual({ kind: 'run' });
    expect(resolveShortcut({ key: 'k', target: { tagName: 'DIV', isContentEditable: true } })).toBeNull();
  });

  it('calcula distância axial e resumo de peso/transporte', () => {
    expect(hexDistance({ q: 20, r: 16 }, { q: 20, r: 16 })).toBe(0);
    expect(hexDistance({ q: 20, r: 16 }, { q: 20, r: 18 })).toBe(2);
    expect(hexDistance({ q: 20, r: 16 }, { q: 22, r: 15 })).toBe(2);
    expect(transportSummary({})).toEqual({ label: null, bonusGrams: 0 });
    expect(transportSummary({ 'riding-horse': 1 })).toEqual({ label: 'Cavalo', bonusGrams: 20_000 });
    expect(transportSummary({ 'pack-mule': 2, 'wooden-cart': 1 })).toEqual({ label: 'Mula + Carroça', bonusGrams: 170_000 });
    expect(formatWeightKg(2000, 30_000)).toBe('2,0 / 30 kg');
  });
});
