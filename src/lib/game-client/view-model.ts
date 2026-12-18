/**
 * Lógica de apresentação pura (testável sem DOM). Dicas ao jogador — o servidor continua decidindo.
 */
import { vesselAboard, vesselAt } from './vessel-view';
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

const SKILL_LABEL: Readonly<Record<string, string>> = { woodcutting: 'Lenhador', mining: 'Mineração', foraging: 'Coleta', farming: 'Agricultura', fishing: 'Pesca', crafting: 'Artesania', combat: 'Combate', defense: 'Defesa' };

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
  TOO_FAR: 'Longe demais: no subsolo, escolha um destino a até 40 m.',
  NO_PATH: 'Não há caminho até lá.',
  ALREADY_THERE: 'Você já está aqui.',
  NO_SUCH_TILE: 'Esse hexágono não existe.',
  REQUIRES_VESSEL: 'Para entrar na água é preciso um barco seu: construa um na margem e ande até ele.',
  NEEDS_WATER: 'Isto se constrói na água, ao lado da margem.',
  NOT_YOUR_VESSEL: 'Este barco não é seu.',
  TOO_MANY_VESSELS: 'Você já tem 5 barcos: desmanche um antes.',
  REFIT_MAX: 'Esta melhoria já está no máximo.',
  HOLD_NOT_EMPTY: 'Esvazie o porão antes de desmanchar o barco.',
  SKILL_TOO_LOW: 'Sua habilidade ainda é baixa para esta receita.',
  MISSING_INPUTS: 'Faltam materiais.',
  UNKNOWN_STRUCTURE: 'Esta construção não existe mais.',
  UNBUILDABLE: 'Não se constrói aqui.',
  TILE_TAKEN: 'Já há algo neste hexágono.',
  WRONG_SOIL: 'Esta cultura não nasce neste solo.',
  NOT_FOOD: 'Isto não se come.',
  WRONG_SLOT: 'Isto não se usa aí.',
  RECIPIENT_NOT_FOUND: 'Não há personagem com esse nome.',
  CANNOT_MAIL_SELF: 'Você não pode escrever a si mesmo.',
  MAIL_COOLDOWN: 'Espere alguns segundos antes de mandar outra carta.',
  LETTER_NOT_FOUND: 'Esta carta não está mais na caixa.',
  CANNOT_FRIEND_SELF: 'Você não pode ser amigo de si mesmo.',
  ALREADY_FRIENDS: 'Vocês já são amigos.',
  FRIEND_LIMIT: 'A lista de amigos está cheia (100).',
  NO_REQUEST: 'Não há pedido de amizade entre vocês.',
  CANNOT_BLOCK_SELF: 'Você não pode bloquear a si mesmo.',
  NOT_BLOCKED: 'Este personagem não está bloqueado.',
  CONTRACT_CLOSED: 'Este contrato já venceu.',
  CONTRACT_FILLED: 'Este contrato já foi completado.',
  QUEST_NOT_FOUND: 'Esta missão não existe mais.',
  DIALOG_NOT_FOUND: 'Esta conversa não existe mais.',
  NOT_CONFIRMED: 'O nome digitado não confere: nada foi feito.',
  INVALID_SANCTION: 'Prazo de 1 minuto a 30 dias e motivo com pelo menos 3 letras.',
  NOT_SANCTIONED: 'Esta sanção não está em vigor.',
  GUARDIAN_NOT_FOUND: 'Escolha um personagem seu para convocar para o lado dele.',
  NO_SUCH_PLAYER: 'Esta conta não existe mais.',
  REPORT_NOT_FOUND: 'Esta denúncia já foi fechada.',
  REPORT_COOLDOWN: 'Você já denunciou este jogador hoje.',
  FROZEN: 'Um Guardião congelou seu personagem: espere o prazo acabar.',
  MUTED: 'Um Guardião silenciou seu personagem: espere o prazo acabar.',
  NOT_NEAR_NPC: 'Fique ao lado do Relicário para conversar.',
  NO_SUCH_NODE: 'A conversa mudou; comece de novo.',
  NO_SUCH_OPTION: 'A conversa mudou; comece de novo.',
  CHECK_FAILED: 'Você ainda não tem a perícia para essa resposta.',
  NOT_AUTO: 'Não há coleta automática em curso.',
  QUEST_CLOSED: 'Esta missão foi encerrada.',
  NOT_IN_PROGRESS: 'Esta missão não está em curso.',
  OBJECTIVE_PENDING: 'O objetivo ainda não foi cumprido.',
  INACTIVE: 'Esta missão não está disponível.',
  OUT_OF_WINDOW: 'Esta missão não está aberta agora.',
  IN_PROGRESS: 'Você já está nesta missão.',
  ALREADY_DONE: 'Você já concluiu esta missão.',
  TOO_SOON: 'Ainda é cedo para repetir esta missão.',
  CONDITION: 'Você ainda não cumpre os requisitos desta missão.',
  NOT_AT_TRIGGER: 'Aceite esta missão no lugar indicado.',
  JUST_ATE: 'Você acabou de comer. Espere um minuto.',
  NOT_HUNGRY: 'Você está satisfeito: comer agora seria desperdício.',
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
  // o mesmo código vale para o golpe (PvP) e para a diplomacia
  SAME_CLAN: 'Isso não vale contra o seu próprio clã.',
  ALLY_PROTECTED: 'Você não pode atacar membros de clãs Aliados.',
  NOT_CLAIMABLE: 'Só é possível reivindicar terra firme na superfície.',
  TOO_CLOSE_TO_SPAWN: 'Perto demais do nascimento (mínimo 6 hexágonos).',
  ALREADY_CLAIMED: 'Este hexágono já tem dono.',
  TERRITORY_LIMIT: 'Você atingiu o limite de hexágonos possuídos.',
  NOT_OWNER: 'Você não é o dono deste hexágono.',
  TERRITORY_PROTECTED: 'Só o dono (ou o clã dono) constrói e colhe o que é dele aqui.',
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
  MAYOR_NOT_ELECTED: 'Só um Prefeito eleito pode ligar o Santuário. O fundador governa até a primeira eleição.',
  NOT_AT_TOWN_HALL: 'Vá até a Câmara Municipal, no centro da cidade.',
  WAR_CONTESTED: 'Terra em disputa: só depois que a guerra acabar.',
  WAR_SPOILS: 'Esta terra é do clã que venceu a guerra, por 7 dias.',
  AUCTION_REQUIRED: 'Em zona segura a terra vai a leilão: dê um lance.',
  NO_AUCTION: 'Não há leilão aqui. Fora de zona segura, reivindique a terra.',
  AUCTION_ENDED: 'O leilão desta terra acabou.',
  AUCTION_CHANGED: 'Outro lance chegou antes. Veja o novo valor.',
  BID_TOO_LOW: 'Lance abaixo do mínimo.',
  ALREADY_LEADING: 'O maior lance já é o seu.',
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
  // personagem e pedido
  CHARACTER_NOT_FOUND: 'Personagem não encontrado.',
  OFFLINE: 'Seu personagem está desconectado. Aguarde a reconexão e tente de novo.',
  WRONG_LEVEL: 'Vocês estão em níveis diferentes: um na superfície, outro no subsolo.',
  UNKNOWN_RESOURCE: 'Este recurso não existe mais.',
  UNKNOWN_SKILL: 'Esta habilidade não existe mais.',
  INVALID_REQUEST: 'O servidor não entendeu o pedido. Recarregue a página.',
  INVALID_AMOUNT: 'Valor inválido: use um número inteiro de moedas, maior que zero.',
  INVALID_TEXT: 'O texto está vazio ou longo demais.',
  NOT_FOUND: 'Isto não existe mais.',
  INTERNAL_ERROR: 'O servidor falhou neste pedido. Tente de novo em instantes.',
  // clãs
  INVALID_TAG: 'Tag inválida: use de 2 a 5 letras (A–Z) ou números.',
  TAG_TAKEN: 'Esta tag já está em uso.',
  ALREADY_IN_CLAN: 'Você já está num clã.',
  TARGET_IN_CLAN: 'Este personagem já está num clã.',
  ALREADY_INVITED: 'Este personagem já foi convidado.',
  TOO_MANY_INVITES: 'O clã atingiu o limite de convites pendentes.',
  NO_INVITE: 'Este convite não existe mais.',
  CLAN_NOT_FOUND: 'Este clã não existe mais.',
  RECRUITMENT_CLOSED: 'Este clã não está recrutando.',
  ALREADY_APPLIED: 'Você já tem uma candidatura: retire-a antes de mandar outra.',
  NO_APPLICATION: 'Esta candidatura não existe mais.',
  LEADER_MUST_TRANSFER: 'Passe a liderança a outro membro antes de sair.',
  INVALID_RANKS: 'Ranks inválidos: cada um precisa de um nome próprio, de até 30 letras.',
  TOO_MANY_RANKS: 'O clã atingiu o limite de ranks.',
  CLAN_IN_ARREARS: 'O clã está com a manutenção atrasada: deposite na tesouraria.',
  TOO_MANY_ALLIES: 'Um dos clãs já atingiu o limite de alianças.',
  RELATION_EXISTS: 'Já existe uma relação ou proposta com este clã.',
  NO_RELATION: 'Não há relação ou proposta com este clã.',
  WAR_NOT_FOUND: 'Esta guerra não existe mais.',
  // baú
  NO_CHEST: 'Não há baú aqui.',
  CHEST_LOCKED: 'O baú está trancado: só o dono e o clã dele abrem.',
  CHEST_FULL: 'O baú não aguenta mais peso.',
  CHEST_NOT_EMPTY: 'Esvazie o baú antes de desmontá-lo.',
  // magia
  ALREADY_UNLOCKED: 'Você já tem este conhecimento.',
  UNKNOWN_GRIMOIRE: 'Este grimório não existe.',
  UNKNOWN_TOME: 'Este tomo não existe.',
  UNKNOWN_SPELL: 'Esta magia não existe.',
  UNKNOWN_MITIGATION: 'Esta contramedida não existe.',
  SPELL_NOT_LEARNED: 'Você ainda não aprendeu esta magia.',
  MISSING_FRAGMENT: 'Falta o fragmento de grimório que esta magia consome.',
  MISSING_GRIMOIRES: 'Faltam grimórios para compor este tomo.',
  MISSING_TOMES: 'Reúna todos os tomos para despertar as magias supremas.',
  MISSING_MITIGATION: 'Você não tem a contramedida escolhida.',
  INSUFFICIENT_HEALTH: 'Sua vida não aguenta o preço desta magia.',
};

