/**
 * Lógica de apresentação pura (testável sem DOM). Dicas ao jogador — o servidor continua decidindo.
 */
import { hexDistance } from './hex-layout';
import type { Catalog, CharacterState, Tile } from './protocol';

export type TileAction =
  | { kind: 'gather'; resourceId: string; label: string; enabled: boolean; hint?: string }
  | { kind: 'move'; label: string; enabled: boolean; hint?: string };

/** 100 (armazenado) → "10.0" (exibição). */
export function formatSkill(value: number): string {
  return (value / 10).toFixed(1);
}

export function formatKg(grams: number): string {
  return `${(grams / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`;
}

export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  BUSY: 'Seu personagem já está ocupado.',
  NOT_AT_LOCATION: 'Você precisa estar neste hexágono.',
  RESOURCE_UNAVAILABLE: 'Não há mais deste recurso aqui.',
  MISSING_TOOL: 'Você não tem a ferramenta necessária.',
  MISSING_SKILL: 'Você não tem a habilidade necessária.',
  OVERWEIGHT: 'Seu inventário está pesado demais.',
  NOT_ADJACENT: 'Só é possível mover para um hexágono vizinho.',
  NO_SUCH_TILE: 'Esse hexágono não existe.',
  REQUIRES_VESSEL: 'É preciso uma embarcação para entrar na água.',
  INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  NAME_TAKEN: 'Este nome já está em uso.',
  INVALID_NAME: 'Nome inválido: use 3–50 letras, espaços, hífen ou apóstrofo.',
  INVALID_EMAIL: 'E-mail inválido.',
  PASSWORD_TOO_SHORT: 'A senha precisa de pelo menos 12 caracteres.',
  PASSWORD_TOO_LONG: 'A senha pode ter no máximo 128 caracteres.',
  RATE_LIMITED: 'Muitas tentativas. Aguarde um minuto.',
  UNAUTHENTICATED: 'Sua sessão expirou. Entre novamente.',
  NETWORK_ERROR: 'Sem conexão com o servidor.',
};

export function errorMessage(code: string): string {
  return ERROR_MESSAGES[code] ?? 'Algo deu errado. Tente novamente.';
}

/** Ações do menu contextual de um hexágono, com o motivo quando indisponível. */
export function tileActions(tile: Tile, character: CharacterState, catalog: Catalog): TileAction[] {
  const distance = hexDistance(tile.coord, character.position);
  const busy = character.activeJob !== null;
  if (distance === 1) return [busy ? { kind: 'move', label: 'Mover para cá', enabled: false, hint: ERROR_MESSAGES.BUSY } : { kind: 'move', label: 'Mover para cá', enabled: true }];
  if (distance !== 0) return [];
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
  return Object.entries(tile.resources)
    .filter(([, stock]) => stock > 0)
    .map(([resourceId]) => gatherAction(resourceId, { busy, tools, catalog, character }));
}

function gatherAction(
  resourceId: string,
  ctx: { busy: boolean; tools: Set<string>; catalog: Catalog; character: CharacterState },
): TileAction {
  const resource = ctx.catalog.resources.find((r) => r.id === resourceId);
  const itemName = ctx.catalog.items.find((i) => i.id === resource?.itemId)?.name ?? resourceId;
  const label = `Coletar ${itemName}`;
  const base = { kind: 'gather' as const, resourceId, label };
  if (ctx.busy) return { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY };
  if (resource?.requiredToolTag && !ctx.tools.has(resource.requiredToolTag)) return { ...base, enabled: false, hint: ERROR_MESSAGES.MISSING_TOOL };
  if (resource && !ctx.character.skills.some((s) => s.skillId === resource.requiredSkillId)) return { ...base, enabled: false, hint: ERROR_MESSAGES.MISSING_SKILL };
  return { ...base, enabled: true };
}

/** Progresso da ação atual em [0, 1], com base no horário de conclusão calculado pelo servidor. */
export function actionProgress(startedAt: number, completesAt: number, now: number): number {
  if (completesAt <= startedAt) return 1;
  return Math.min(1, Math.max(0, (now - startedAt) / (completesAt - startedAt)));
}
