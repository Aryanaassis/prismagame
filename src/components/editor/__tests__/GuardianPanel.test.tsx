import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { GuardianPanel } from '../GuardianPanel';
import { useGuardian } from '@/hooks/useGuardian';
import type { EditorApi } from '@/lib/game-client/api';
import type { DashboardData, InspectionData } from '@/lib/game-client/protocol-guardian';

const BOARD: DashboardData = {
  world: { charactersOnline: 2, registrations24h: 1, activeCharacters24h: 3, moneySupply: 12_500, trades24h: { count: 4, volume: 900 }, flows24h: [{ reason: 'SELL', in: 900, out: 0 }], openReports: 1 },
  runtime: { connections: 2, cpuPercent: 3.5, rssMb: 210, heapMb: 120, loopDelayMs: 18, latency: { avgMs: 4.2, p95Ms: 9.1, requests: 50 } },
  alerts: [{ level: 'red', text: 'Moedas sem lançamento: Bia tem 5000, o livro-razão soma 0.' }],
  reports: [{ id: 7, reporterName: 'Ana', targetId: 'c-bia', targetName: 'Bia', reason: 'xingou', createdAt: 1_000 }],
};
const SHEET: InspectionData = { character: { id: 'c-bia', name: 'Bia', playerId: 'p', level: 0, position: { q: 1, r: 2 }, coins: 5000, online: true }, sanctions: { mutedUntil: Date.now() + 60_000 }, events: [], acts: [{ action: 'SANCTION', at: 1 }] };

function api(): EditorApi {
  return {
    dashboard: jest.fn(async () => ({ ok: true as const, data: BOARD })),
    findCharacters: jest.fn(async () => ({ ok: true as const, data: { characters: [SHEET.character] } })),
    inspect: jest.fn(async () => ({ ok: true as const, data: SHEET })),
    intervene: jest.fn(async () => ({ ok: true as const, data: {} })),
    closeReport: jest.fn(async () => ({ ok: true as const, data: {} })),
    myCharacters: jest.fn(async () => ({ ok: true as const, data: { characters: [{ id: 'c-guarda', name: 'Guarda' }] } })),
  } as unknown as EditorApi;
}
const fb = { check: (r: { ok: boolean }) => r.ok, done: jest.fn() };

describe('Painel do Guardião (spec 083)', () => {
  it('métricas, balança, alertas e denúncias; a ficha com a sanção e a confirmação dupla pelo nome', async () => {
    const a = api();
    const { result } = renderHook(() => useGuardian(a, fb as never));
    const { rerender } = render(<GuardianPanel guardian={result.current} />);
    await waitFor(() => expect(result.current.board).not.toBeNull());
    rerender(<GuardianPanel guardian={result.current} />);
    expect(within(screen.getByLabelText('Métricas vitais')).getByText('3,5%')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Balança econômica')).getByText('12.500')).toBeInTheDocument();
    expect(screen.getByText(/Moedas sem lançamento: Bia/)).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('list', { name: 'Denúncias abertas' })).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(a.closeReport).toHaveBeenCalledWith(7));
    await act(async () => { await result.current.open('c-bia'); });
    rerender(<GuardianPanel guardian={result.current} />);
    const sheet = screen.getByRole('region', { name: 'Ficha de Bia' });
    expect(within(sheet).getByText(/Silenciado até/)).toBeInTheDocument();
    fireEvent.change(within(sheet).getByRole('combobox', { name: 'Intervenção' }), { target: { value: 'JAIL' } });
    fireEvent.change(within(sheet).getByLabelText('Motivo'), { target: { value: 'trapaça' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Aplicar…' }));
    const confirm = within(sheet).getByRole('alertdialog', { name: 'Confirmar intervenção' });
    expect(within(confirm).getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    fireEvent.change(within(confirm).getByLabelText('Nome para confirmar'), { target: { value: 'bia' } });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(a.intervene).toHaveBeenCalledWith('c-bia', { kind: 'sanction', sanction: 'JAIL', minutes: 60, reason: 'trapaça', confirm: 'bia' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Retirar' }));
    await waitFor(() => expect(a.intervene).toHaveBeenCalledWith('c-bia', { kind: 'lift', sanction: 'MUTE' }));
  });

  it('convocar usa o personagem do próprio Guardião', async () => {
    const a = api();
    const { result } = renderHook(() => useGuardian(a, fb as never));
    await act(async () => { await result.current.open('c-bia'); });
    render(<GuardianPanel guardian={result.current} />);
    const sheet = screen.getByRole('region', { name: 'Ficha de Bia' });
    fireEvent.change(within(sheet).getByRole('combobox', { name: 'Intervenção' }), { target: { value: 'summon' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Aplicar…' }));
    fireEvent.change(within(sheet).getByLabelText('Nome para confirmar'), { target: { value: 'Bia' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(a.intervene).toHaveBeenCalledWith('c-bia', { kind: 'summon', to: 'c-guarda', confirm: 'Bia' }));
  });
});
