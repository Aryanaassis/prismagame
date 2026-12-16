/**
 * Lógica de apresentação pura (testável sem DOM). Dicas ao jogador — o servidor continua decidindo.
 */
import { hexDistance } from './hex-layout';
import type { Axial, Catalog, CharacterState, Level, Tile } from './protocol';

/** `label` é o nome acessível completo; `target` e `time` alimentam a lista de comandos (spec 007 FR-002). */
export type TileAction =
  | { kind: 'gather'; resourceId: string; label: string; target: string; verb?: string; enabled: boolean; hint?: string }
  | { kind: 'move'; label: string; target: string; time?: string; enabled: boolean; hint?: string; level?: Level };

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
  NO_STRUCTURE: 'Não há parede ou portão nesta face.',
  NOTHING_TO_REPAIR: 'Não há dano para reparar.',
  NOT_IN_CLAN: 'Você precisa estar num clã.',
  NOT_ALLOWED: 'Você não tem permissão para isso.',
  BLOCKED: 'Há algo sólido no caminho.',
  RESOURCE_UNAVAILABLE: 'Não há mais deste recurso aqui.',
  MISSING_TOOL: 'Você não tem a ferramenta necessária.',
  MISSING_SKILL: 'Você não tem a habilidade necessária.',
  OVERWEIGHT: 'Seu inventário está pesado demais.',
  NOT_ADJACENT: 'Só é possível mover para um hexágono vizinho.',
  TOO_FAR: 'Longe demais: escolha um destino a até 40 m.',
  NO_PATH: 'Não há caminho até lá.',
  ALREADY_THERE: 'Você já está aqui.',
  NO_SUCH_TILE: 'Esse hexágono não existe.',
  REQUIRES_VESSEL: 'É preciso uma embarcação para entrar na água.',
  SKILL_TOO_LOW: 'Sua habilidade ainda é baixa para esta receita.',
  MISSING_INPUTS: 'Faltam materiais.',
  UNKNOWN_STRUCTURE: 'Esta construção não existe mais.',
  UNBUILDABLE: 'Não se constrói aqui.',
  TILE_TAKEN: 'Já há algo neste hexágono.',
  NOTHING_TO_DISMANTLE: 'Não há nada deste tipo para desmontar aqui.',
  UNKNOWN_RECIPE: 'Esta receita não existe mais.',
  TOO_WOUNDED: 'Você está ferido demais para caçar.',
  CREATURE_NOT_HERE: 'Essa criatura não vive neste lugar.',
  UNKNOWN_CREATURE: 'Esta criatura não existe mais.',
  NO_PORTAL: 'O portal não está mais aqui.',
  ALREADY_EXPLORED: 'Você já explorou este portal hoje.',
  NOT_PROSPECTABLE: 'Só se prospecta a rocha da caverna.',
  NOTHING_LEFT: 'Não há mais veios a descobrir no mundo.',
  NOT_TERRAFORMABLE: 'Este chão não se transforma.',
  NOT_A_DUNGEON: 'Este portal não leva a uma masmorra.',
  NOT_IN_DUNGEON: 'Você não está numa masmorra.',
  NOT_AT_EXIT: 'Vá até a saída da masmorra.',
  NO_MERCHANT: 'Não há mercador aqui.',
  NOT_TRADED: 'O mercador não negocia este item.',
  MISSING_ITEMS: 'Você não tem o bastante deste item.',
  NOT_ENOUGH_COINS: 'Moedas insuficientes.',
  OUT_OF_STOCK: 'Esgotado: o estoque volta na próxima hora.',
  INVALID_QUANTITY: 'Quantidade inválida.',
  CANNOT_ATTACK_SELF: 'Você não pode atacar a si mesmo.',
  TARGET_NOT_FOUND: 'Alvo não encontrado.',
  TARGET_NOT_IN_RANGE: 'Alvo fora de alcance (máx. 1 m).',
  PVP_COOLDOWN: 'Aguarde 2 segundos entre golpes.',
  IN_SANCTUARY: 'Combate PvP proibido em Santuário.',
  NOVICE_PROTECTED: 'Proteção de novato ativa (skill < 50 ou perto do nascimento).',
  SAME_CLAN: 'Você não pode atacar membros do próprio clã.',
  ALLY_PROTECTED: 'Você não pode atacar membros de clãs Aliados.',
  NOT_CLAIMABLE: 'Só é possível reivindicar terra firme na superfície.',
  TOO_CLOSE_TO_SPAWN: 'Perto demais do nascimento (mínimo 6 hexágonos).',
  ALREADY_CLAIMED: 'Este hexágono já tem dono.',
  TERRITORY_LIMIT: 'Você atingiu o limite de hexágonos possuídos.',
  NOT_OWNER: 'Você não é o dono deste hexágono.',
  TERRITORY_PROTECTED: 'Apenas o dono (ou o clã dono) pode construir aqui.',
  NEEDS_TERRITORY: 'Só se constrói isso em hexágono seu ou do seu clã.',
  NEEDS_STATION: 'Precisa da estação (forja ou fogueira) ao lado.',
  WAR_ALREADY_ACTIVE: 'Já existe uma guerra em andamento entre estes clãs.',
  IN_TRUCE: 'Um dos clãs está em período de trégua (30 dias).',
  NO_ACTIVE_WAR: 'Não há guerra ativa contra este clã no momento.',
  TOWER_EXISTS: 'Já existe uma Torre de Controle neste hexágono.',
  TOWER_NOT_FOUND: 'Não há Torre de Controle neste hexágono.',
  CITY_NOT_FOUND: 'Cidade não encontrada.',
  TOO_CLOSE_TO_CITY: 'Perto demais de outra cidade (mínimo 25 hexágonos).',
  NO_PROPERTY_IN_CITY: 'Você precisa possuir ao menos um hexágono nesta cidade.',
  ALREADY_CANDIDATE: 'Você já é candidato neste ciclo eleitoral.',
  ALREADY_VOTED: 'Sua conta já votou nesta eleição (1 voto por conta).',
  NOT_A_CANDIDATE: 'Este personagem não é candidato neste ciclo.',
  NOT_MAYOR: 'Apenas o Prefeito da cidade pode alterar as políticas.',
  INVALID_TAX: 'A taxa deve estar entre 0% e 25%.',
  ORDER_NOT_FOUND: 'Ordem não encontrada neste mercado.',
  ORDER_CLOSED: 'Esta ordem já foi encerrada.',
  ORDER_LIMIT: 'Você atingiu o limite de ordens abertas.',
  CANNOT_BUY_OWN_ORDER: 'Você não pode comprar a própria ordem.',
  INVALID_MESSAGE: 'A mensagem precisa ter entre 1 e 300 caracteres.',
  CHAT_COOLDOWN: 'Aguarde 2 segundos antes de enviar outra mensagem.',
  INVALID_CREDENTIALS: 'E-mail ou senha incorretos.',
  EMAIL_TAKEN: 'Este e-mail já está em uso.',
  NAME_TAKEN: 'Este nome já está em uso.',
  CHARACTER_LIMIT: 'Limite de 3 personagens por conta atingido.',
  ACCOUNT_CLOSED: 'Esta conta está sendo eliminada.',
  FORBIDDEN: 'Acesso restrito a administradores.',
  INVALID_EDIT: 'Edição recusada pelo servidor.',
  TILE_NOT_FOUND: 'Esse hexágono não existe.',
  TILE_OCCUPIED: 'Há personagens neste hexágono.',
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
 * hexágono ou um vizinho, já que árvore e pedra não se pisam (spec 008 FR-012). Andar vale até 40 m, e numa entrada
 * de caverna troca-se de nível (spec 009); os passos vêm depois da coleta.
 */
