'use client';
/**
 * Cliente do MVP sobre o servidor autoritativo (spec 001 T-403). Rota nova (Strangler Fig):
 * o protótipo local em /game segue intacto até a decisão do PO.
 */
import { useMemo } from 'react';
import { PlayScreen } from '@/components/play/PlayScreen';
import { useGame } from '@/hooks/useGame';
import { createGameApi } from '@/lib/game-client/api';
import { connectEventStream, type EventStreamHandlers, type SocketLike } from '@/lib/game-client/events';
import { eventStreamUrl } from '@/lib/game-client/ws-url';

export default function PlayPage() {
  const deps = useMemo(
    () => ({
      api: createGameApi(),
      openEvents: (handlers: EventStreamHandlers) =>
        connectEventStream(
          {
            url: eventStreamUrl(window.location, process.env.NEXT_PUBLIC_GAME_WS_URL),
            createSocket: (url) => new WebSocket(url) as unknown as SocketLike,
          },
          handlers,
        ),
    }),
    [],
  );
  return <PlayScreen session={useGame(deps)} />;
}