export function errorMessage(code: string): string {
  const text = ERROR_MESSAGES[code];
  if (text) return text;
  // 5xx sem corpo do jogo: o servidor caiu ou o intermediário não o alcançou
  return /^HTTP_5\d\d$/.test(code) ? 'O servidor não respondeu. Tente de novo em instantes.' : 'Algo deu errado. Tente novamente.';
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
  // andar interrompe a coleta (estudo 38): só as outras ações seguram o personagem
  const ctx = { busy: job !== null && job.type !== 'MOVE' && job.type !== 'GATHER', distance, catalog, level: character.level ?? 0, afloat: vesselAboard(character) !== null, mine: vesselAt(character, tile.coord) !== null };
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
  /** A bordo, navega-se; em terra, só se entra no próprio barco (spec 070). */
  readonly afloat: boolean;
  readonly mine: boolean;
}

const linksLevels = (tile: Tile, catalog: Catalog) => Boolean(tile.object && catalog.objects?.find((o) => o.id === tile.object)?.linksLevels);
const meters = (n: number) => `${n} m`;

/** Ir até o hexágono (spec 009): o servidor acha o caminho e desvia; aqui só a distância e o que o próprio destino impede. */
function walkAction(tile: Tile, ctx: MoveContext): TileAction {
  const biome = ctx.catalog.biomes.find((b) => b.id === tile.terrain);
  const time = meters(ctx.distance);
  const base = { kind: 'move' as const, label: `Ir para cá · ${time}`, target: MOVE_TARGET, time };
  if (biome?.traversal === 'WATER') return sailAction(tile, ctx, base);
  // Objeto sólido (spec 008 FR-008); objeto fora do catálogo não bloqueia, a mesma regra do servidor.
  if (tile.object && ctx.catalog.objects?.find((o) => o.id === tile.object)?.blocks) return { ...base, enabled: false, hint: ERROR_MESSAGES.BLOCKED };
  return ctx.busy ? { ...base, enabled: false, hint: ERROR_MESSAGES.BUSY } : { ...base, enabled: true };
}

