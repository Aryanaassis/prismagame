import { resetPresence, setPresence } from '../../src/application/presence';
import { resolveJob } from '../../src/application/resolve-job';
import { startGather } from '../../src/application/start-gather';
import { buildWorld } from '../support/world';

describe('presença dirige a validação final do Fluxo de Ação', () => {
  it('jogador conectado: a coleta conclui; desconectado: é cancelada', async () => {
    const w = buildWorld();
    await setPresence(w.deps, 'player-of-c1', true);
    const started = await startGather(w.deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } });
    if (!started.ok) throw new Error('não iniciou');
    w.clock.advance(started.completesAt - w.clock.now());
    expect(await resolveJob(w.deps, started.jobId)).toBe('RESOLVED');

    await setPresence(w.deps, 'player-of-c1', false);
    const again = await startGather(w.deps, { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } });
    if (!again.ok) throw new Error('não iniciou');
    w.clock.advance(again.completesAt - w.clock.now());
    expect(await resolveJob(w.deps, again.jobId)).toBe('CANCELLED');
  });

  it('resetPresence deixa todos offline (boot após crash)', async () => {
    const w = buildWorld();
    await setPresence(w.deps, 'player-of-c1', true);
    await resetPresence(w.deps);
    expect(w.uow.snapshot().characters['c1']?.isOnline).toBe(false);
  });
});
