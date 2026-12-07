/**
 * Relay do transactional outbox (docs/central-system.md §5): lê eventos confirmados, entrega e marca
 * como publicados na MESMA transação. Falha na entrega ⇒ rollback ⇒ reenvio (at-least-once);
 * o cliente deduplica por `eventId`.
 */
import type { Clock, EventPublisher, UnitOfWork } from './ports';

export interface RelayDeps {
  readonly uow: UnitOfWork;
  readonly publisher: EventPublisher;
  readonly clock: Clock;
}

export function relayOutbox(deps: RelayDeps, options: { batchSize: number }): Promise<number> {
  return deps.uow.run(async (store) => {
    const events = await store.fetchUnpublishedEvents(options.batchSize);
    for (const event of events) await deps.publisher.publish(event);
    await store.markEventsPublished(
      events.map((e) => e.eventId),
      deps.clock.now(),
    );
    return events.length;
  });
}
