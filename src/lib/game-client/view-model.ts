/**
 * Lógica de apresentação pura (testável sem DOM). Dicas ao jogador — o servidor continua decidindo.
 */
import { hexDistance } from './hex-layout';
import type { Axial, Catalog, CharacterState, Tile } from './protocol';

/** `label` é o nome acessível completo; `target` e `time` alimentam a lista de comandos (spec 007 FR-002). */
export type TileAction =
  | { kind: 'gather'; resourceId: string; label: string; target: string; enabled: boolean; hint?: string }
  | { kind: 'move'; label: string; target: string; time?: string; enabled: boolean; hint?: string };

/** 100 (armazenado) → "10.0" (exibição). */
export function formatSkill(value: number): string {
  return (value / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

const SKILL_LABEL: Readonly<Record<string, string>> = { woodcutting: 'Lenhador', mining: 'Mineração', foraging: 'Coleta', crafting: 'Artesania', combat: 'Combate', defense: 'Defesa' };

/** Nome da skill para o jogador; id desconhecido aparece cru (nunca some). */
export function skillLabel(skillId: string): string {
  return SKILL_LABEL[skillId] ?? skillId;
}

const minus = (v: number) => (v < 0 ? `−${-v}` : String(v));

/** "Q 3, R −2", com o sinal de menos tipográfico (Cap. III 2.1). */
export function formatCoord({ q, r }: Axial): string {
  return `Q ${minus(q)}, R ${minus(r)}`;
}

/** Local da barra de status: "Montanha · Q 3, R −2"; fora do viewport carregado, só as coordenadas. */
export function locationText(position: Axial, tiles: readonly Tile[], terrainName: (terrain: string) => string): string {
  const tile = tiles.find((t) => t.coord.q === position.q && t.coord.r === position.r);
  return tile ? `${terrainName(tile.terrain)} · ${formatCoord(position)}` : formatCoord(position);
}

export function formatKg(grams: number): string {
  return `${(grams / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`;
}

export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  BUSY: 'Seu personagem já está ocupado.',
  NOT_AT_LOCATION: 'Você precisa estar neste hexágono ou ao lado dele.',
  BLOCKED: 'Há algo sólido no caminho.',
  RESOURCE_UNAVAILABLE: 'Não há mais deste recurso aqui.',
  MISSING_TOOL: 'Você não tem a ferramenta necessária.',
  MISSING_SKILL: 'Você não tem a habilidade necessária.',
  OVERWEIGHT: 'Seu inventário está pesado demais.',
  NOT_ADJACENT: 'Só é possível mover para um hexágono vizinho.',
  NO_SUCH_TILE: 'Esse hexágono não existe.',
  REQUIRES_VESSEL: 'É preciso uma embarcação para entrar na água.',
  SKILL_TOO_LOW: 'Sua habilidade ainda é baixa para esta receita.',
  MISSING_INPUTS: 'Faltam materiais para esta receita.',
  UNKNOWN_RECIPE: 'Esta receita não existe mais.',
  TOO_WOUNDED: 'Você está ferido demais para caçar.',
  CREATURE_NOT_HERE: 'Essa criatura não vive neste lugar.',
  UNKNOWN_CREATURE: 'Esta criatura não existe mais.',
  INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  NAME_TAKEN: 'Este nome já está em uso.',
  CHARACTER_LIMIT: 'Limite de 3 personagens por conta atingido.',
  ACCOUNT_CLOSED: 'Esta conta está sendo eliminada.',
  FORBIDDEN: 'Acesso restrito a administradores.',
  INVALID_EDIT: 'Edição recusada pelo servidor.',
  TILE_NOT_FOUND: 'Esse hexágono não existe.',
  TILE_OCCUPIED: 'Há personagens neste hexágono: não é possível apagá-lo.',
  WEIGHT_OVERFLOW: 'O novo peso deixaria inventários acima do limite.',
  INVALID_RADIUS: 'Raio inválido (0–20).',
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

/**
 * Ações do menu contextual de um hexágono, com o motivo quando indisponível. A coleta alcança 1 m: o próprio
 * hexágono ou um vizinho, já que árvore e pedra não se pisam (spec 008 FR-012); no vizinho, o passo vem por último.
 */
export function tileActions(tile: Tile, character: CharacterState, catalog: Catalog): TileAction[] {
  const distance = hexDistance(tile.coord, character.position);
  if (distance > 1) return [];
  const busy = character.activeJob !== null;
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
  const gathers = Object.entries(tile.resources)
    .filter(([, stock]) => stock > 0)
    .map(([resourceId]) => gatherAction(resourceId, { busy, tools, catalog, character }));
  return distance === 1 ? [...gathers, moveAction(tile, busy, catalog)] : gathers;
}

const MOVE_TARGET = 'Para cá';

/** Mover a um vizinho, com a duração estimada pelo custo do bioma de destino (spec 003). O servidor decide. */
function moveAction(tile: Tile, busy: boolean, catalog: Catalog): TileAction {
  const biome = catalog.biomes.find((b) => b.id === tile.terrain);
  if (biome?.traversal === 'WATER') return { kind: 'move', label: 'Mover para cá', target: MOVE_TARGET, enabled: false, hint: ERROR_MESSAGES.REQUIRES_VESSEL };
  // Objeto sólido (spec 008 FR-008); objeto fora do catálogo não bloqueia, a mesma regra do servidor.
  if (tile.object && catalog.objects?.find((o) => o.id === tile.object)?.blocks) {
    return { kind: 'move', label: 'Mover para cá', target: MOVE_TARGET, enabled: false, hint: ERROR_MESSAGES.BLOCKED };
  }
  // Terreno fora do catálogo: custo 1, a mesma regra do servidor.
  const time = formatSeconds(Math.round(catalog.moveTimeMs * (biome?.moveCost ?? 1)));
  const base = { kind: 'move' as const, label: `Mover para cá · ${time}`, target: MOVE_TARGET, time };
  return busy ? { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY } : { ...base, enabled: true };
}

/** 4800 → "4,8 s". */
export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

function gatherAction(
  resourceId: string,
  ctx: { busy: boolean; tools: Set<string>; catalog: Catalog; character: CharacterState },
): TileAction {
  const resource = ctx.catalog.resources.find((r) => r.id === resourceId);
  const itemName = ctx.catalog.items.find((i) => i.id === resource?.itemId)?.name ?? resourceId;
  const label = `Coletar ${itemName}`;
  const base = { kind: 'gather' as const, resourceId, label, target: itemName };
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