/** Ir a um hexágono de água (spec 070 FR-003): embarcar no próprio barco ou, a bordo, navegar. */
function sailAction(tile: Tile, ctx: MoveContext, base: { readonly kind: 'move'; readonly label: string; readonly target: string; readonly time: string }): TileAction {
  const boards = ctx.mine && !ctx.afloat;
  const action = boards ? { ...base, label: `Embarcar · ${base.time}`, target: 'Embarcar' } : { ...base, label: `Navegar para cá · ${base.time}`, target: 'Navegar para cá' };
  if (!boards && !ctx.afloat) return { ...base, enabled: false, hint: ERROR_MESSAGES.REQUIRES_VESSEL };
  if (!boards && VESSEL_OBJECTS.has(tile.object ?? '')) return { ...action, enabled: false, hint: ERROR_MESSAGES.TILE_TAKEN };
  return ctx.busy ? { ...action, enabled: false, hint: ERROR_MESSAGES.BUSY } : { ...action, enabled: true };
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

/** Cascos (spec 070): o prazo deles é o de apodrecer sem uso. */
export const VESSEL_OBJECTS: ReadonlySet<string> = new Set(['RAFT', 'ROWBOAT', 'SAILBOAT']);

/** O que o prazo do objeto quer dizer: a lavoura amadurece e, depois, passa do ponto (spec 068). */
function growthVerb(tile: Tile): string {
  if (tile.object?.endsWith('_SPROUT')) return 'Pronto para colher';
  if (tile.object?.endsWith('_RIPE')) return 'Passa do ponto';
  if (VESSEL_OBJECTS.has(tile.object ?? '')) return 'Sem uso, apodrece';
  return Object.values(tile.resources).some((n) => n > 0) ? 'Cresce +1' : 'Rebrota';
}

/** "Rebrota em ~24 h" no toco e no arbusto colhido (spec 010 FR-008); null se o objeto não espera renascer. */
export function regrowText(tile: Tile, now: number): string | null {
  if (tile.regrowsAt === undefined) return null;
  const left = tile.regrowsAt - now;
  // com estoque, é a renovação parcial (spec 016 FR-006): cresce uma unidade; sem, o objeto todo rebrota
  const what = growthVerb(tile);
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
