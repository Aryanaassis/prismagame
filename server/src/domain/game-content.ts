/**
 * Pacote de conteúdo do jogo (Manifesto Cap. V; spec 001 FR-014; DEC-09 "parâmetros como conteúdo").
 * Validação pura de integridade referencial: conteúdo inválido NUNCA chega ao banco.
 */
import { commodityErrors } from './commodities';
import { type TransportSpec, transportErrors } from './transport';
import { type VesselKind, vesselErrors } from './vessel';
import { type EconomyRules, economyErrors } from './trade';
import { type DialogDef, dialogErrors } from './dialogs';
import { type QuestDef, questErrors } from './quests';
import { type StructureContent, structureErrors } from './build';
import { type FoodValue, foodErrors } from './nourishment';
import { type Regrowth, regrowthErrors, renewalErrors } from './object-life';
import { type ProspectRules, prospectErrors } from './prospect';
import { type Terraform, terraformErrors } from './terraform';
import { type DungeonRules, dungeonErrors } from './dungeon';
import type { FaunaBehavior, FaunaRole } from './fauna';
import { type PortalRules, portalErrors } from './portals';
import { ATTRIBUTES, type AttributeId, BASE_ATTRIBUTES, type HuntCreature, type HunterFighter, bestArmor, bestWeapon, creatureFighter, huntRisk } from './combat';
import type { CharacterTemplate, RecipeDefinition } from './content';
import { hexDistance } from './hex';
import { isToolSpeed } from './quality';
import { SKILL_TOTAL_CAP } from './skills';
import { generateWorld, validateRules, type WorldGenParams } from './world-gen';
import { type CaveParams, clearAround, generateCave, type LayeredHex, type ObjectDensities, placeEntrances, placeObjects } from './world-objects';

export interface SkillContent {
  readonly id: string;
  readonly description: string;
  readonly primaryAttribute: string;
}

export interface ItemContent {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag?: string;
  /** Velocidade de coleta da ferramenta (PROVISÓRIO, spec 005 Q11); ausente vale 1. Só com `toolTag`. */
  readonly toolSpeed?: number;
  /** Arma (spec 006 FR-009): dano base e atributo relevante (Cap. IV 1.1). PROVISÓRIOS (DEC-59 Q9). */
  readonly weaponDamage?: number;
  readonly weaponAttribute?: AttributeId;
  /** Armadura (spec 006 FR-009): valor que entra na mitigação (Cap. IV 1.1). */
  readonly armorValue?: number;
  /** Comida (spec 069): o que devolve de vida e por quanto tempo alimenta. */
  readonly food?: FoodValue;
}

/** Criatura caçável (spec 006 FR-001; spec 042 FR-001): números são conteúdo PROVISÓRIO (DEC-59 Q9), nunca constantes de código. */
export interface CreatureContent extends HuntCreature {
  readonly name: string;
  readonly tier?: number;
  readonly behavior?: FaunaBehavior;
  readonly role?: FaunaRole;
  readonly moveTimeMs?: number;
  readonly leashRadius?: number;
  readonly aggroRadius?: number;
}

/** Skills que a caçada usa (spec 006 Q3); a vida máxima é do modelo do personagem novo. */
export interface CombatContent {
  readonly attackSkillId: string;
  readonly defenseSkillId: string;
}

export interface ResourceContent {
  readonly id: string;
  readonly itemId: string;
  readonly requiredSkillId: string;
  readonly requiredToolTag: string | null;
  /** Ferramenta que acelera sem ser exigida (spec 005 FR-008). */
  readonly speedToolTag?: string | null;
  readonly baseTimeMs: number;
  readonly yieldBase: number;
  readonly yieldPerSkillPoint: number;
  readonly gainChance: number;
  readonly gainAmount: number;
}

/** WATER só é atravessável com embarcação (DEC-22; spec 070). */
export type Traversal = 'LAND' | 'WATER';
export const TRAVERSALS: readonly Traversal[] = ['LAND', 'WATER'];

/** Limites do custo de movimento (spec 003 Q2, provisórios). */
export const MOVE_COST_MIN = 0.5;
export const MOVE_COST_MAX = 5;

export interface BiomeContent {
  /** Mesmo padrão do terreno no editor cartográfico: MAIÚSCULO_COM_SUBLINHADO. */
  readonly id: string;
  readonly name: string;
  readonly traversal: Traversal;
  /** Multiplicador do tempo de movimento ao entrar num hex do bioma (spec 003; valores provisórios, Q1). */
  readonly moveCost: number;
  /** SURFACE (padrão) entra nas regras do gerador; CAVE é chão da caverna (spec 008 FR-005); BUILT, piso construído (spec 011). */
  readonly layer?: BiomeLayer;
  /** Densidade (0 a 1) de cada objeto natural no bioma (spec 008 FR-004; provisórias, DEC-64). */
  readonly objects?: ObjectDensities;
}

export type BiomeLayer = 'SURFACE' | 'CAVE' | 'BUILT' | 'DUNGEON';
const LAYERS: readonly BiomeLayer[] = ['SURFACE', 'CAVE', 'BUILT', 'DUNGEON'];

