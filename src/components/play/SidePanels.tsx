'use client';
import { serverNow } from '@/lib/game-client/server-clock';
import { useEffect, useState } from 'react';
import { ArrowDownUp, BrickWall, ChevronDown, ChevronRight, Coins, Crosshair, DoorOpen, Flag, Flame, Footprints, Grid3x3, Hammer, Layers, Mail as MailIcon, MessageCircle, UserPlus, Users as UsersIcon, Package, PackageOpen, Pickaxe, Sailboat, Sparkles, Sprout, Swords, TreePine, type LucideIcon } from 'lucide-react';
import { BUILD_KINDS, buildKind, buildOptions, FULL_MASK, lastBuild, rememberBuild, smartBuilds, type BuildOption } from '@/lib/game-client/build-view';
import { setBuildPreview } from '@/lib/game-client/build-preview';
import { HexShapePicker } from './HexShapePicker';
import { CategoryMenu, Command, Group, type CommandAction, type MenuCategory } from './MenuGrid';
import type { Catalog, CharacterState, HuntCast, HuntOptions, MagicScreenData, Level, Tile, VisibleCharacterData } from '@/lib/game-client/protocol';
import { LandAuction, type AuctionActions } from './LandAuction';
import { SpellChoice } from './SpellChoice';
import { huntActions, huntAreaText } from '@/lib/game-client/hunt-view';
import type { ExploreOption } from '@/lib/game-client/portals';
import { prospectOption, type ProspectOption } from '@/lib/game-client/prospect-view';
import { terraformOption, type TerraformOption } from '@/lib/game-client/terraform-view';
import type { DungeonOption } from '@/lib/game-client/dungeon-view';
import { siegeOptions, type SiegeOption } from '@/lib/game-client/siege-view';
import { formatCoins, gameCost } from '@/lib/game-client/costs';
import { ownerLabel, ownershipOf, towerAttackLabel, type Ownership } from '@/lib/game-client/territory-view';
import { biomeStyle } from '@/lib/game-client/biomes';
import { ERROR_MESSAGES, regrowText, tileActions, type TileAction } from '@/lib/game-client/view-model';
import { objectName } from '@/lib/game-client/objects';
import { hullStructure, isWaterTile, vesselInReach, vesselText } from '@/lib/game-client/vessel-view';
import { terrainLabel } from './HexMap';
import { Ornament } from './Cockpit';

const BUSY = ERROR_MESSAGES.BUSY;

const STRUCTURE_ICON: Readonly<Record<string, LucideIcon>> = {
  'wooden-wall': BrickWall, 'stone-wall': BrickWall, 'wooden-gate': DoorOpen, 'wood-floor': Grid3x3, 'stone-floor': Grid3x3, passage: ArrowDownUp,
  forge: Flame, firepit: Flame, 'wooden-chest': Package, raft: Sailboat, rowboat: Sailboat, sailboat: Sailboat, 'vessel-hold': PackageOpen, 'vessel-sail': Sailboat,
};

function TileCommands({ actions, catalog, onGather, onMove }: { actions: readonly TileAction[]; catalog: Catalog; onGather(id: string): void; onMove(level?: Level): void }) {
  const gathers = actions.filter((a) => a.kind === 'gather');
  const moves = actions.filter((a) => a.kind === 'move');
  return (
    <>
      {gathers.length > 0 ? (
        <Group title={gathers[0]?.verb ?? 'Coletar'}>
          {gathers.map((a) => (
            <Command key={a.resourceId} action={a} icon={Sprout} itemId={catalog.resources.find((x) => x.id === a.resourceId)?.itemId} onRun={() => onGather(a.resourceId)} />
          ))}
        </Group>
      ) : null}
      {moves.length > 0 ? (
        <Group title="Mover">
          {moves.map((a) => (
            <Command key={a.label} action={a} icon={a.level === undefined ? Footprints : Layers} notes={[a.time]} onRun={() => onMove(a.level)} />
          ))}
        </Group>
      ) : null}
    </>
  );
}

/**
 * Construir (spec 011 FR-007): recolhido por padrão, para o menu caber na tela única (DEC-55); aberto, cada linha
 * mostra os materiais e o tempo.
 */
