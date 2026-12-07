import { eventStreamUrl } from '../ws-url';

it('deriva a URL do WebSocket do host da página (cookie é por host) ou usa a configurada', () => {
  expect(eventStreamUrl({ protocol: 'http:', hostname: 'localhost' })).toBe('ws://localhost:8080/v1/events');
  expect(eventStreamUrl({ protocol: 'https:', hostname: 'jogo.exemplo' })).toBe('wss://jogo.exemplo:8080/v1/events');
  expect(eventStreamUrl({ protocol: 'https:', hostname: 'x' }, 'wss://eventos.exemplo/v1/events')).toBe('wss://eventos.exemplo/v1/events');
});
