/**
 * Atalhos de teclado e utilitários puros do Cockpit Desktop (spec 028; DEC-91).
 */
import type { Axial } from './protocol';

export type ShortcutAction =
  | { readonly kind: 'toggle'; readonly screen: 'inventory' | 'skills' | 'magic' | 'clan' | 'journal' | 'social' }
  | { readonly kind: 'run' }
  | { readonly kind: 'close' }
  | { readonly kind: 'help' };

export interface ShortcutEntry {
  readonly keyLabel: string;
  readonly description: string;
}

export const SHORTCUT_HELP: readonly ShortcutEntry[] = [
  { keyLabel: 'I', description: 'Abrir / fechar Inventário e Forja' },
  { keyLabel: 'K', description: 'Abrir / fechar Skills' },
  { keyLabel: 'M', description: 'Abrir / fechar Grimório e Magias' },
  { keyLabel: 'G', description: 'Abrir / fechar Clã e Guerra' },
  { keyLabel: 'J', description: 'Abrir / fechar Diário' },
  { keyLabel: 'C', description: 'Abrir / fechar Social, Cidades e Mercado' },
  { keyLabel: 'R', description: 'Correr / andar (correr gasta vigor)' },
  { keyLabel: 'Esc', description: 'Fechar janela ou menu aberto' },
  { keyLabel: '?', description: 'Mostrar esta ajuda de atalhos' },
];

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

interface KeyEventLike {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly target?: { readonly tagName?: string; readonly isContentEditable?: boolean } | null;
}

/** Traduz um evento de teclado em ação do desktop; ignora quando o foco está em campo editável ou com modificadores. */
export function resolveShortcut(event: KeyEventLike): ShortcutAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const tag = event.target?.tagName?.toUpperCase() ?? '';
  if (EDITABLE_TAGS.has(tag) || event.target?.isContentEditable) return null;
  if (event.key === 'Escape') return { kind: 'close' };
  if (event.key === '?') return { kind: 'help' };
  const lower = event.key.toLowerCase();
  if (lower === 'r') return { kind: 'run' };
  if (lower === 'i') return { kind: 'toggle', screen: 'inventory' };
  if (lower === 'k') return { kind: 'toggle', screen: 'skills' };
  if (lower === 'm') return { kind: 'toggle', screen: 'magic' };
  if (lower === 'g') return { kind: 'toggle', screen: 'clan' };
  if (lower === 'j') return { kind: 'toggle', screen: 'journal' };
  if (lower === 'c') return { kind: 'toggle', screen: 'social' };
  return null;
}

/** Escala canônica do hexatile em metros (spec 008 / spec 048): 1 m por hex (biomas/rios escalados por worldMacroScale). */
export const HEX_METERS = 1;

/** Distância hexagonal axial em passos entre dois hexágonos. */
export function hexDistance(a: Axial, b: Axial): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

/** Formata distância em hexes como metros ou quilômetros (50 m/hex; spec 048). */
export function formatHexDistance(hexes: number): string {
  const m = hexes * HEX_METERS;
  if (m === 0) return 'você está aqui';
  if (m >= 1000) return `${(m / 1000).toFixed(1).replace('.', ',')} km`;
  return `${m} m`;
}

/** Resumo visual da montaria/veículo no inventário (espelha spec 027 / DEC-90 só para exibição). */
export function transportSummary(inventory: Readonly<Record<string, number>>): { label: string | null; bonusGrams: number } {
  const hasCart = (inventory['wooden-cart'] ?? 0) > 0;
  const hasMule = (inventory['pack-mule'] ?? 0) > 0;
  const hasHorse = (inventory['riding-horse'] ?? 0) > 0;
  const mountBonus = hasMule ? 50_000 : hasHorse ? 20_000 : 0;
  const mountName = hasMule ? 'Mula' : hasHorse ? 'Cavalo' : null;
  const bonusGrams = mountBonus + (hasCart ? 120_000 : 0);
  if (hasCart && mountName) return { label: `${mountName} + Carroça`, bonusGrams };
  if (hasCart) return { label: 'Carroça', bonusGrams };
  return { label: mountName, bonusGrams };
}

/** Formata peso em quilos de forma compacta ("2,0 / 30 kg"). */
export function formatWeightKg(currentGrams: number, maxGrams: number): string {
  const cur = (currentGrams / 1000).toFixed(1).replace('.', ',');
  const max = Math.round(maxGrams / 1000);
  return `${cur} / ${max} kg`;
}
