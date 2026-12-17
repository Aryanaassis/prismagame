import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ContractsPanel, timeLeft } from '../ContractsPanel';
import { SocialScreen } from '../SocialScreen';
import { createGameApi, type FetchLike } from '@/lib/game-client/api';
import type { Catalog, ContractData } from '@/lib/game-client/protocol';

const H = 3_600_000;
const NOW = 1_000 * H;
const CATALOG = { items: [{ id: 'sea-salt', name: 'Sal Marinho', type: 'RESOURCE', weightGrams: 500, toolTag: null }, { id: 'spices', name: 'Especiarias', type: 'RESOURCE', weightGrams: 300, toolTag: null }], resources: [], biomes: [], moveTimeMs: 1 } as unknown as Catalog;
const contract = (over: Partial<ContractData>): ContractData => ({ id: 'orla_80_0', merchantId: 'orla', merchantName: 'Relicário da Orla', at: { q: 20, r: 18 }, itemId: 'sea-salt', total: 10, delivered: 4, unitPrice: 15, startsAt: NOW - H, endsAt: NOW + 5 * H, ...over });
const LIST = [
  contract({}),
  contract({ id: 'orla_80_1', itemId: 'spices', total: 5, delivered: 5 }),
  contract({ id: 'serra_80_0', merchantId: 'serra', merchantName: 'Relicário da Serra', at: { q: 70, r: 18 }, itemId: 'spices', endsAt: NOW + 30 * 60_000 }),
];
const here = { position: { q: 21, r: 18 }, level: 0, inventory: { 'sea-salt': 9 }, activeJob: null };

describe('contratos do Relicário (spec 077)', () => {
  it('edital de todos; ao lado do Relicário entrega o que dá; longe, diz onde; completo, diz', async () => {
    const deliver = jest.fn(async () => undefined);
    const load = jest.fn(async () => LIST);
    render(<ContractsPanel load={load} deliver={deliver} character={here} catalog={CATALOG} now={NOW} />);
    const salt = await screen.findByRole('listitem', { name: 'Relicário da Orla: Sal Marinho' });
    expect(salt).toHaveTextContent('Sal Marinho · 4/10');
    expect(salt).toHaveTextContent('15 cada · faltam 5 h');
    await act(async () => { fireEvent.click(within(salt).getByRole('button', { name: 'Entregar 6 Sal Marinho' })); });
    expect(deliver).toHaveBeenCalledWith('orla_80_0', 6);
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('listitem', { name: 'Relicário da Orla: Especiarias' })).toHaveTextContent('Completo');
    const far = screen.getByRole('listitem', { name: 'Relicário da Serra: Especiarias' });
    expect(far).toHaveTextContent('faltam 30 min');
    expect(far).toHaveTextContent(/Entregue no Relicário da Serra \(.+\)/);
    expect(within(far).queryByRole('button')).toBeNull();
  });

  it('no balcão, só os deste Relicário; sem o item ou ocupado, diz por quê', async () => {
    const { rerender } = render(<ContractsPanel load={async () => LIST} deliver={jest.fn()} character={{ ...here, inventory: {} }} catalog={CATALOG} merchantId="orla" now={NOW} />);
    expect(await screen.findByText('Você não tem Sal Marinho')).toBeInTheDocument();
    expect(screen.queryByText(/Serra/)).toBeNull();
    rerender(<ContractsPanel load={async () => LIST} deliver={jest.fn()} character={{ ...here, activeJob: {} as never }} catalog={CATALOG} merchantId="orla" now={NOW} />);
    expect(await screen.findByText('Termine a ação atual')).toBeInTheDocument();
  });

  it('nada aberto; a tela Social tem a aba; a API chama as rotas', async () => {
    render(<SocialScreen load={async () => []} send={async () => true} contracts={{ load: async () => [], deliver: jest.fn(), character: here, catalog: CATALOG }} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Contratos' }));
    expect(await screen.findByText('Nenhum contrato aberto.')).toBeInTheDocument();
    expect([timeLeft(90 * 60_000), timeLeft(10)]).toEqual(['faltam 2 h', 'faltam 1 min']);
    const calls: string[] = [];
    const fetchImpl: FetchLike = async (url, init) => { calls.push(`${init?.method} ${url} ${init?.body ?? ''}`); return { ok: true, status: 200, text: async () => '{"contracts":[]}' } as unknown as Response; };
    const api = createGameApi(fetchImpl);
    await api.contracts!();
    await api.deliver!('c1', 'orla_80_0', 3);
    expect(calls).toEqual(['GET /v1/contracts ', 'POST /v1/characters/c1/contracts/orla_80_0/deliver {"quantity":3}']);
  });
});
