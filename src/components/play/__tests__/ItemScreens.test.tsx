import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { HexMap } from '../HexMap';
import { InventoryScreen } from '../InventoryScreen';
import { BoxWindow } from '../ItemWindows';
import { useIntent } from '@/hooks/useIntent';
import type { BoxContents } from '@/lib/game-client/box';
import type { PointerAction } from '@/lib/game-client/pointer-action';
import type { Catalog, CharacterState, Tile } from '@/lib/game-client/protocol';

const CATALOG = {
  items: [
    { id: 'spear', name: 'Lança', type: 'WEAPON', weightGrams: 1000, toolTag: null, weaponDamage: 8 },
    { id: 'dagger', name: 'Adaga', type: 'WEAPON', weightGrams: 500, toolTag: null, weaponDamage: 5 },
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: 1500, toolTag: null },
  ],
  resources: [], biomes: [{ id: 'PLAINS', name: 'Planície', traversal: 'LAND', moveCost: 1 }], moveTimeMs: 1000,
} as unknown as Catalog;
const HERO = { id: 'c1', name: 'Ana', position: { q: 0, r: 0 }, level: 0, isOnline: true, skills: [], inventory: { spear: 1, dagger: 1, wood: 3 }, inventoryWeightCurrent: 4500, inventoryWeightMax: 30_000, activeJob: null } as CharacterState;

beforeEach(() => localStorage.clear());