export function tileActions(tile: Tile, character: CharacterState, catalog: Catalog): TileAction[] {
  const distance = hexDistance(tile.coord, character.position);
  if (distance > WALK_RADIUS) return [];
  const job = character.activeJob;
  // andando, dá para mudar de destino (spec 009 FR-006); em outra ação, não
  const ctx = { busy: job !== null && job.type !== 'MOVE', distance, catalog, level: character.level ?? 0 };
  const tools = new Set(Object.keys(character.inventory).flatMap((id) => catalog.items.find((i) => i.id === id)?.toolTag ?? []));
  // coleta no nível do personagem: na caverna, minera-se a rocha ao lado (spec 010 FR-001)
  const stocked = distance <= 1 ? Object.entries(tile.resources).filter(([, stock]) => stock > 0) : [];
  const several = stocked.length > 1;
  const gathers = stocked.map(([resourceId]) => gatherAction(resourceId, { busy: job !== null, tools, catalog, character, object: tile.object ?? null, several }));
  const walk = distance >= 1 ? [walkAction(tile, ctx)] : [];
  const climb = linksLevels(tile, catalog) ? [climbAction(ctx)] : [];
  return [...gathers, ...walk, ...climb];
}

/** Até onde vai um `move` (spec 009 Q1); o servidor decide, isto só evita oferecer o impossível. */
export const WALK_RADIUS = 40;

const MOVE_TARGET = 'Para cá';

interface MoveContext {
  readonly busy: boolean;
  readonly distance: number;
  readonly catalog: Catalog;
  readonly level: Level;
}

const linksLevels = (tile: Tile, catalog: Catalog) => Boolean(tile.object && catalog.objects?.find((o) => o.id === tile.object)?.linksLevels);
const meters = (n: number) => `${n} m`;

