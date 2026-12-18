/**
 * Como se coleta (spec 079; DEC-164): um golpe, até o objeto acabar ou itinerante (seguindo para o próximo, pagando
 * vigor). Preferência do aparelho, como a corrida; vale para a próxima coleta.
 */
export type GatherChoice = 'once' | 'repeat' | 'roam';

const KEY = 'prismma.coleta';
const ORDER: readonly GatherChoice[] = ['once', 'repeat', 'roam'];
let current: GatherChoice | null = null;
const listeners = new Set<() => void>();

export function gatherChoice(): GatherChoice {
  if (current === null) {
    try { current = (ORDER as readonly string[]).includes(window.localStorage.getItem(KEY) ?? '') ? (window.localStorage.getItem(KEY) as GatherChoice) : 'once'; } catch { current = 'once'; }
  }
  return current;
}

/** Próximo modo: um golpe → até acabar → itinerante → um golpe. */
export function cycleGather(): void {
  current = ORDER[(ORDER.indexOf(gatherChoice()) + 1) % ORDER.length]!;
  try { window.localStorage.setItem(KEY, current); } catch { /* sem armazenamento, vale até fechar */ }
  listeners.forEach((fn) => fn());
}

export function subscribeGather(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

/** O que vai ao servidor: nada para um golpe só. */
export const gatherMode = (): 'repeat' | 'roam' | undefined => (gatherChoice() === 'once' ? undefined : (gatherChoice() as 'repeat' | 'roam'));

export const GATHER_LABEL: Readonly<Record<GatherChoice, string>> = {
  once: 'Coleta: um golpe por clique (F)',
  repeat: 'Coleta: até o objeto acabar (F)',
  roam: 'Coleta itinerante: segue para o próximo, 25 de vigor a cada mudança (F)',
};

/** Por que a coleta automática parou, para o diário. */
export const AUTO_STOP_TEXT: Readonly<Record<string, string>> = {
  DEPLETED: 'o recurso acabou',
  TIRED: 'sem vigor para seguir (descanse ou coma)',
  NOTHING_NEAR: 'nada mais por perto',
  OVERWEIGHT: 'a carga está cheia',
  MISSING_TOOL: 'falta a ferramenta',
  TERRITORY_PROTECTED: 'a terra tem dono',
};
