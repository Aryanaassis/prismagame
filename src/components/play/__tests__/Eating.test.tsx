import { fireEvent, render, screen } from '@testing-library/react';
import { setNourishment } from '@/lib/game-client/nourishment';
import type { Catalog, CharacterState } from '@/lib/game-client/protocol';
import { InventoryScreen } from '../InventoryScreen';

const HOUR = 3_600_000;
const NOW = 1_700_000_000_000;
const CATALOG = {
  items: [{ id: 'bread', name: 'Pão', type: 'RESOURCE', weightGrams: 350, toolTag: null }, { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null }],
  resources: [], biomes: [], moveTimeMs: 1, nourishment: { speed: 1.1, foods: { bread: { heals: 12, fedMs: 4 * HOUR } } },
} as unknown as Catalog;
const HERO = { id: 'c', name: 'Ana', position: { q: 0, r: 0 }, isOnline: true, skills: [], inventory: { bread: 2, wood: 1 }, inventoryWeightCurrent: 1700, inventoryWeightMax: 30_000, activeJob: null } as CharacterState;

function show(over: Partial<CharacterState> = {}) {
  const onEat = jest.fn();
  render(<InventoryScreen character={{ ...HERO, ...over }} catalog={CATALOG} now={NOW} onCraft={jest.fn()} onEat={onEat} />);
  return onEat;
}

describe('comer pelo inventário (spec 069)', () => {
  beforeEach(() => setNourishment(CATALOG));
  afterEach(() => setNourishment(null));

  it('a comida diz o que faz e se come com um toque; madeira não', () => {
    const onEat = show();
    fireEvent.click(screen.getByRole('button', { name: 'Pão ×2' }));
    expect(screen.getByText('+12 de vida · bem alimentado por 4 h')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Comer' }));
    expect(onEat).toHaveBeenCalledWith('bread', 'COMMON');
    fireEvent.click(screen.getByRole('button', { name: 'Madeira ×1' }));
    expect(screen.queryByRole('button', { name: 'Comer' })).toBeNull();
  });

  it('mostra o efeito enquanto dura', () => {
    show({ fedUntil: NOW + 3 * HOUR });
    expect(screen.getByText(/Bem alimentado por mais ~3 h/)).toBeInTheDocument();
  });
});
