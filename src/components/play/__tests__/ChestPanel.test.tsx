import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChestPanel } from '../ChestPanel';
import type { Catalog } from '@/lib/game-client/protocol';

const CATALOG = {
  items: [
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: 1500, toolTag: null },
  ],
  resources: [], biomes: [], moveTimeMs: 1000,
} as unknown as Catalog;

function chest(items = [{ itemId: 'stone', quality: 'COMMON' as const, quantity: 4 }]) {
  return {
    load: jest.fn(async () => ({ items, usedGrams: 6000, capacityGrams: 100_000 })),
    deposit: jest.fn(async () => undefined),
    withdraw: jest.fn(async () => undefined),
  };
}

describe('painel do baú (spec 053 FR-006)', () => {
  it('fechado, só o botão; aberto, mostra conteúdo, peso e capacidade', async () => {
    const c = chest();
    render(<ChestPanel chest={c} inventory={{ wood: 3, 'wood#EXCELLENT': 1 }} catalog={CATALOG} />);
    expect(c.load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir baú' }));
    expect(await screen.findByText('4 Pedra')).toBeInTheDocument();
    expect(screen.getByText('6 de 100 kg')).toBeInTheDocument();
    expect(screen.getByText('3 Madeira')).toBeInTheDocument();
    expect(screen.getByText('1 Madeira (excelente)')).toBeInTheDocument();
  });

  it('guardar e retirar mandam a pilha certa e recarregam o baú', async () => {
    const c = chest();
    render(<ChestPanel chest={c} inventory={{ wood: 3 }} catalog={CATALOG} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir baú' }));
    await screen.findByText('4 Pedra');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar tudo: Madeira' })); });
    expect(c.deposit).toHaveBeenCalledWith({ itemId: 'wood', quality: 'COMMON', quantity: 3 });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retirar 1: Pedra' })); });
    expect(c.withdraw).toHaveBeenCalledWith({ itemId: 'stone', quality: 'COMMON', quantity: 1 });
    await waitFor(() => expect(c.load).toHaveBeenCalledTimes(3));
  });

  it('sem acesso (falha na leitura): avisa e não mostra conteúdo', async () => {
    const c = { ...chest(), load: jest.fn(async () => null) };
    render(<ChestPanel chest={c} inventory={{}} catalog={CATALOG} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir baú' }));
    expect(await screen.findByText('Não foi possível abrir o baú.')).toBeInTheDocument();
  });
});
