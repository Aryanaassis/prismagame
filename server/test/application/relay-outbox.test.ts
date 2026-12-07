import { relayOutbox } from '../../src/application/relay-outbox';
import { startGather } from '../../src/application/start-gather';
import type { EventPublisher, OutboxEvent } from '../../src/application/ports';
import { buildWorld } from '../support/world';

const START = { playerId: 'player-of-c1', characterId: 'c1', resourceId: 'wood', target: { q: 0, r: 0 } };

class Collector implements EventPublisher {
  readonly delivered: OutboxEvent[] = [];
  failing = false;
  async publish(event: OutboxEvent): Promise<void> {
    if (this.failing) throw new Error('cliente indisponível');
    this.delivered.push(event);
  }
}

describe('relay do outbox (entrega at-least-once)', () => {
  it('entrega os eventos ao dono, em ordem, e não reentrega', async () => {
    const w = buildWorld();
    const publisher = new Collector();
    await startGather(w.deps, START);

    expect(await relayOutbox({ uow: w.uow, publisher, clock: w.clock }, { batchSize: 50 })).toBe(1);
    expect(publisher.delivered).toMatchObject([{ type: 'ACTION_STARTED', playerId: 'player-of-c1', characterId: 'c1', jobId: 'job-1' }]);
    expect(await relayOutbox({ uow: w.uow, publisher, clock: w.clock }, { batchSize: 50 })).toBe(0);
  });

  it('falha na entrega não marca como publicado: o evento é reenviado depois', async () => {
    const w = buildWorld();
    const publisher = new Collector();
    await startGather(w.deps, START);

    publisher.failing = true;
    await expect(relayOutbox({ uow: w.uow, publisher, clock: w.clock }, { batchSize: 50 })).rejects.toThrow('cliente indisponível');
    publisher.failing = false;
    expect(await relayOutbox({ uow: w.uow, publisher, clock: w.clock }, { batchSize: 50 })).toBe(1);
    expect(publisher.delivered).toHaveLength(1);
  });
});
