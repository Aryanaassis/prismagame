/**
 * Caçada na tela (spec 006 FR-012 e FR-013): vida, opções do hexágono e relato. Puro: o servidor decide quem pode
 * caçar, o risco e o resultado; aqui só se traduz para o jogador.
 */
import type { Catalog, CharacterState, Health, HuntOptions, RiskBand } from './protocol';
import { ERROR_MESSAGES, errorMessage, formatSeconds, skillLabel } from './view-model';
import { biomeStyle } from './biomes';

export const RISK_LABEL: Readonly<Record<RiskBand, string>> = { LOW: 'Risco baixo', MEDIUM: 'Risco médio', HIGH: 'Risco alto' };

/** Espera até a vida encher: "30 s", "2 min 24 s", "10 min". */
export function formatWait(ms: number): string {
  // para cima: nunca promete a vida cheia antes da hora
  const seconds = Math.ceil(ms / 1000);
  if (seconds <= 60) return `${seconds} s`;
  const rest = seconds % 60;
  return rest === 0 ? `${Math.floor(seconds / 60)} min` : `${Math.floor(seconds / 60)} min ${rest} s`;
}

/**
 * Vida de agora, derivada da hora em que enche e do ritmo do servidor (a mesma conta do servidor, de trás para a
 * frente): sobe na tela entre leituras. Nunca abaixo da leitura nem acima do máximo.
 */
function healthNow(health: Health, now: number): number {
  if (health.fullAt === null || !health.msPerPoint) return health.current;
  const missing = Math.ceil((health.fullAt - now) / health.msPerPoint);
  return Math.min(health.max, Math.max(health.current, health.max - missing));
}

/** Curto para a barra de status; longo com o tempo até encher (ou a regeneração parada na caçada). */
export interface HealthText {
  readonly short: string;
  readonly long: string;
  readonly current: number;
  readonly max: number;
}

export function healthText(health: Health, now: number): HealthText {
  const current = healthNow(health, now);
  const short = `Vida ${current}/${health.max}`;
  const base = { short, current, max: health.max };
  if (current >= health.max) return { ...base, long: short };
  if (health.fullAt === null) return { ...base, long: `${short} · sem regenerar durante a caçada` };
  const wait = health.fullAt - now;
  return { ...base, long: `${short} · cheia em ${wait > 0 ? formatWait(wait) : 'instantes'}` };
}

export interface HuntAction {
  readonly kind: 'hunt';
  readonly creatureId: string;
  readonly label: string;
  /** Para a lista de comandos (spec 007 FR-002): o alvo e a duração, sem o verbo, que vira o título do grupo. */
  readonly target: string;
  readonly time: string;
  readonly risk: string;
  readonly enabled: boolean;
  readonly hint?: string;
}

/** Botões de caça do hexágono onde o personagem está; sem opções (servidor antigo, outro hexágono), nenhum. */
export function huntActions(options: HuntOptions | null, character: CharacterState): HuntAction[] {
  if (!options) return [];
  const busy = character.activeJob !== null;
  return options.creatures.map((c) => {
    const time = formatSeconds(c.durationMs);
    const base = { kind: 'hunt' as const, creatureId: c.creatureId, label: `Caçar ${c.name} · ${time}`, target: c.name, time, risk: RISK_LABEL[c.risk] };
    if (busy) return { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY };
    return c.available ? { ...base, enabled: true } : { ...base, enabled: false, hint: errorMessage(c.reason ?? '') };
  });
}

/** "Área: Floresta 80% · Planície 15%": onde se caça (spec 013 FR-005), os dois biomas de maior parte. */
export function huntAreaText(options: HuntOptions | null): string | null {
  const top = (options?.habitat ?? []).slice(0, 2);
  if (top.length === 0) return null;
  return `Área: ${top.map((h) => `${biomeStyle(h.biome).name} ${Math.round(h.share * 100)}%`).join(' · ')}`;
}

export function creatureName(creatureId: unknown, catalog: Catalog | null): string {
  return catalog?.creatures?.find((c) => c.id === creatureId)?.name ?? String(creatureId ?? '');
}

const tenths = (v: number) => (v / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** " · Combate +0,1 · Defesa +0,1": ganhos em décimos, como o valor armazenado. */
function gainsText(gains: unknown, skills: { attack: string; defense: string }): string {
  const g = (gains ?? {}) as { attack?: unknown; defense?: unknown };
  const part = (v: unknown, skill: string) => (typeof v === 'number' && v > 0 ? ` · ${skillLabel(skill)} +${tenths(v)}` : '');
  return `${part(g.attack, skills.attack)}${part(g.defense, skills.defense)}`;
}

function lootText(loot: unknown, catalog: Catalog | null): string {
  const list = Array.isArray(loot) ? (loot as { itemId: string; quantity: number }[]) : [];
  if (list.length === 0) return 'nada aproveitável';
  return list.map((l) => `+${l.quantity} ${catalog?.items.find((i) => i.id === l.itemId)?.name ?? l.itemId}`).join(', ');
}

const DEFAULT_SKILLS = { attack: 'combat', defense: 'defense' };

/** Relato da caçada concluída (FR-012): vitória com loot e vida perdida, derrota com a vida que sobrou, ou fuga. */
export function huntCompletedText(
  payload: Readonly<Record<string, unknown>>,
  catalog: Catalog | null,
  skills: { attack: string; defense: string } = DEFAULT_SKILLS,
): { tone: 'success' | 'info' | 'warning'; text: string } {
  const name = creatureName(payload.creatureId, catalog);
  const gains = gainsText(payload.gains, skills);
  const lost = typeof payload.damageTaken === 'number' && payload.damageTaken > 0 ? ` · −${payload.damageTaken} vida` : '';
  if (payload.result === 'VICTORY') return { tone: 'success', text: `Venceu ${name}: ${lootText(payload.loot, catalog)}${lost}${gains}` };
  if (payload.result === 'DEFEAT') return { tone: 'warning', text: `Derrotado por ${name} · vida ${String(payload.health)}${gains}` };
  return { tone: 'info', text: `${name} escapou${lost}${gains}` };
}