function BuildRow(props: {
  option: BuildOption;
  /** A última obra feita: marcada para repetir. */
  last?: boolean;
  editing: boolean;
  mask: number;
  onToggleShape(): void;
  onMask(m: number): void;
  onBuild(structureId: string, mask?: number): void;
  onDismantle(structureId: string, mask: number): void;
}) {
  const { option: o, last, editing, mask, onToggleShape, onMask, onBuild, onDismantle } = props;
  const btnCls = editing ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-border/60 text-muted-foreground hover:text-foreground';
  return (
    <div className={editing ? 'w-full' : ''}>
      <div className="w-[62px]">
        <Command action={o} icon={o.crop ? Sprout : (STRUCTURE_ICON[o.structureId] ?? Hammer)} itemId={o.crop ? o.structureId.replace('plant-', '') : undefined} notes={[last ? 'Última obra' : null, o.materials, o.time]} pressed={last} onRun={() => onBuild(o.structureId)} />
        {o.modular ? (
          <button type="button" aria-label={`Formato de ${o.target}`} aria-expanded={editing} onClick={onToggleShape} className={`mt-0.5 w-full rounded border px-1 py-0.5 text-[10px] leading-none ${btnCls}`}>
            Formato
          </button>
        ) : null}
      </div>
      {o.modular && editing ? (
        <HexShapePicker kind={o.modular} mask={mask} currentMask={o.currentMask ?? 0} onChange={onMask} onConfirm={(m) => onBuild(o.structureId, m)} onDismantle={(m) => onDismantle(o.structureId, m)} quote={o.quote} />
      ) : null}
    </div>
  );
}

/**
 * Construir (spec 080 FR-003): subgrupos por tipo, o que dá para fazer ali primeiro e a última obra no topo; o que não
 * dá diz o que falta. A escolha do formato publica a prévia no mapa (spec 051 FR-003).
 */