/** Objeto sobre o chão de um hexágono (spec 008 FR-003; DEC-62). O estoque vira o estado do objeto no hexágono. */
export interface ObjectContent {
  /** Mesmo padrão dos biomas: MAIÚSCULO_COM_SUBLINHADO. */
  readonly id: string;
  readonly name: string;
  /** Objeto sólido: ninguém entra no hexágono (spec 008 FR-008; DEC-63 Q6). */
  readonly blocks: boolean;
  /** Estoque inicial por recurso (provisório, DEC-64). */
  readonly stock: Readonly<Record<string, number>>;
  /** Liga os dois níveis no mesmo (q, r): a entrada de caverna (spec 009 FR-009). */
  readonly linksLevels?: boolean;
  /** Verbo da coleta no menu (spec 010 FR-005). */
  readonly verb?: string;
  /** Em que vira quando o estoque acaba; ausente: sai do hexágono (spec 010 FR-002). */
  readonly depletedInto?: string;
  /** Renascimento por processo do servidor (spec 010 FR-003). */
  readonly regrowth?: Regrowth;
  /** Renovação parcial do estoque, com T90 (spec 016 FR-001). */
  readonly renewal?: { readonly t90Ms: number };
  /** Resto que a obra limpa: não ocupa o lugar de uma construção (spec 063 FR-002). */
  readonly clearable?: boolean;
}

export interface WorkbenchRule {
  readonly object: string;
  readonly speed: number;
}

/** Parâmetros do gerador (spec 002); o raio vem de `worldRadius`. */
export type WorldContent = Omit<WorldGenParams, 'radius'>;

export interface GameContent {
  readonly version: string;
  readonly skills: readonly SkillContent[];
  readonly items: readonly ItemContent[];
  readonly resources: readonly ResourceContent[];
  /** Receitas da Lei da Forja (spec 005 FR-001). */
  readonly recipes: readonly RecipeDefinition[];
  /** Criaturas da Lei da Espada (spec 006 FR-001). */
  readonly creatures: readonly CreatureContent[];
  readonly combat: CombatContent;
  /** 30 biomas (DEC-21); a geografia sai do gerador procedural (spec 002). */
  readonly biomes: readonly BiomeContent[];
  /** Objetos naturais e construídos (spec 008 FR-003). */
  readonly objects: readonly ObjectContent[];
  /** O que os jogadores constroem (spec 011 FR-001). */
  readonly structures: readonly StructureContent[];
  /** Bancada: o objeto e quanto acelera a criação a até 1 m (spec 011 FR-005, DEC-70 Q3). */
  readonly workbench: WorkbenchRule;
  /** Portais vagantes (spec 014 FR-001); ausente, o mundo não tem portais. */
  readonly portals?: PortalRules;
  /** Prospecção na caverna (spec 015). */
  readonly prospecting?: ProspectRules;
  /** Terraformação intencional (spec 017). */
  readonly terraforming?: readonly Terraform[];
  /** Masmorras instanciáveis (spec 018). */
  readonly dungeons?: DungeonRules;
  /** Moeda e mercadores (spec 020). */
  readonly economy?: EconomyRules;
  /** Transporte: montarias e veículos (spec 027). */
  readonly transports?: readonly TransportSpec[];
  /** Missões iniciais (spec 078): gravadas só se ainda não existem; depois, é o Guardião quem edita. */
  readonly quests?: readonly QuestDef[];
  readonly dialogs?: readonly DialogDef[];
  /** A prisão do Guardião (spec 083): onde o JAIL leva. */
  readonly moderation?: { readonly jail: { readonly q: number; readonly r: number; readonly level: number } };
  /** Cascos das embarcações (spec 070); as obras que os lançam e melhoram estão em `structures`. */
  readonly vessels?: readonly VesselKind[];
  readonly worldRadius: number;
  /** Fator de escala planetária sobre o atlas tectônico (spec 048; DEC-113): raio efetivo = worldRadius * worldMacroScale. */
  readonly worldMacroScale?: number;
  /** Tamanho de cada hexatile em metros (spec 048; padrão 1 m; 50 m na escala planetária da Terra). */
  readonly hexMeters?: number;
  readonly world: WorldContent;
  /** Nível −1 (spec 008 FR-005). */
  readonly cave: CaveParams;
  /** Tempo para atravessar a um hexágono vizinho (spec 001 FR-012; parâmetro sem fórmula canônica — Q10). */
  readonly moveTimeMs: number;
  /** Tempo de descer ou subir por uma entrada de caverna (spec 009 FR-002, Q5). */
  readonly climbTimeMs: number;
  readonly characterTemplate: CharacterTemplate;
}

const BIOME_ID = /^[A-Z][A-Z0-9_]{0,29}$/;
const isPositiveInt = (n: number) => Number.isInteger(n) && n > 0;
const isNonNegativeInt = (n: number) => Number.isInteger(n) && n >= 0;

