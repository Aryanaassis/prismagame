/**
 * Vigor e mana no cliente (spec 073 FR-005): o texto das barras, a preferência de correr e o preço da magia com a mana.
 * Os números vêm do servidor; aqui só se mostra.
 */
import { formatWait } from './hunt-view';
import type { Catalog, CharacterState, Health } from './protocol';
import { rideOf } from './worn';

export interface VitalText {
  readonly label: string;
  readonly current: number;
  readonly max: number;
  /** "Vigor 40/100 · cheio em 3 min" */
  readonly long: string;
}

/** O ponto de agora sai da hora em que enche, como na vida. */
function pointsNow(v: Health, now: number): number {
  if (v.fullAt === null || !v.msPerPoint) return v.current;
  return Math.max(v.current, Math.min(v.max, v.max - Math.ceil((v.fullAt - now) / v.msPerPoint)));
}

export function vitalText(label: 'Vigor' | 'Mana', v: Health, now: number): VitalText {
  const current = pointsNow(v, now);
  const base = { label, current, max: v.max };
  const full = label === 'Mana' ? 'cheia' : 'cheio';
  if (current >= v.max || v.fullAt === null) return { ...base, long: `${label} ${current}/${v.max}` };
  return { ...base, long: `${label} ${current}/${v.max} · ${full} em ${formatWait(Math.max(0, v.fullAt - now))}` };
}

/** Vigor e mana do personagem; vazio em servidor que ainda não os manda. */
export const vitalTexts = (character: Pick<CharacterState, 'vitals'>, now: number): VitalText[] =>
  character.vitals ? [vitalText('Vigor', character.vitals.stamina, now), vitalText('Mana', character.vitals.mana, now)] : [];

const RUN_KEY = 'prismma.correr';
let running: boolean | null = null;
const listeners = new Set<() => void>();

/** Correr é uma preferência deste aparelho: vale para o próximo destino. */
export function wantsRun(): boolean {
  if (running === null) {
    try { running = window.localStorage.getItem(RUN_KEY) === '1'; } catch { running = false; }
  }
  return running;
}

export function toggleRun(): void {
  running = !wantsRun();
  try { window.localStorage.setItem(RUN_KEY, running ? '1' : '0'); } catch { /* sem armazenamento, vale até fechar */ }
  for (const cb of listeners) cb();
}

export function subscribeRun(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

/** Por que correr não adianta agora; null se adianta. */
export function runBlocked(character: CharacterState, catalog: Catalog | null): string | null {
  if (character.vessels?.some((v) => v.at === null)) return 'No barco não se corre.';
  // o que está em uso, não o que se carrega: quem desmonta corre (spec 075)
  return rideOf(character, catalog).paced ? 'Com montaria ou carroça não se corre: desmonte no Inventário.' : null;
}

/** O preço em vida dividido: a mana paga até a parte dela, o corpo paga o resto. */
export function splitPrice(price: number, mana: { readonly current: number; readonly share: number } | undefined): { readonly health: number; readonly mana: number } {
  const paid = mana ? Math.min(Math.floor(price * mana.share), mana.current) : 0;
  return { health: price - paid, mana: paid };
}