function BuildCommands({ coord, catalog, options, onBuild, onDismantle }: { coord: Tile['coord']; catalog: Catalog; options: readonly BuildOption[]; onBuild(structureId: string, mask?: number): void; onDismantle(structureId: string, mask: number): void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [mask, setMask] = useState<number>(FULL_MASK);
  const sorted = smartBuilds(options, lastBuild());
  const kinds = BUILD_KINDS.filter((k) => sorted.some((o) => buildKind(o, catalog) === k.id));
  const preferred = kinds.find((k) => sorted.some((o) => o.enabled && buildKind(o, catalog) === k.id)) ?? kinds[0];
  const [chosen, setChosen] = useState(preferred?.id ?? null);
  const kind = kinds.some((k) => k.id === chosen) ? chosen : (preferred?.id ?? null);
  const shown = sorted.filter((o) => buildKind(o, catalog) === kind);
  const shaping = shown.find((o) => o.structureId === editing && o.modular && o.material);
  useEffect(() => {
    setBuildPreview(shaping?.modular && shaping.material ? { coord, kind: shaping.modular, mask, currentMask: shaping.currentMask ?? 0, material: shaping.material } : null);
  }, [coord, shaping?.modular, shaping?.material, shaping?.currentMask, mask]);
  useEffect(() => () => setBuildPreview(null), []);
  if (sorted.length === 0) return null;
  const toggleShape = (id: string) => { setEditing((prev) => (prev === id ? null : id)); setMask(FULL_MASK); };
  const run = (id: string, m?: number) => { setEditing(null); rememberBuild(id); onBuild(id, m); };
  const takeDown = (id: string, m: number) => { setEditing(null); onDismantle(id, m); };
  return (
    <div>
      {kinds.length > 1 ? (
        <div role="tablist" aria-label="Tipos de obra" className="flex flex-wrap gap-1 px-1 pb-1">
          {kinds.map((k) => <button key={k.id} type="button" role="tab" aria-selected={k.id === kind} onClick={() => { setChosen(k.id); setEditing(null); }} className={`rounded border px-1.5 py-0.5 text-[10px] ${k.id === kind ? 'border-amber-400 bg-amber-500/20 text-amber-100' : 'border-border/60 text-muted-foreground hover:text-foreground'}`}>{k.label}</button>)}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1 px-1">{shown.map((o) => <BuildRow key={o.structureId} option={o} last={o.structureId === lastBuild()} editing={editing === o.structureId} mask={mask} onToggleShape={() => toggleShape(o.structureId)} onMask={setMask} onBuild={run} onDismantle={takeDown} />)}</div>
    </div>
  );
}

/** O barco deste hexágono (spec 070): quanto anda e carrega, o porão e, atracado, desmanchar. */
function VesselCommands({ tile, character, catalog, onHold, onDismantle }: { tile: Tile; character: CharacterState; catalog: Catalog; onHold?: ((vesselId: string) => void) | undefined; onDismantle(structureId: string, mask: number): void }) {
  const boat = vesselInReach(tile, character);
  if (!boat) return null;
  const hull = boat.at ? hullStructure(boat, catalog) : null;
  return (
    <Group title={objectName(boat.kind)} note={<p className="px-1 pb-1 text-[11px] text-muted-foreground">{vesselText(boat, catalog)}</p>}>
      {onHold ? <Command action={{ label: 'Abrir porão', target: 'Porão', enabled: true }} icon={PackageOpen} onRun={() => onHold(boat.id)} /> : null}
      {hull ? <Command action={{ label: `Desmanchar ${hull.name}`, target: 'Desmanchar', enabled: character.activeJob === null }} icon={Hammer} notes={['Devolve 2/3 do casco']} onRun={() => onDismantle(hull.id, FULL_MASK)} /> : null}
    </Group>
  );
}

/** Lavoura (spec 068 FR-005): só as culturas que nascem neste chão. */
function PlantCommands({ options, onPlant }: { options: readonly BuildOption[]; onPlant(structureId: string): void }) {
  if (options.length === 0) return null;
  return (
    <Group title="Plantar">
      {options.map((b) => <Command key={b.structureId} action={b} icon={Sprout} itemId={b.structureId.replace('plant-', '')} notes={[b.materials, b.time]} onRun={() => onPlant(b.structureId)} />)}
    </Group>
  );
}

/** Rocha da caverna (spec 015 FR-005): uma linha só; o servidor diz se ainda há veios a achar. */
function ProspectCommand({ option, onProspect }: { option: ProspectOption | null; onProspect(): void }) {
  if (!option) return null;
  return (
    <Group title="Prospectar">
      <Command
        action={option}
        icon={Pickaxe}
        notes={[option.time]}
        onRun={onProspect}
      />
    </Group>
  );
}

/** Masmorra (spec 018 FR-007): entrar pelo portal de Ruína ao lado, ou sair na saída; tudo lá dentro é temporário. */
function DungeonCommand({ option, onDungeon }: { option: DungeonOption | null; onDungeon(option: DungeonOption): void }) {
  if (!option) return null;
  return (
    <Group title="Masmorra">
      <Command
        action={option}
        icon={Layers}
        notes={[option.time, option.kind === 'enter' ? 'Instância só sua; o que acontecer lá dentro se desfaz.' : null]}
        onRun={() => onDungeon(option)}
      />
    </Group>
  );
}

/** Lugares que abrem uma janela de itens (spec 075 FR-005): a banca do mercador e o baú. */
function WindowCommands({ merchant, chest, onTrade, onChest, onTalk }: { merchant: string | null; chest: boolean; onTrade(): void; onChest(): void; onTalk?: (() => void) | undefined }) {
  if (!merchant && !chest) return null;
  return (
    <Group title={merchant ?? 'Baú'}>
      {merchant && onTalk ? <Command action={{ label: `Conversar com ${merchant}`, target: 'Conversar', enabled: true }} icon={MessageCircle} onRun={onTalk} /> : null}
      {merchant ? <Command action={{ label: `Negociar com ${merchant}`, target: 'Negociar', enabled: true }} icon={Coins} onRun={onTrade} /> : null}
      {chest ? <Command action={{ label: 'Abrir baú', target: 'Abrir', enabled: true }} icon={PackageOpen} onRun={onChest} /> : null}
    </Group>
  );
}

/** Terraformar o próprio hexágono (spec 017 FR-005): o custo de cada passo e quantos são; o progresso vem no diário. */
function TerraformCommand({ option, onTerraform }: { option: TerraformOption | null; onTerraform(): void }) {
  if (!option) return null;
  return (
    <Group title="Terraformar">
      <Command
        action={option}
        icon={TreePine}
        notes={[option.time, option.cost]}
        onRun={onTerraform}
      />
    </Group>
  );
}

/** Portal vagante no hexágono (spec 014 FR-007): uma linha só; o servidor confere a visita de hoje e o peso. */
function ExploreCommand({ option, onExplore }: { option: ExploreOption | null; onExplore(portalId: string): void }) {
  if (!option) return null;
  return (
    <Group title="Explorar">
      <Command
        action={option}
        icon={Sparkles}
        notes={[option.time]}
        onRun={() => onExplore(option.portalId)}
      />
    </Group>
  );
}

/** Caça só no hexágono onde o personagem está: as opções do servidor são desse hexágono (spec 006 FR-013). */
function HuntCommands({ tile, character, hunts, onHunt, loadMagic }: { tile: Tile; character: CharacterState; hunts: HuntOptions | null; onHunt(creatureId: string, cast?: HuntCast): void; loadMagic?: (() => Promise<MagicScreenData | null>) | undefined }) {
  const [cast, setCast] = useState<HuntCast | null>(null);
  const here = tile.coord.q === character.position.q && tile.coord.r === character.position.r;
  const actions = here ? huntActions(hunts, character) : [];
  if (actions.length === 0) return null;
  return (
    <Group title="Caçar" note={<>
      {huntAreaText(hunts) ? <p className="px-1 pb-1 text-[11px] text-muted-foreground">{huntAreaText(hunts)}</p> : null}
      {loadMagic ? <SpellChoice load={loadMagic} cast={cast} onCast={setCast} /> : null}
    </>}>
      {actions.map((a) => (
        <Command
          key={a.creatureId}
          action={a}
          icon={Crosshair}
          notes={[a.risk, a.time]}
          onRun={() => (cast ? onHunt(a.creatureId, cast) : onHunt(a.creatureId))}
        />
      ))}
    </Group>
  );
}

function pvpAction(t: VisibleCharacterData, dist: number): CommandAction {
  const blocked = t.relation === 'OWN' ? 'Mesmo clã' : t.relation === 'ALLY' ? 'Aliado' : dist > 1 ? 'Longe (> 1 m)' : undefined;
  const target = t.clanTag ? `${t.name} [${t.clanTag}]` : t.name;
  return { label: `Atacar ${target}`, target, enabled: !blocked, hint: blocked };
}

/** Quem está no hexágono (Manifesto III 2.1; spec 076): escrever carta e pedir amizade. */
type Report = (name: string, reason: string) => Promise<boolean>;

/** Denunciar (spec 083): o motivo vai para o Guardião; uma denúncia por pessoa a cada dia. */
function ReportForm({ name, onReport, onDone }: { name: string; onReport: Report; onDone(): void }) {
  const [reason, setReason] = useState('');
  return (
    <form aria-label={`Denunciar ${name}`} className="basis-full space-y-1 px-1" onSubmit={(e) => { e.preventDefault(); void onReport(name, reason).then((ok) => ok && onDone()); }}>
      <textarea aria-label="Motivo da denúncia" maxLength={200} placeholder="O que aconteceu? (vai para o Guardião)" className="min-h-12 w-full rounded border bg-background p-1.5 text-xs" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="flex justify-end gap-1"><button type="button" className="text-xs text-muted-foreground" onClick={onDone}>Cancelar</button><button type="submit" disabled={reason.trim().length < 3} className="rounded bg-red-700/70 px-2 py-0.5 text-xs text-white disabled:opacity-50">Enviar denúncia</button></div>
    </form>
  );
}

function PeopleCommands({ targets, onLetter, onFriend, onReport }: { targets: readonly VisibleCharacterData[]; onLetter?: ((name: string) => void) | undefined; onFriend?: ((name: string) => void) | undefined; onReport?: Report | undefined }) {
  const [reporting, setReporting] = useState<string | null>(null);
  if (targets.length === 0 || (!onLetter && !onFriend)) return null;
  return (
    <Group title="Pessoas">
      {targets.flatMap((t) => [
        onLetter ? <Command key={`l-${t.characterId}`} action={{ label: `Escrever carta a ${t.name}`, target: `Carta a ${t.name}`, enabled: true }} icon={MailIcon} onRun={() => onLetter(t.name)} /> : null,
        onFriend ? <Command key={`f-${t.characterId}`} action={{ label: `Pedir amizade a ${t.name}`, target: `Amizade`, enabled: true }} icon={UserPlus} onRun={() => onFriend(t.name)} /> : null,
        onReport ? <Command key={`r-${t.characterId}`} action={{ label: `Denunciar ${t.name}`, target: 'Denunciar', enabled: true }} icon={Flag} onRun={() => setReporting(t.name)} /> : null,
      ])}
      {reporting && onReport ? <ReportForm name={reporting} onReport={onReport} onDone={() => setReporting(null)} /> : null}
    </Group>
  );
}

function PvpCommands({ targets, tile, character, onAttack }: { targets: readonly VisibleCharacterData[]; tile: Tile; character: CharacterState; onAttack(targetId: string): void }) {
  if (targets.length === 0) return null;
  const dq = tile.coord.q - character.position.q;
  const dr = tile.coord.r - character.position.r;
  const dist = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  return (
    <Group title="Combate PvP">
      {targets.map((t) => (
        <Command key={t.characterId} action={pvpAction(t, dist)} icon={Swords} onRun={() => onAttack(t.characterId)} />
      ))}
    </Group>
  );
}

/** Cerco (spec 057 FR-005): golpear a face entre o personagem e o vizinho; reparar a camada danificada. */
function SiegeCommands({ options, onSiege }: { options: readonly SiegeOption[]; onSiege(option: SiegeOption): void }) {
  if (options.length === 0) return null;
  return (
    <Group title="Cerco">
      {options.map((o) => (
        <Command key={`${o.kind}-${o.layer}-${o.target.q},${o.target.r}-${o.edge ?? ''}`} action={{ label: o.label, target: o.kind === 'strike' ? 'Golpear' : 'Reparar', enabled: true }} icon={o.kind === 'strike' ? Pickaxe : Hammer} onRun={() => onSiege(o)} />
      ))}
    </Group>
  );
}

/** Reivindicar a terra livre; abandonar a sua ou a do clã (spec 030 FR-005; o servidor confere a permissão). */
function TerritoryCommands({ here, level, ownership, hasClan, auction, onClaim, onAbandon }: { here: boolean; level: Level; ownership: Ownership | null; hasClan: boolean; auction: AuctionActions | null; onClaim(forClan: boolean): void; onAbandon(): void }) {
  if (!here || level !== 0 || ownership === 'OTHER') return null;
  // em zona segura não se reivindica: a terra vai a leilão (spec 067)
  if (ownership === null && auction) return <Group title="Território"><LandAuction actions={auction} /></Group>;
  return (
    <Group title="Território">
      {ownership === null ? <Command action={{ label: `Reivindicar terra (${formatCoins(gameCost('landClaim'))} moedas; imposto semanal a partir de ${formatCoins(gameCost('landTax'))})`, target: 'Reivindicar', enabled: true }} icon={Flag} onRun={() => onClaim(false)} /> : null}
      {ownership === null && hasClan ? <Command action={{ label: `Reivindicar para o clã (${formatCoins(gameCost('landClaim'))} da tesouraria)`, target: 'Para o clã', enabled: true }} icon={Flag} onRun={() => onClaim(true)} /> : null}
      {ownership !== null ? <Command action={{ label: 'Abandonar terra', target: 'Abandonar', enabled: true }} icon={Flag} onRun={onAbandon} /> : null}
    </Group>
  );
}

export function TileMenu({ tile, character, catalog, hunts = null, now = serverNow(), explore = null, onGather, onMove, onHunt = () => undefined, loadMagic, onBuild = () => undefined, onDismantle = () => undefined, onExplore = () => undefined, onProspect = () => undefined, onTerraform = () => undefined, dungeon = null, onDungeon = () => undefined, merchant = null, onTrade = () => undefined, pvpTargets = [], onAttack = () => undefined, onClaim, onAbandon, auction = null, chest = false, onChest = () => undefined, onTalk, onReport, onHold, onLetter, onFriend, viewTiles = [], viewerClanId = null, onSiege = () => undefined, onAttackTower = () => undefined }: {
  tile: Tile;
  /** Relógio da tela, para "Rebrota em ~N h" (spec 010 FR-008). */
  now?: number;
  character: CharacterState;
  catalog: Catalog;
  hunts?: HuntOptions | null;
  onGather(resourceId: string): void;
  /** Sem nível, o do personagem; com nível, desce ou sobe pela entrada (spec 009). */
  onMove(tile: Tile, level?: Level): void;
  onHunt?(creatureId: string, cast?: HuntCast): void;
  /** Magias conhecidas, para caçar com magia (spec 060); sem ela, a caçada é comum. */
  loadMagic?(): Promise<MagicScreenData | null>;
  onBuild?(structureId: string, mask?: number): void;
  /** Desmontar faces ou setores (spec 049 FR-002). */
  onDismantle?(structureId: string, mask: number): void;
  /** Portal vagante neste hexágono (spec 014); null sem portal. */
  explore?: ExploreOption | null;
  onExplore?(portalId: string): void;
  /** Prospectar a Rocha deste hexágono (spec 015). */
  onProspect?(): void;
  /** Terraformar o hexágono do personagem (spec 017). */
  onTerraform?(): void;
  /** Entrar ou sair de uma masmorra (spec 018); null sem nada aqui. */
  dungeon?: DungeonOption | null;
  onDungeon?(option: DungeonOption): void;
  /** Nome do mercador deste hexágono (spec 020); null sem mercador. */
  merchant?: string | null;
  /** Abre a banca do mercador. */
  onTrade?(): void;
  /** Outros personagens visíveis neste hexágono (spec 029 FR-007). */
  pvpTargets?: readonly VisibleCharacterData[];
  onAttack?(targetId: string): void;
  /** Reivindicar ou abandonar o hexágono atual (spec 030 FR-005). */
  onClaim?(forClan: boolean): void;
  onAbandon?(): void;
  /** Leilão da terra, só em zona segura (spec 067). */
  auction?: AuctionActions | null;
  /** Há baú ao alcance neste hexágono (spec 053 FR-006). */
  chest?: boolean;
  onChest?(): void;
  /** Conversar com o Relicário (spec 082). */
  onTalk?: () => void;
  /** Denunciar quem está ali (spec 083). */
  onReport?: Report;
  /** Abre o porão do barco ao alcance (spec 070 FR-005). */
  onHold?(vesselId: string): void;
  /** Escrever carta e pedir amizade a quem está aqui (spec 076). */
  onLetter?(name: string): void;
  onFriend?(name: string): void;
  /** Hexágonos do viewport, para achar a face do próprio hexágono no cerco (spec 057). */
  viewTiles?: readonly Tile[];
  /** O clã de quem joga, para saber de quem é a terra (DEC-129). */
  viewerClanId?: string | null;
  onSiege?(option: SiegeOption): void;
  /** Atacar a Torre de Controle deste hexágono (spec 031; DEC-130). */
  onAttackTower?(): void;
}) {
  const actions = tileActions(tile, character, catalog);
  const builds = buildOptions(tile, character, catalog);
  const prospect = prospectOption(tile, character, catalog);
  const terraform = terraformOption(tile, character, catalog);
  const siege = siegeOptions(tile, character, catalog, viewTiles, viewerClanId);
  const viewer = { characterId: character.id, clanId: viewerClanId };
  const owner = ownerLabel(tile, viewer);
  const towerAttack = towerAttackLabel(tile, viewer, character.position);
  const here = tile.coord.q === character.position.q && tile.coord.r === character.position.r;
  const huntable = here && (hunts?.creatures.length ?? 0) > 0;
  const biome = biomeStyle(tile.terrain);
  const gathers = actions.filter((a) => a.kind === 'gather');
  const moves = actions.filter((a) => a.kind === 'move');
  const place = Boolean(merchant || chest || dungeon || explore || vesselInReach(tile, character));
  const land = Boolean(onClaim && onAbandon && here && (character.level ?? 0) === 0 && ownershipOf(tile, viewer) !== 'OTHER');
  // a ordem é a do que mais se faz ali: coletar, caçar, o lugar (baú, mercador, barco, portal), o combate…
  const categories = ([
    gathers.length > 0 && { id: 'gather', title: gathers[0]?.kind === 'gather' ? (gathers[0].verb ?? 'Coletar') : 'Coletar', icon: Sprout, body: <TileCommands actions={gathers} catalog={catalog} onGather={onGather} onMove={(level) => onMove(tile, level)} /> },
    huntable && { id: 'hunt', title: 'Caçar', icon: Crosshair, body: <HuntCommands tile={tile} character={character} hunts={hunts} onHunt={onHunt} loadMagic={loadMagic} /> },
    place && { id: 'place', title: 'Lugar', icon: PackageOpen, body: <><WindowCommands merchant={merchant} chest={chest} onTrade={onTrade} onChest={onChest} onTalk={onTalk} /><DungeonCommand option={dungeon} onDungeon={onDungeon} /><ExploreCommand option={explore} onExplore={onExplore} /><VesselCommands tile={tile} character={character} catalog={catalog} onHold={onHold} onDismantle={onDismantle} /></> },
    (pvpTargets.length > 0 || towerAttack || siege.length > 0) && { id: 'combat', title: 'Combate', icon: Swords, body: <><PvpCommands targets={pvpTargets} tile={tile} character={character} onAttack={onAttack} />{towerAttack ? <Group title="Guerra"><Command action={{ label: towerAttack, target: 'Atacar torre', enabled: true }} icon={Swords} onRun={onAttackTower} /></Group> : null}<SiegeCommands options={siege} onSiege={onSiege} /></> },
    pvpTargets.length > 0 && (onLetter || onFriend) && { id: 'people', title: 'Pessoas', icon: UsersIcon, body: <PeopleCommands targets={pvpTargets} onLetter={onLetter} onFriend={onFriend} onReport={onReport} /> },
    (prospect || terraform) && { id: 'work', title: 'Ofícios', icon: Pickaxe, body: <><ProspectCommand option={prospect} onProspect={onProspect} /><TerraformCommand option={terraform} onTerraform={onTerraform} /></> },
    moves.length > 0 && { id: 'move', title: 'Mover', icon: Footprints, body: <TileCommands actions={moves} catalog={catalog} onGather={onGather} onMove={(level) => onMove(tile, level)} /> },
    builds.length > 0 && { id: 'build', title: isWaterTile(tile, catalog) ? 'Estaleiro' : 'Construir', icon: Hammer, body: <BuildCommands coord={tile.coord} catalog={catalog} options={builds} onBuild={onBuild} onDismantle={onDismantle} /> },
    land && onClaim && onAbandon && { id: 'land', title: 'Território', icon: Flag, body: <TerritoryCommands here={here} level={character.level ?? 0} ownership={ownershipOf(tile, viewer)} hasClan={Boolean(viewerClanId)} auction={auction} onClaim={onClaim} onAbandon={onAbandon} /> },
  ] as (MenuCategory | false | null | undefined | '')[]).filter((c): c is MenuCategory => Boolean(c));
  return (
    <section aria-label="Hexágono selecionado" className="relative shrink-0 rounded-md border bg-card px-1.5 pb-1.5 pt-2.5">
      <Ornament />
      <div className="flex items-center gap-2.5 px-1.5 pb-1">
        {/* Arte placeholder (DEC-24) em miniatura, para caber na tela (DEC-55); biomas sem arte mostram só o texto. */}
        {biome.image ? <img src={biome.image} alt={`Paisagem: ${biome.name}`} className="h-8 w-11 shrink-0 rounded-sm object-cover" /> : null}
        <h2 className="font-headline text-[15px] font-bold tracking-wide">{terrainLabel(tile.terrain)}</h2>
        {tile.object ? <span className="text-sm">{objectName(tile.object)}</span> : null}
        <span className="truncate text-xs text-muted-foreground">
          ({tile.coord.q}, {tile.coord.r}){here ? ' · você está aqui' : ''}
        </span>
      </div>
      {owner ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">{owner}{tile.tower ? ` · Torre de Controle ${tile.tower.health}/${tile.tower.maxHealth}` : ''}</p> : null}
      {regrowText(tile, now) ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">{regrowText(tile, now)}</p> : null}
      {/* o motivo de ocupado aparece uma vez só, no topo (spec 007 FR-003) */}
      {actions.some((a) => a.hint === ERROR_MESSAGES.BUSY) || explore?.hint === BUSY || (character.activeJob && huntable) ? <p className="border-y px-1.5 py-1 text-xs text-muted-foreground">{BUSY}</p> : null}
      {actions.length === 0 && builds.length === 0 && !huntable && !explore && !prospect && !terraform && !dungeon && !merchant && !chest && !vesselInReach(tile, character) && siege.length === 0 && !towerAttack && pvpTargets.length === 0 ? <p className="px-1.5 py-1 text-sm text-muted-foreground">Longe demais para agir aqui.</p> : null}
      <CategoryMenu key={`${tile.coord.q},${tile.coord.r}`} idle="Passe o mouse ou toque num ícone para ver os detalhes." categories={categories} />
    </section>
  );
}