function duplicates(ids: readonly string[]): string[] {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

/** Devolve a lista de violações (vazia = válido). */
export function validateContent(c: GameContent): string[] {
  const errors: string[] = [];
  const skills = new Set(c.skills.map((s) => s.id));
  const items = new Set(c.items.map((i) => i.id));
  const resources = new Set(c.resources.map((r) => r.id));
  const toolTags = new Set(c.items.flatMap((i) => (i.toolTag ? [i.toolTag] : [])));
  const objects = new Set(c.objects.map((o) => o.id));
  const solid = new Set(c.objects.filter((o) => o.blocks).map((o) => o.id));

  const kinds = [['skill', c.skills.map((s) => s.id)], ['item', c.items.map((i) => i.id)], ['resource', c.resources.map((r) => r.id)], ['biome', c.biomes.map((b) => b.id)], ['receita', c.recipes.map((r) => r.id)], ['criatura', c.creatures.map((x) => x.id)], ['objeto', c.objects.map((o) => o.id)]] as const;
  for (const [kind, ids] of kinds) {
    for (const id of duplicates(ids)) errors.push(`${kind} duplicado: ${id}`);
  }
  errors.push(...c.items.flatMap(itemErrors));
  for (const r of c.resources) {
    if (!items.has(r.itemId)) errors.push(`recurso ${r.id}: item inexistente ${r.itemId}`);
    if (!skills.has(r.requiredSkillId)) errors.push(`recurso ${r.id}: skill inexistente ${r.requiredSkillId}`);
    if (r.requiredToolTag !== null && !toolTags.has(r.requiredToolTag)) errors.push(`recurso ${r.id}: nenhuma ferramenta com etiqueta ${r.requiredToolTag}`);
    if (r.speedToolTag && !toolTags.has(r.speedToolTag)) errors.push(`recurso ${r.id}: nenhuma ferramenta com etiqueta ${r.speedToolTag} (acelera)`);
    if (!isPositiveInt(r.baseTimeMs)) errors.push(`recurso ${r.id}: baseTimeMs inválido`);
    if (!(r.yieldBase >= 0 && r.yieldPerSkillPoint >= 0)) errors.push(`recurso ${r.id}: rendimento negativo`);
    if (!(r.gainChance >= 0 && r.gainChance <= 1)) errors.push(`recurso ${r.id}: gainChance fora de [0,1]`);
    if (!isNonNegativeInt(r.gainAmount)) errors.push(`recurso ${r.id}: gainAmount inválido`);
  }
  for (const b of c.biomes) {
    if (!BIOME_ID.test(b.id)) errors.push(`bioma ${b.id}: id deve ser MAIÚSCULO_COM_SUBLINHADO (1–30)`);
    if (!b.name?.trim()) errors.push(`bioma ${b.id}: sem nome`);
    if (!TRAVERSALS.includes(b.traversal)) errors.push(`bioma ${b.id}: travessia desconhecida ${String(b.traversal)}`);
    if (!(Number.isFinite(b.moveCost) && b.moveCost >= MOVE_COST_MIN && b.moveCost <= MOVE_COST_MAX)) {
      errors.push(`bioma ${b.id}: custo de movimento deve estar em [${MOVE_COST_MIN}, ${MOVE_COST_MAX}]`);
    }
    errors.push(...biomeObjectErrors(b, objects, solid));
  }
  errors.push(...c.objects.flatMap((o) => objectErrors(o, resources)));
  errors.push(...foodErrors(c.items));
  errors.push(...regrowthErrors(c.objects));
  errors.push(...renewalErrors(c.objects));
  errors.push(...c.objects.filter((o) => o.clearable && (o.blocks || Object.keys(o.stock).length > 0)).map((o) => `objeto ${o.id}: clearable exige objeto sem estoque e que não bloqueia`));
  errors.push(...buildErrors(c, { objects, items, skills, toolTags }));
  if (c.prospecting) errors.push(...prospectErrors(c.prospecting, { objects, skills, toolTags }));
  if (c.dungeons) {
    const refs = { kinds: new Set((c.portals?.kinds ?? []).map((k) => k.id)), biomes: new Set(c.biomes.map((b) => b.id)), objects: new Map(c.objects.map((o) => [o.id, o])) };
    errors.push(...dungeonErrors(c.dungeons, refs));
  }
  if (c.economy) {
    errors.push(...economyErrors(c.economy, items));
    if (c.economy.commodities) errors.push(...commodityErrors(c.economy.commodities, items, new Set(c.biomes.map((b) => b.id))));
  }
  if (c.transports) errors.push(...transportErrors(c.transports, items));
  errors.push(...contentQuestErrors(c, items, skills));
  errors.push(...vesselErrors(c));
  if (c.terraforming) errors.push(...terraformErrors(c.terraforming, { biomes: new Set(c.biomes.map((b) => b.id)), items, skills }));
  if (c.portals) errors.push(...portalErrors(c.portals, { objects, items, biomes: new Set(c.biomes.map((b) => b.id)) }));
  if (!c.biomes.some((b) => b.traversal === 'LAND')) errors.push('é exigido ao menos um bioma de terra');
  errors.push(...validateRules(c.world?.rules ?? [], surfaceBiomes(c).map((b) => b.id)));
  errors.push(...caveErrors(c, objects));
  if (!isPositiveInt(c.worldRadius)) errors.push('worldRadius inválido');
  if (!isPositiveInt(c.moveTimeMs)) errors.push('moveTimeMs inválido');
  if (!isPositiveInt(c.climbTimeMs)) errors.push('climbTimeMs inválido');
  errors.push(...validateTemplate(c, skills, items));
  errors.push(...c.recipes.flatMap((r) => recipeErrors(r, skills, items, toolTags)));
  const placed = new Set((c.structures ?? []).map((s) => ('object' in s.places ? s.places.object : null)));
  errors.push(...c.recipes.filter((r) => r.station && !placed.has(r.station)).map((r) => `receita ${r.id}: nenhuma obra coloca a estação ${r.station}`));
  errors.push(...combatErrors(c, skills, items));
  const reach = reachability(c);
  errors.push(...c.recipes.filter((r) => !reach.done.has(r.id)).map((r) => `receita ${r.id}: inalcançável a partir do personagem novo`));
  errors.push(...c.creatures.filter((x) => !reach.hunted.has(x.id)).map((x) => `criatura ${x.id}: invencível a partir do personagem novo`));
  return errors;
}

/** Construções e bancada (spec 011 FR-001, FR-005). */
function buildErrors(c: GameContent, refs: { objects: ReadonlySet<string>; items: ReadonlySet<string>; skills: ReadonlySet<string>; toolTags: ReadonlySet<string> }): string[] {
  const builtFloors = new Set(c.biomes.filter((b) => b.layer === 'BUILT').map((b) => b.id));
  const errors = structureErrors(c.structures ?? [], { ...refs, builtFloors, biomes: new Set(surfaceBiomes(c).filter((b) => b.traversal === 'LAND').map((b) => b.id)) });
  const w = c.workbench;
  if (!w || !refs.objects.has(w.object)) errors.push(`bancada: objeto inexistente ${String(w?.object)}`);
  if (!(w && Number.isFinite(w.speed) && w.speed >= 1)) errors.push('bancada: speed deve ser >= 1');
  return errors;
}

const isFraction = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
const surfaceBiomes = (c: GameContent) => c.biomes.filter((b) => (b.layer ?? 'SURFACE') === 'SURFACE');

/** Densidades de objeto de um bioma (spec 008 FR-004): objetos existentes, frações que somam até 1; na água, nada sólido. */
function biomeObjectErrors(b: BiomeContent, objects: ReadonlySet<string>, solid: ReadonlySet<string>): string[] {
  const entries = Object.entries(b.objects ?? {});
  const errors = entries.flatMap(([id, density]) => [
    ...(objects.has(id) ? [] : [`bioma ${b.id}: objeto inexistente ${id}`]),
    ...(isFraction(density) ? [] : [`bioma ${b.id}: densidade inválida de ${id}`]),
  ]);
  if (entries.reduce((sum, [, d]) => sum + d, 0) > 1 + 1e-9) errors.push(`bioma ${b.id}: densidades somam mais que 1`);
  // cardume e recife não fecham o mar (spec 072 FR-001)
  if (b.traversal === 'WATER') errors.push(...entries.filter(([id]) => solid.has(id)).map(([id]) => `bioma ${b.id}: objeto sólido na água ${id}`));
  if (b.layer !== undefined && !LAYERS.includes(b.layer)) errors.push(`bioma ${b.id}: camada desconhecida ${String(b.layer)}`);
  return errors;
}

function objectErrors(o: ObjectContent, resources: ReadonlySet<string>): string[] {
  const errors: string[] = [];
  if (!BIOME_ID.test(o.id)) errors.push(`objeto ${o.id}: id deve ser MAIÚSCULO_COM_SUBLINHADO (1–30)`);
  if (!o.name?.trim()) errors.push(`objeto ${o.id}: sem nome`);
  if (typeof o.blocks !== 'boolean') errors.push(`objeto ${o.id}: blocks deve ser verdadeiro ou falso`);
  for (const [resourceId, stock] of Object.entries(o.stock ?? {})) {
    if (!resources.has(resourceId)) errors.push(`objeto ${o.id}: recurso inexistente ${resourceId}`);
    if (!isNonNegativeInt(stock)) errors.push(`objeto ${o.id}: estoque inválido de ${resourceId}`);
  }
  return errors;
}

/** Bloco da caverna (spec 008 FR-005): frações, objetos e chãos que existem. */
function caveErrors(c: GameContent, objects: ReadonlySet<string>): string[] {
  const p = c.cave;
  if (!p) return ['caverna ausente'];
  const caveFloors = new Set(c.biomes.filter((b) => b.layer === 'CAVE').map((b) => b.id));
  const surface = new Set(surfaceBiomes(c).map((b) => b.id));
  const checks: [boolean, string][] = [
    ...(['galleryFraction', 'chamberFraction', 'veinFraction'] as const).map((k): [boolean, string] => [!isFraction(p[k]), `${k} fora de [0, 1]`]),
    ...(['galleryFrequency', 'chamberFrequency', 'veinFrequency'] as const).map((k): [boolean, string] => [!isPositive(p[k]), `${k} deve ser > 0`]),
    [!objects.has(p.rockObject), `objeto inexistente ${p.rockObject}`],
    [!objects.has(p.veinObject), `objeto inexistente ${p.veinObject}`],
    [!c.objects.some((o) => o.id === p.entranceObject && o.linksLevels && !o.blocks), `entrada ${p.entranceObject} precisa ser objeto que liga os níveis e não bloqueia`],
    [!(Number.isInteger(p.entrances) && p.entrances >= 0), 'entrances deve ser inteiro >= 0'],
    [!caveFloors.has(p.defaultFloor), `chão padrão ${p.defaultFloor} não é bioma de caverna`],
    ...Object.entries(p.floorFrom ?? {}).flatMap(([from, to]): [boolean, string][] => [
      [!surface.has(from), `floorFrom: bioma de superfície inexistente ${from}`],
      [!caveFloors.has(to), `floorFrom: ${to} não é bioma de caverna`],
    ]),
  ];
  return checks.filter(([bad]) => bad).map(([, message]) => `caverna: ${message}`);
}

const isPositive = (n: number | undefined) => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isNonNegative = (n: number) => Number.isFinite(n) && n >= 0;

function itemErrors(item: ItemContent): string[] {
  const errors: string[] = [];
  if (!isNonNegativeInt(item.weightGrams)) errors.push(`item ${item.id}: peso inválido`);
  if (item.toolSpeed !== undefined && (!item.toolTag || !isToolSpeed(item.toolSpeed))) errors.push(`item ${item.id}: toolSpeed exige toolTag e fica em [0,5, 3]`);
  const weapon = item.weaponDamage !== undefined || item.weaponAttribute !== undefined;
  if (weapon && !(isPositive(item.weaponDamage) && ATTRIBUTES.includes(item.weaponAttribute as AttributeId))) errors.push(`item ${item.id}: arma exige weaponDamage > 0 e um atributo (${ATTRIBUTES.join(', ')})`);
  if (item.armorValue !== undefined && !isPositive(item.armorValue)) errors.push(`item ${item.id}: armorValue deve ser > 0`);
  if (weapon && item.armorValue !== undefined) errors.push(`item ${item.id}: arma e armadura ao mesmo tempo`);
  return errors;
}

/** Bloco de combate e criaturas (spec 006 FR-001): referências e números válidos. */
function combatErrors(c: GameContent, skills: ReadonlySet<string>, items: ReadonlySet<string>): string[] {
  const errors = [c.combat.attackSkillId, c.combat.defenseSkillId].filter((id) => !skills.has(id)).map((id) => `combate: skill inexistente ${id}`);
  const traversal = new Map(c.biomes.map((b) => [b.id, b.traversal]));
  return [...errors, ...c.creatures.flatMap((x) => creatureErrors(x, traversal, items))];
}

/** Integridade de uma criatura (spec 006 FR-001). Também usada pelo Editor de Criaturas. */
export function creatureErrors(x: CreatureContent, traversal: ReadonlyMap<string, Traversal>, items: ReadonlySet<string>): string[] {
  const checks: [boolean, string][] = [
    [!x.name?.trim(), 'sem nome'],
    [x.biomes.length === 0, 'sem bioma'],
    ...x.biomes.map((b): [boolean, string] => [!traversal.has(b), `bioma inexistente ${b}`]),
    ...x.biomes.map((b): [boolean, string] => [traversal.has(b) && traversal.get(b) !== 'LAND', `bioma ${b} não é terra`]),
    [!inSkillRange(x.skill), `skill fora de [0, ${SKILL_TOTAL_CAP}]`],
    [!isPositiveInt(x.health), 'health inválido'],
    [!isPositive(x.damage), 'damage inválido'],
    [!isNonNegative(x.armor), 'armor inválido'],
    [!isNonNegative(x.attribute), 'attribute inválido'],
    [!isPositiveInt(x.huntTimeMs), 'huntTimeMs inválido'],
    ...x.loot.map((l): [boolean, string] => [!items.has(l.itemId), `loot inexistente ${l.itemId}`]),
    ...x.loot.map((l): [boolean, string] => [!(l.chance > 0 && l.chance <= 1), `chance de ${l.itemId} fora de (0, 1]`]),
    ...x.loot.map((l): [boolean, string] => [!isPositiveInt(l.quantity), `quantidade inválida de ${l.itemId}`]),
    [!(x.gainChance >= 0 && x.gainChance <= 1), 'gainChance fora de [0,1]'],
    [!isNonNegativeInt(x.gainAmount), 'gainAmount inválido'],
  ];
  return checks.filter(([bad]) => bad).map(([, message]) => `criatura ${x.id}: ${message}`);
}

const inSkillRange = (n: number) => Number.isInteger(n) && n >= 0 && n <= SKILL_TOTAL_CAP;

/** Integridade de uma receita (spec 005 FR-001): referências e números válidos. Também usada pelo Editor de Receitas. */
export function recipeErrors(r: RecipeDefinition, skills: ReadonlySet<string>, items: ReadonlySet<string>, toolTags: ReadonlySet<string>): string[] {
  const inputs = Object.entries(r.inputs);
  const checks: [boolean, string][] = [
    [!r.name?.trim(), 'sem nome'],
    [!skills.has(r.skillId), `skill inexistente ${r.skillId}`],
    [inputs.length === 0, 'sem insumos'],
    ...inputs.map(([id]): [boolean, string] => [!items.has(id), `insumo inexistente ${id}`]),
    ...inputs.map(([id, qty]): [boolean, string] => [!isPositiveInt(qty), `quantidade inválida de ${id}`]),
    [!items.has(r.outputItemId), `produto inexistente ${r.outputItemId}`],
    [!isPositiveInt(r.outputQuantity), 'outputQuantity inválido'],
    [!inSkillRange(r.difficulty), `difficulty fora de [0, ${SKILL_TOTAL_CAP}]`],
    [!inSkillRange(r.minSkill), `minSkill fora de [0, ${SKILL_TOTAL_CAP}]`],
    [!isPositiveInt(r.baseTimeMs), 'baseTimeMs inválido'],
    [r.requiredToolTag !== null && !toolTags.has(r.requiredToolTag), `nenhuma ferramenta com etiqueta ${r.requiredToolTag}`],
    [!(r.gainChance >= 0 && r.gainChance <= 1), 'gainChance fora de [0,1]'],
    [!isNonNegativeInt(r.gainAmount), 'gainAmount inválido'],
  ];
  return checks.filter(([bad]) => bad).map(([, message]) => `receita ${r.id}: ${message}`);
}

/** O que um personagem novo consegue alcançar: itens possuídos e o nível que cada skill pode atingir. */
interface Reach {
  readonly owned: Set<string>;
  readonly level: Map<string, number>;
  readonly done: Set<string>;
  readonly hunted: Set<string>;
}

const grinds = (x: { gainChance: number; gainAmount: number }) => x.gainChance > 0 && x.gainAmount > 0;

/**
 * Alcançabilidade (DEC-48 regra 1; spec 005 FR-016): ponto fixo sobre o grafo skill → recurso/receita → item.
 * Uma skill que sobe com o uso (coleta ou receita possível com ganho) alcança o teto; ciclo sem entrada não fecha.
 * Devolve as receitas inalcançáveis, na ordem do conteúdo.
 */
/** O que a alcançabilidade precisa saber do conteúdo (o editor monta isto a partir do banco). */
/** Item visto pela alcançabilidade: etiqueta de ferramenta e, se houver, os números de arma e armadura. */
export type ReachItem = Pick<ItemContent, 'id' | 'weaponDamage' | 'weaponAttribute' | 'armorValue'> & { readonly toolTag?: string | null };

export interface ReachGraph {
  readonly characterTemplate: Pick<CharacterTemplate, 'skills' | 'startingItems' | 'healthMax'>;
  readonly items: readonly ReachItem[];
  readonly resources: readonly Pick<ResourceContent, 'id' | 'itemId' | 'requiredSkillId' | 'requiredToolTag' | 'gainChance' | 'gainAmount'>[];
  readonly recipes: readonly RecipeDefinition[];
  /** Caçada (spec 006 FR-010): sem ela, material de caça não tem fonte. */
  readonly creatures?: readonly HuntCreature[];
  /** Obras (spec 054 FR-005): a estação de uma receita exige uma obra alcançável que a coloque; sem a lista, não se confere. */
  readonly structures?: readonly Pick<StructureContent, 'places' | 'inputs' | 'requiredToolTag'>[];
  readonly combat?: CombatContent;
}

/**
 * Ponto fixo: coletar, criar e caçar até nada mudar. Uma criatura conta como caçada quando o melhor equipamento Comum
 * alcançável, com as skills alcançáveis e a vida cheia, vence em ao menos uma das sementes do risco (spec 006 FR-010).
 */
function reachability(c: ReachGraph): Reach {
  const t = c.characterTemplate;
  const reach: Reach = { owned: new Set(Object.keys(t.startingItems)), level: new Map(t.skills.map((s) => [s.skillId, s.value])), done: new Set(), hunted: new Set() };
  const items = c.items;
  const tagOf = new Map(items.map((i) => [i.id, i.toolTag]));
  const hasTag = (tag: string | null) => tag === null || [...reach.owned].some((id) => tagOf.get(id) === tag);
  const owned = items.filter((i) => reach.owned.has(i.id));
  const stationReady = (station?: string) =>
    !station || !c.structures || c.structures.some((s) => 'object' in s.places && s.places.object === station && hasTag(s.requiredToolTag) && Object.keys(s.inputs).every((id) => reach.owned.has(id)));
  let changed = true;
  while (changed) {
    changed = c.resources.map((r) => gatherStep(reach, r, hasTag)).includes(true);
    changed = c.recipes.map((r) => stationReady(r.station) && craftStep(reach, r, hasTag)).includes(true) || changed;
    if (c.combat) changed = (c.creatures ?? []).map((x) => huntStep(reach, x, { ...c.combat!, healthMax: t.healthMax }, owned)).includes(true) || changed;
    owned.splice(0, owned.length, ...items.filter((i) => reach.owned.has(i.id)));
  }
  return reach;
}

export function unreachableRecipes(c: ReachGraph): string[] {
  const reach = reachability(c);
  return c.recipes.filter((r) => !reach.done.has(r.id)).map((r) => r.id);
}

export function unreachableCreatures(c: ReachGraph): string[] {
  const reach = reachability(c);
  return (c.creatures ?? []).filter((x) => !reach.hunted.has(x.id)).map((x) => x.id);
}

type ReachCombat = CombatContent & { readonly healthMax: number };

function reachHunter(reach: Reach, combat: ReachCombat, owned: readonly ReachItem[]): HunterFighter {
  const weapons = owned.flatMap((i) => (i.weaponDamage && i.weaponAttribute ? [{ damage: i.weaponDamage, attribute: i.weaponAttribute, quality: 'COMMON' as const }] : []));
  const armors = owned.flatMap((i) => (i.armorValue ? [{ armor: i.armorValue, quality: 'COMMON' as const }] : []));
  return {
    attackSkill: reach.level.get(combat.attackSkillId) ?? 0,
    defenseSkill: reach.level.get(combat.defenseSkillId) ?? 0,
    health: combat.healthMax,
    rawDamage: bestWeapon(weapons, BASE_ATTRIBUTES),
    armor: bestArmor(armors),
  };
}

/** Caçar não exige ter as skills de combate: ausentes valem 0 e nascem no primeiro ganho (spec 006 FR-008). */
function huntStep(reach: Reach, x: HuntCreature, combat: ReachCombat, owned: readonly ReachItem[]): boolean {
  const grow = () => [raise(reach, combat.attackSkillId, x), raise(reach, combat.defenseSkillId, x)].includes(true);
  if (reach.hunted.has(x.id)) return grow();
  if (huntRisk(reachHunter(reach, combat, owned), creatureFighter(x)).winChance === 0) return false;
  reach.hunted.add(x.id);
  for (const l of x.loot) reach.owned.add(l.itemId);
  grow();
  return true;
}

function raise(reach: Reach, skillId: string, source: { gainChance: number; gainAmount: number }): boolean {
  if (!grinds(source) || reach.level.get(skillId) === SKILL_TOTAL_CAP) return false;
  reach.level.set(skillId, SKILL_TOTAL_CAP);
  return true;
}

/** Coleta exige ter a skill (MISSING_SKILL) e a ferramenta. */
function gatherStep(reach: Reach, r: ReachGraph['resources'][number], hasTag: (tag: string | null) => boolean): boolean {
  if (!reach.level.has(r.requiredSkillId) || !hasTag(r.requiredToolTag)) return false;
  const fresh = !reach.owned.has(r.itemId);
  reach.owned.add(r.itemId);
  return raise(reach, r.requiredSkillId, r) || fresh;
}

/** Criar não exige ter a skill: ausente vale 0 e nasce no primeiro ganho (FR-009). */
function craftStep(reach: Reach, r: RecipeDefinition, hasTag: (tag: string | null) => boolean): boolean {
  if (reach.done.has(r.id)) return raise(reach, r.skillId, r);
  const level = reach.level.get(r.skillId) ?? 0;
  if (level < r.minSkill || !hasTag(r.requiredToolTag) || !Object.keys(r.inputs).every((id) => reach.owned.has(id))) return false;
  reach.done.add(r.id);
  reach.owned.add(r.outputItemId);
  raise(reach, r.skillId, r);
  return true;
}

function validateTemplate(c: GameContent, skills: Set<string>, items: Set<string>): string[] {
  const errors: string[] = [];
  const t = c.characterTemplate;
  if (hexDistance(t.spawn, { q: 0, r: 0 }) > c.worldRadius) errors.push('template: spawn fora do mundo');
  for (const s of t.skills) if (!skills.has(s.skillId)) errors.push(`template: skill inexistente ${s.skillId}`);
  if (t.skills.reduce((sum, s) => sum + s.value, 0) > SKILL_TOTAL_CAP) errors.push('template: skills acima do teto total');
  if (!isPositiveInt(t.healthMax)) errors.push('template: healthMax inválido');
  const weight = Object.entries(t.startingItems).reduce((sum, [id, qty]) => sum + (c.items.find((i) => i.id === id)?.weightGrams ?? 0) * qty, 0);
  for (const id of Object.keys(t.startingItems)) if (!items.has(id)) errors.push(`template: item inexistente ${id}`);
  if (weight > t.inventoryWeightMax) errors.push('template: itens iniciais acima do peso máximo');
  return errors;
}

/** Raio da clareira sem objetos em volta do nascimento (spec 008 FR-007). */
export const SPAWN_CLEARING = 2;

/**
 * Superfície procedural do conteúdo (nível 0): biomas (spec 002), objetos (spec 008 FR-004) e a clareira de
 * nascimento. Mesma função para o PostgreSQL e para a memória (spec 002 FR-010).
 */
export function generateContentWorld(c: GameContent): LayeredHex[] {
  const biomes = generateWorld({ ...c.world, radius: c.worldRadius });
  const densities = new Map(c.biomes.flatMap((b) => (b.objects ? [[b.id, b.objects] as const] : [])));
  return clearAround(placeObjects(biomes, densities, c.world.seed), c.characterTemplate.spawn, SPAWN_CLEARING);
}

/** Caverna (nível −1) sob a superfície gerada (spec 008 FR-005). */
export function generateContentCave(c: GameContent, surface: readonly LayeredHex[]): LayeredHex[] {
  return generateCave(surface, c.cave, c.world.seed);
}

/**
 * Os dois níveis do conteúdo (spec 009 FR-009): superfície, caverna e as entradas que os ligam. É o mundo que o
 * PostgreSQL grava e a memória carrega.
 */
export function generateContentLevels(c: GameContent): { surface: LayeredHex[]; cave: LayeredHex[] } {
  const surface = generateContentWorld(c);
  const land = new Set(c.biomes.filter((b) => b.traversal === 'LAND').map((b) => b.id));
  return placeEntrances({
    surface,
    cave: generateContentCave(c, surface),
    objectId: c.cave.entranceObject,
    count: c.cave.entrances,
    near: c.characterTemplate.spawn,
    isLand: (biome) => land.has(biome),
    seed: c.world.seed,
  });
}

/** Estado inicial de um objeto no hexágono: o estoque do catálogo (spec 008 FR-002). Sem objeto, nada. */
export function objectStocks(c: GameContent): (objectId: string | null) => Record<string, number> {
  const stock = new Map(c.objects.map((o) => [o.id, o.stock]));
  return (objectId) => ({ ...(objectId === null ? {} : stock.get(objectId) ?? {}) });
}

/** Invariantes do mundo gerado: o nascimento existe, é terra e não tem objeto sólido (fail-fast, spec 002; spec 008). */
export function validateWorld(c: GameContent, world: readonly LayeredHex[]): string[] {
  const { q, r } = c.characterTemplate.spawn;
  const spawn = world.find((h) => h.coord.q === q && h.coord.r === r);
  if (!spawn) return [`nascimento fora do mundo gerado (${q}, ${r})`];
  const traversal = c.biomes.find((b) => b.id === spawn.biome)?.traversal;
  if (traversal !== 'LAND') return [`nascimento em ${spawn.biome} (travessia ${traversal ?? 'desconhecida'}): precisa ser terra`];
  return objectRules(c.objects).get(spawn.object ?? '')?.blocks ? [`nascimento sob objeto sólido ${spawn.object}`] : [];
}

export interface ObjectRule {
  readonly blocks: boolean;
  readonly linksLevels: boolean;
  readonly clearable?: boolean;
}

/** O que cada objeto impede (spec 008 FR-008). */
export function objectRules(objects: readonly Pick<ObjectContent, 'id' | 'blocks' | 'linksLevels' | 'clearable'>[]): ReadonlyMap<string, ObjectRule> {
  return new Map(objects.map((o) => [o.id, { blocks: o.blocks, linksLevels: o.linksLevels ?? false, ...(o.clearable ? { clearable: true } : {}) }]));
}

export interface MovementRule {
  readonly requiresVessel: boolean;
  readonly moveCost: number;
}

/** Regras de movimento por bioma, montadas num só lugar (spec 002 FR-007; spec 003). */
export function movementRules(biomes: readonly Pick<BiomeContent, 'id' | 'traversal' | 'moveCost'>[]): ReadonlyMap<string, MovementRule> {
  return new Map(biomes.map((b) => [b.id, { requiresVessel: b.traversal === 'WATER', moveCost: b.moveCost }]));
}

/** As missões do conteúdo valem pelas mesmas regras do editor do Guardião (spec 078). */
function contentQuestErrors(c: GameContent, items: ReadonlySet<string>, skills: ReadonlySet<string>): string[] {
  const quests = c.quests ?? [];
  const refs = { items, skills, creatures: new Set(c.creatures.map((x) => x.id)), merchants: new Set((c.economy?.merchants ?? []).map((m) => m.id)), quests: new Set(quests.map((q) => q.id)) };
  const dialogs = (c.dialogs ?? []).flatMap((d) => dialogErrors(d, refs).map((e) => `diálogo ${d.id}: ${e}`));
  return [...quests.flatMap((q) => questErrors(q, refs).map((e) => `missão ${q.id}: ${e}`)), ...dialogs];
}
