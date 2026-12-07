/** URL do fluxo de eventos: explícita (NEXT_PUBLIC_GAME_WS_URL) ou mesmo host da página, porta do servidor. */
export function eventStreamUrl(location: { protocol: string; hostname: string }, configured?: string): string {
  if (configured) return configured;
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${location.hostname}:8080/v1/events`;
}