/** Ir até o hexágono (spec 009): o servidor acha o caminho e desvia; aqui só a distância e o que o próprio destino impede. */
function walkAction(tile: Tile, ctx: MoveContext): TileAction {
  const biome = ctx.catalog.biomes.find((b) => b.id === tile.terrain);
  const time = meters(ctx.distance);
  const base = { kind: 'move' as const, label: `Ir para cá · ${time}`, target: MOVE_TARGET, time };
  if (biome?.traversal === 'WATER') return { ...base, enabled: false, hint: ERROR_MESSAGES.REQUIRES_VESSEL };
  // Objeto sólido (spec 008 FR-008); objeto fora do catálogo não bloqueia, a mesma regra do servidor.
  if (tile.object && ctx.catalog.objects?.find((o) => o.id === tile.object)?.blocks) return { ...base, enabled: false, hint: ERROR_MESSAGES.BLOCKED };
  return ctx.busy ? { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY } : { ...base, enabled: true };
}

/** Descer ou subir pela entrada de caverna (spec 009 FR-009); de longe, anda até ela e troca de nível. */
function climbAction(ctx: MoveContext): TileAction {
  const down = ctx.level === 0;
  const time = ctx.distance === 0 && ctx.catalog.climbTimeMs ? formatSeconds(ctx.catalog.climbTimeMs) : meters(ctx.distance);
  const target = down ? 'Caverna' : 'Superfície';
  const base = { kind: 'move' as const, label: `${down ? 'Descer à caverna' : 'Subir à superfície'} · ${time}`, target, time, level: down ? (-1 as const) : (0 as const) };
  return ctx.busy ? { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY } : { ...base, enabled: true };
}

/** 4800 → "4,8 s". */
export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}

function gatherAction(
  resourceId: string,
  ctx: { busy: boolean; tools: Set<string>; catalog: Catalog; character: CharacterState; object: string | null; several: boolean },
): TileAction {
  const resource = ctx.catalog.resources.find((r) => r.id === resourceId);
  const itemName = ctx.catalog.items.find((i) => i.id === resource?.itemId)?.name ?? resourceId;
  // o verbo do objeto (spec 010 FR-005): "Cortar Árvore"; sem verbo, "Coletar Madeira". Objeto que dá mais de um
  // recurso (o Veio, spec 015) diz o que sai, para cada botão ter o seu nome: "Minerar Veio: Minério de Cobre"
  const object = ctx.object === null ? undefined : ctx.catalog.objects?.find((o) => o.id === ctx.object);
  const named = object?.verb ? `${object.verb} ${object.name}` : null;
  const label = named ? (ctx.several ? `${named}: ${itemName}` : named) : `Coletar ${itemName}`;
  const base = { kind: 'gather' as const, resourceId, label, target: itemName, ...(object?.verb ? { verb: object.verb } : {}) };
  if (ctx.busy) return { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY };
  if (resource?.requiredToolTag && !ctx.tools.has(resource.requiredToolTag)) return { ...base, enabled: false, hint: ERROR_MESSAGES.MISSING_TOOL };
  if (resource && !ctx.character.skills.some((s) => s.skillId === resource.requiredSkillId)) return { ...base, enabled: false, hint: ERROR_MESSAGES.MISSING_SKILL };
  return { ...base, enabled: true };
}

const HOUR_MS = 3_600_000;

/** "Rebrota em ~24 h" no toco e no arbusto colhido (spec 010 FR-008); null se o objeto não espera renascer. */
export function regrowText(tile: Tile, now: number): string | null {
  if (tile.regrowsAt === undefined) return null;
  const left = tile.regrowsAt - now;
  // com estoque, é a renovação parcial (spec 016 FR-006): cresce uma unidade; sem, o objeto todo rebrota
  const what = Object.values(tile.resources).some((n) => n > 0) ? 'Cresce +1' : 'Rebrota';
  // a renovação geológica (spec 015) leva meses: em dias passa de 3 dias
  if (left > 72 * HOUR_MS) return `${what} em ~${Math.round(left / (24 * HOUR_MS))} dias`;
  if (left >= HOUR_MS) return `${what} em ~${Math.round(left / HOUR_MS)} h`;
  if (left > 60_000) return `${what} em ~${Math.ceil(left / 60_000)} min`;
  return `${what} em instantes`;
}

/** Quando a ação termina: numa caminhada, a chegada (spec 009); nas outras, o fim do job. */
export function jobEndsAt(job: { readonly completesAt: number; readonly arrivesAt?: number | null }): number {
  return job.arrivesAt ?? job.completesAt;
}

/** Progresso da ação atual em [0, 1], com base no horário de conclusão calculado pelo servidor. */
export function actionProgress(startedAt: number, completesAt: number, now: number): number {
  if (completesAt <= startedAt) return 1;
  return Math.min(1, Math.max(0, (now - startedAt) / (completesAt - startedAt)));
}
