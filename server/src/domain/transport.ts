/**
 * Transporte: montarias e veículos (spec 027; DEC-84, DEC-90).
 *
 * Sem teleporte nem fast-travel: montarias e veículos apenas reduzem o tempo de cada passo (fator em [0.25, 1]) e
 * ampliam a capacidade de carga. Conta no máximo 1 montaria ativa + 1 veículo ativo (sem empilhar duplicatas).
 */

export type TransportKind = 'MOUNT' | 'VEHICLE';
export const TRANSPORT_KINDS: readonly TransportKind[] = ['MOUNT', 'VEHICLE'];

/** Menor fator permitido (teto de 4× a pé) e passo mínimo em ms: nunca viagem instantânea (DEC-84). */
export const MIN_SPEED_FACTOR = 0.25;
export const MIN_STEP_MS = 100;

export interface TransportSpec {
  readonly id: string;
  readonly name: string;
  readonly kind: TransportKind;
  /** Multiplicador de tempo por passo em [0.25, 1] (ex.: 0.6 = 40% mais rápido). */
  readonly speedFactor: number;
  /** Bônus de capacidade de carga em gramas (ex.: 50_000 = +50 kg). */
  readonly carryBonusGrams: number;
}

export interface TransportProfile {
  readonly bestMount: TransportSpec | null;
  readonly bestVehicle: TransportSpec | null;
  readonly speedFactor: number;
  readonly carryBonusGrams: number;
}

export const ON_FOOT: TransportProfile = {
  bestMount: null,
  bestVehicle: null,
  speedFactor: 1,
  carryBonusGrams: 0,
};

function betterSpec(current: TransportSpec | null, candidate: TransportSpec): TransportSpec {
  if (!current) return candidate;
  if (candidate.carryBonusGrams !== current.carryBonusGrams) {
    return candidate.carryBonusGrams > current.carryBonusGrams ? candidate : current;
  }
  return candidate.speedFactor < current.speedFactor ? candidate : current;
}

/** Calcula o perfil de transporte efetivo a partir dos itens no inventário (1 montaria + 1 veículo). */
export function effectiveTransport(
  inventory: readonly { readonly itemId: string; readonly quantity: number }[],
  catalog: ReadonlyMap<string, TransportSpec>,
): TransportProfile {
  let bestMount: TransportSpec | null = null;
  let bestVehicle: TransportSpec | null = null;
  for (const stack of inventory) {
    if (stack.quantity <= 0) continue;
    const spec = catalog.get(stack.itemId);
    if (!spec) continue;
    if (spec.kind === 'MOUNT') bestMount = betterSpec(bestMount, spec);
    else bestVehicle = betterSpec(bestVehicle, spec);
  }
  if (!bestMount && !bestVehicle) return ON_FOOT;
  // Quando puxa veículo, a velocidade respeita o veículo; sem veículo, usa a montaria.
  const rawSpeed = bestVehicle
    ? bestMount
      ? Math.max(bestVehicle.speedFactor, bestMount.speedFactor)
      : bestVehicle.speedFactor
    : bestMount!.speedFactor;
  return {
    bestMount,
    bestVehicle,
    speedFactor: Math.min(1, Math.max(MIN_SPEED_FACTOR, rawSpeed)),
    carryBonusGrams: (bestMount?.carryBonusGrams ?? 0) + (bestVehicle?.carryBonusGrams ?? 0),
  };
}

/** Tempo de passo ajustado pelo transporte, com piso estritamente positivo (DEC-84). */
export function travelStepMs(baseStepMs: number, profile: TransportProfile): number {
  return Math.max(MIN_STEP_MS, Math.round(baseStepMs * profile.speedFactor));
}

/** Capacidade total de carga em gramas (base do personagem + transporte). */
export function effectiveCarryCapacity(baseWeightMax: number, profile: TransportProfile): number {
  return baseWeightMax + profile.carryBonusGrams;
}

/** Índice por itemId para consulta O(1) nas rotas de jogo. */
export function transportCatalog(transports: readonly TransportSpec[] | undefined): ReadonlyMap<string, TransportSpec> {
  return new Map((transports ?? []).map((t) => [t.id, t]));
}

/** Valida a seção `transports` do pacote de conteúdo (vazia = válido). */
export function transportErrors(transports: readonly TransportSpec[] | undefined, itemIds: ReadonlySet<string>): string[] {
  if (!transports) return [];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const t of transports) {
    if (seen.has(t.id)) errors.push(`transporte duplicado: ${t.id}`);
    seen.add(t.id);
    if (!itemIds.has(t.id)) errors.push(`transporte ${t.id}: item inexistente`);
    if (!t.name?.trim()) errors.push(`transporte ${t.id}: sem nome`);
    if (!TRANSPORT_KINDS.includes(t.kind)) errors.push(`transporte ${t.id}: tipo desconhecido ${t.kind}`);
    if (!(Number.isFinite(t.speedFactor) && t.speedFactor >= MIN_SPEED_FACTOR && t.speedFactor <= 1)) {
      errors.push(`transporte ${t.id}: speedFactor fora de [${MIN_SPEED_FACTOR}, 1]`);
    }
    if (!(Number.isInteger(t.carryBonusGrams) && t.carryBonusGrams >= 0)) {
      errors.push(`transporte ${t.id}: carryBonusGrams deve ser inteiro >= 0`);
    }
  }
  return errors;
}
