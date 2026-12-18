/**
 * A hora do servidor no cliente (estudo 38): toda hora que o servidor manda (fim do passo, chegada, renascimento) é
 * do relógio dele; comparada com o relógio do computador, um relógio adiantado ou atrasado fazia o personagem saltar
 * ou se arrastar no mapa e as barras mentirem. Cada hora recebida é um limite inferior da hora do servidor naquele
 * instante (ela foi marcada antes de chegar); a diferença é o maior desses limites recentes.
 */
const WINDOW = 32;
let samples: number[] = [];
let offset = 0;

/** Uma hora do servidor marcada antes de agora (evento, cabeçalho Date). */
export function noteServerTime(serverMs: number, localNow: number = Date.now()): void {
  if (!Number.isFinite(serverMs)) return;
  samples = [...samples.slice(1 - WINDOW), serverMs - localNow];
  offset = Math.max(...samples);
}

/** O relógio do computador corrigido para o do servidor. */
export const serverNow = (): number => Date.now() + offset;

/** Para os testes. */
export function resetServerClock(): void {
  samples = [];
  offset = 0;
}