describe('boneco de equipamento (spec 075 FR-003)', () => {
  it('a melhor arma aparece no lugar; clique direito na outra equipa; tirar e voltar ao melhor', () => {
    const onEquip = jest.fn();
    const { rerender } = render(<InventoryScreen character={HERO} catalog={CATALOG} now={0} onCraft={jest.fn()} onEquip={onEquip} />);
    const weapon = screen.getByRole('group', { name: 'Arma' });
    expect(within(weapon).getByRole('button', { name: 'Lança ×1' })).toBeInTheDocument();
    fireEvent.contextMenu(within(screen.getByRole('list', { name: 'Itens' })).getByRole('button', { name: 'Adaga ×1' }));
    expect(onEquip).toHaveBeenCalledWith('weapon', { itemId: 'dagger', quality: 'COMMON' });
    fireEvent.click(within(screen.getByRole('list', { name: 'Itens' })).getByRole('button', { name: 'Lança ×1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar' }));
    expect(onEquip).toHaveBeenLastCalledWith('weapon', null);
    rerender(<InventoryScreen character={{ ...HERO, loadout: { weapon: null } }} catalog={CATALOG} now={0} onCraft={jest.fn()} onEquip={onEquip} />);
    expect(within(screen.getByRole('group', { name: 'Arma' })).queryByRole('button')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Arma: usar o melhor' }));
    expect(onEquip).toHaveBeenLastCalledWith('weapon', undefined);
  });

  it('Organizar e a ficha do item escolhido', () => {
    render(<InventoryScreen character={HERO} catalog={CATALOG} now={0} onCraft={jest.fn()} />);
    fireEvent.click(within(screen.getByRole('list', { name: 'Itens' })).getByRole('button', { name: 'Madeira ×3' }));
    expect(screen.getByRole('region', { name: 'Detalhes do item' })).toHaveTextContent('Peso1,0 kg cada · 3,0 kg no total');
    fireEvent.click(screen.getByRole('button', { name: /Organizar/ }));
    expect(screen.getByRole('button', { name: 'Madeira ×3' })).toBeInTheDocument();
  });
});

const STONES: BoxContents = { items: [{ itemId: 'stone', quality: 'COMMON', quantity: 4 }], usedGrams: 6000, capacityGrams: 100_000 };
const box = (load: jest.Mock<Promise<BoxContents | null>> = jest.fn(async () => STONES)) => ({ load, deposit: jest.fn(async () => undefined), withdraw: jest.fn(async () => undefined) });

describe('janela do baú (spec 075 FR-005)', () => {

  it('as duas grades; clique direito guarda tudo, Shift retira um, e relê o baú', async () => {
    const b = box();
    render(<BoxWindow title="Baú" owner="bau:1,0" box={b} character={HERO} catalog={CATALOG} onClose={jest.fn()} />);
    const win = await screen.findByRole('dialog', { name: 'Baú' });
    expect(win).toHaveTextContent('6,0 kg / 100,0 kg');
    await act(async () => { fireEvent.contextMenu(within(within(win).getByRole('list', { name: 'No inventário' })).getByRole('button', { name: 'Madeira ×3' })); });
    expect(b.deposit).toHaveBeenCalledWith({ itemId: 'wood', quality: 'COMMON', quantity: 3 });
    await act(async () => { fireEvent.click(within(win).getByRole('button', { name: 'Pedra ×4' }), { shiftKey: true }); });
    expect(b.withdraw).toHaveBeenCalledWith({ itemId: 'stone', quality: 'COMMON', quantity: 1 });
    fireEvent.click(within(win).getByRole('button', { name: 'Pedra ×4' }));
    await act(async () => { fireEvent.click(within(win).getByRole('button', { name: 'Retirar tudo: Pedra' })); });
    await waitFor(() => expect(b.load).toHaveBeenCalledTimes(4));
  });

  it('sem acesso: avisa; Esc fecha', async () => {
    const onClose = jest.fn();
    render(<BoxWindow title="Baú" owner="bau:9,9" box={box(jest.fn(async () => null))} character={HERO} catalog={CATALOG} onClose={onClose} />);
    expect(await screen.findByText('Não foi possível abrir.')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

const WALKING = { ...HERO, activeJob: { jobId: 'j', type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, completesAt: 1 } } as CharacterState;

describe('clique que age no mapa (spec 074 FR-003)', () => {
  const tiles: Tile[] = [{ coord: { q: 0, r: 0 }, terrain: 'PLAINS', resources: {} }, { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} }, { coord: { q: 2, r: 0 }, terrain: 'PLAINS', resources: {} }];
  const walk = (q: number): PointerAction => ({ cursor: 'walk', label: 'Ir para cá', coord: { q, r: 0 }, intent: { kind: 'move' }, near: false });

  it('o cursor e o rótulo vêm da ação sob o ponteiro; o menu continua pelo teclado', () => {
    const onSelect = jest.fn();
    render(<HexMap tiles={tiles} position={{ q: 0, r: 0 }} selected={null} onSelect={onSelect} actionAt={(t) => walk(t.coord.q)} onAct={jest.fn()} />);
    fireEvent.mouseEnter(screen.getByLabelText('Planície (1, 0)'));
    expect(screen.getByTestId('pointer-action')).toHaveTextContent('Ir para cá');
    expect(screen.getByRole('grid', { name: 'Mapa' }).style.cursor).toMatch(/^url\("data:image\/svg/);
    fireEvent.click(screen.getByLabelText('Planície (1, 0)'));
    expect(onSelect).toHaveBeenCalled();
  });

  it('longe, anda até ao lado e age ao chegar; perto, age na hora', () => {
    const tree: PointerAction = { cursor: 'chop', label: 'Cortar Madeira', coord: { q: 2, r: 0 }, intent: { kind: 'gather', resourceId: 'wood' }, near: true };
    const deps = { character: HERO, catalog: CATALOG, tiles, move: jest.fn(async () => undefined), act: jest.fn(), onUnreachable: jest.fn() };
    const { result, rerender } = renderHook((p) => useIntent(p), { initialProps: deps });
    act(() => result.current.run(tree));
    expect(deps.move).toHaveBeenCalledWith({ q: 1, r: 0 });
    rerender({ ...deps, character: WALKING });
    expect(deps.act).not.toHaveBeenCalled();
    rerender({ ...deps, character: { ...HERO, position: { q: 1, r: 0 } } });
    expect(deps.act).toHaveBeenCalledWith(tree);
    act(() => result.current.run({ ...tree, coord: { q: 9, r: 9 } }));
    expect(deps.onUnreachable).toHaveBeenCalled();
    act(() => result.current.run(walk(2)));
    expect(deps.act).toHaveBeenLastCalledWith(walk(2));
  });
});
