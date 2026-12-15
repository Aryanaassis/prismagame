/**
 * Prévia da obra no mapa (spec 051 FR-003): o seletor de formato publica a escolha; o mapa assina e redesenha.
 * Fica fora do estado do React e da camada assada: mudar a prévia não re-renderiza a tela nem refaz o mapa.
 */
import type { ModularKind } from './build-view';
import type { Axial } from './protocol';

export interface BuildPreview {
  readonly coord: Axial;
  readonly kind: ModularKind;
  /** A escolha no seletor (6 bits). */
  readonly mask: number;
  /** O que já está construído no hexágono: não entra na prévia. */
  readonly currentMask: number;
  /** Tipo de piso ou de parede, para a cor. */
  readonly material: string;
}

let current: BuildPreview | null = null;
const listeners = new Set<() => void>();

const same = (a: BuildPreview | null, b: BuildPreview | null): boolean =>
  a === b ||
  (a !== null && b !== null && a.coord.q === b.coord.q && a.coord.r === b.coord.r && a.kind === b.kind && a.mask === b.mask && a.currentMask === b.currentMask && a.material === b.material);

export function setBuildPreview(next: BuildPreview | null): void {
  if (same(current, next)) return;
  current = next;
  for (const listener of listeners) listener();
}

export const buildPreview = (): BuildPreview | null => current;

export function subscribeBuildPreview(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
