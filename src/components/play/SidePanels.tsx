'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Coins, Crosshair, Flag, Footprints, Hammer, Layers, Pickaxe, Sparkles, Sprout, Swords, TreePine, type LucideIcon } from 'lucide-react';
import { buildOptions, FULL_MASK, type BuildOption } from '@/lib/game-client/build-view';
import { setBuildPreview } from '@/lib/game-client/build-preview';
import { HexShapePicker } from './HexShapePicker';
import { ChestPanel, type ChestActions } from './ChestPanel';
import type { Catalog, CharacterState, HuntCast, HuntOptions, MagicScreenData, Level, Tile, TradeRequest, VisibleCharacterData } from '@/lib/game-client/protocol';
import { LandAuction, type AuctionActions } from './LandAuction';
import { SpellChoice } from './SpellChoice';
import type { MerchantOption, TradeLine } from '@/lib/game-client/trade-view';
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

/** O que a linha mostra de uma ação: `label` é o nome acessível completo ("Coletar Madeira"); a linha mostra só o
 * alvo, o verbo é o título do grupo. `hint` é o motivo do bloqueio; o de ocupado não se repete aqui (FR-003). */
interface CommandAction {
  readonly label: string;
  readonly target: string;
  readonly enabled: boolean;
  readonly hint?: string;
}

interface CommandProps {
  action: CommandAction;
  icon: LucideIcon;
  meta?: ReactNode;
  onRun(): void;
}

/** Uma linha da lista de comandos (spec 007 FR-002): 44 px, cursor ▸ ao passar, sem fundo âmbar. */
function Command({ action, icon: Icon, meta, onRun }: CommandProps) {
  const { label, target, enabled, hint } = action;
  return (
    <div>
      <button
        type="button"
        aria-label={label}
        disabled={!enabled}
        onClick={onRun}
        className="group flex h-11 w-full items-center gap-2.5 rounded px-1.5 text-left text-[15px] hover:bg-muted disabled:text-muted-foreground disabled:opacity-60 disabled:hover:bg-transparent"
      >
        <span aria-hidden="true" className="w-2 text-accent opacity-0 group-hover:opacity-100 group-disabled:!opacity-0">
          ▸
        </span>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate">{target}</span>
        {meta}
      </button>
      {hint && hint !== BUSY ? <p className="pb-1 pl-11 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="px-1.5 pb-0.5 pt-1.5 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{title}</h3>
      {children}
    </div>
  );
}

const Time = ({ value }: { value?: string }) => (value ? <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{value}</span> : null);

function TileCommands({ actions, onGather, onMove }: { actions: readonly TileAction[]; onGather(id: string): void; onMove(level?: Level): void }) {
  const gathers = actions.filter((a) => a.kind === 'gather');
  const moves = actions.filter((a) => a.kind === 'move');
  return (
    <>
      {gathers.length > 0 ? (
        <Group title={gathers[0]?.verb ?? 'Coletar'}>
          {gathers.map((a) => (
            <Command key={a.resourceId} action={a} icon={Sprout} onRun={() => onGather(a.resourceId)} />
          ))}
        </Group>
      ) : null}
      {moves.length > 0 ? (
        <Group title="Mover">
          {moves.map((a) => (
            <Command key={a.label} action={a} icon={a.level === undefined ? Footprints : Layers} meta={<Time value={a.time} />} onRun={() => onMove(a.level)} />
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
  editing: boolean;
  mask: number;
  onToggleShape(): void;
  onMask(m: number): void;
  onBuild(structureId: string, mask?: number): void;
  onDismantle(structureId: string, mask: number): void;
}) {
  const { option: o, editing, mask, onToggleShape, onMask, onBuild, onDismantle } = props;
  const meta = (
    <>
      <span className="shrink-0 text-xs text-muted-foreground">{o.materials}</span>
      <Time value={o.time} />
    </>
  );
  const btnCls = editing ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-border/60 text-muted-foreground hover:text-foreground';
  return (
    <div>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <Command action={o} icon={Hammer} meta={meta} onRun={() => onBuild(o.structureId)} />
        </div>
        {o.modular ? (
          <button type="button" aria-label={`Formato de ${o.target}`} aria-expanded={editing} onClick={onToggleShape} className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] ${btnCls}`}>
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

function BuildCommands({ title = 'Construir', coord, options, onBuild, onDismantle }: { title?: string; coord: Tile['coord']; options: readonly BuildOption[]; onBuild(structureId: string, mask?: number): void; onDismantle(structureId: string, mask: number): void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [mask, setMask] = useState<number>(FULL_MASK);
  // o seletor aberto publica a escolha para o mapa desenhar a prévia (spec 051 FR-003); fechado ou desmontado, some
  const shaping = open ? options.find((o) => o.structureId === editing && o.modular && o.material) : undefined;
  useEffect(() => {
    setBuildPreview(shaping?.modular && shaping.material ? { coord, kind: shaping.modular, mask, currentMask: shaping.currentMask ?? 0, material: shaping.material } : null);
  }, [coord, shaping?.modular, shaping?.material, shaping?.currentMask, mask]);
  useEffect(() => () => setBuildPreview(null), []);
  if (options.length === 0) return null;
  const Chevron = open ? ChevronDown : ChevronRight;
  const toggleShape = (id: string) => { setEditing((prev) => (prev === id ? null : id)); setMask(FULL_MASK); };
  const run = (id: string, m?: number) => { setEditing(null); onBuild(id, m); };
  const takeDown = (id: string, m: number) => { setEditing(null); onDismantle(id, m); };
  return (
    <div>
      <button type="button" aria-expanded={open} aria-label={`${title} (${options.length})`} onClick={() => setOpen(!open)} className="flex w-full items-center gap-1 px-1.5 pb-0.5 pt-1.5 text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground">
        <Chevron className="h-3 w-3" aria-hidden="true" />
        {title}
      </button>
      {open ? options.map((o) => <BuildRow key={o.structureId} option={o} editing={editing === o.structureId} mask={mask} onToggleShape={() => toggleShape(o.structureId)} onMask={setMask} onBuild={run} onDismantle={takeDown} />) : null}
    </div>
  );
}

/** O barco deste hexágono (spec 070): quanto anda e carrega, o porão e, atracado, desmanchar. */
function VesselCommands({ tile, character, catalog, hold, onDismantle }: { tile: Tile; character: CharacterState; catalog: Catalog; hold?: ((vesselId: string) => ChestActions) | undefined; onDismantle(structureId: string, mask: number): void }) {
  const boat = vesselInReach(tile, character);
  if (!boat) return null;
  const hull = boat.at ? hullStructure(boat, catalog) : null;
  return (
    <Group title={objectName(boat.kind)}>
      <p className="px-1.5 pb-1 text-xs text-muted-foreground">{vesselText(boat, catalog)}</p>
      {hold ? <ChestPanel key={`hold-${boat.id}`} title="Porão" chest={hold(boat.id)} inventory={character.inventory} catalog={catalog} /> : null}
      {hull ? <Command action={{ label: `Desmanchar ${hull.name}`, target: 'Desmanchar (devolve 2/3 do casco)', enabled: character.activeJob === null }} icon={Hammer} onRun={() => onDismantle(hull.id, FULL_MASK)} /> : null}
    </Group>
  );
}

function PlantRow({ option, onPlant }: { option: BuildOption; onPlant(structureId: string): void }) {
  const { materials, time, structureId } = option;
  const meta = <><span>{materials}</span><Time value={time} /></>;
  return <Command action={option} icon={Sprout} meta={meta} onRun={() => onPlant(structureId)} />;
}

/** Lavoura (spec 068 FR-005): só as culturas que nascem neste chão. */
function PlantCommands({ options, onPlant }: { options: readonly BuildOption[]; onPlant(structureId: string): void }) {
  if (options.length === 0) return null;
  return (
    <Group title="Plantar">
      {options.map((b) => <PlantRow key={b.structureId} option={b} onPlant={onPlant} />)}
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
        meta={<Time value={option.time} />}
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
        meta={<Time value={option.time} />}
        onRun={() => onDungeon(option)}
      />
      {option.kind === 'enter' ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">Instância só sua; o que acontecer lá dentro se desfaz.</p> : null}
    </Group>
  );
}

function TradeCommand({ line, time, onTrade }: { line: TradeLine; time: string; onTrade(request: TradeRequest): void }) {
  const action = { label: line.label, target: line.label, enabled: line.enabled, ...(line.hint ? { hint: line.hint } : {}) };
  const meta = (
    <>
      <span className="shrink-0 tabular-nums text-xs text-accent">{line.net}</span>
      <Time value={time} />
    </>
  );
  return <Command action={action} icon={Coins} meta={meta} onRun={() => onTrade(line.request)} />;
}

/** Mercador no hexágono (spec 020 FR-005): vender e comprar, com o efeito líquido no saldo (já com a taxa de 5%). */
function TradeCommands({ option, onTrade }: { option: MerchantOption | null; onTrade(request: TradeRequest): void }) {
  if (!option) return null;
  return (
    <Group title={option.name}>
      {option.blocked ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">{option.blocked}</p> : null}
      {option.lines.map((line) => (
        <TradeCommand key={line.key} line={line} time={option.time} onTrade={onTrade} />
      ))}
      {option.wants ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">{option.wants}</p> : null}
      <p className="px-1.5 pb-1 text-xs text-muted-foreground">{`Preços com a taxa de ${option.fee} já descontada.`}</p>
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
        meta={<Time value={option.time} />}
        onRun={onTerraform}
      />
      <p className="px-1.5 pb-1 text-xs text-muted-foreground">{option.cost}</p>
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
        meta={<Time value={option.time} />}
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
    <Group title="Caçar">
      {huntAreaText(hunts) ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">{huntAreaText(hunts)}</p> : null}
      {loadMagic ? <SpellChoice load={loadMagic} cast={cast} onCast={setCast} /> : null}
      {actions.map((a) => (
        <Command
          key={a.creatureId}
          action={a}
          icon={Crosshair}
          meta={
            <>
              <span className="shrink-0 text-xs text-muted-foreground">{a.risk}</span>
              <Time value={a.time} />
            </>
          }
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
        <Command key={`${o.kind}-${o.layer}-${o.target.q},${o.target.r}-${o.edge ?? ''}`} action={{ label: o.label, target: o.label, enabled: true }} icon={o.kind === 'strike' ? Pickaxe : Hammer} onRun={() => onSiege(o)} />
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
      {ownership === null ? <Command action={{ label: `Reivindicar terra (${formatCoins(gameCost('landClaim'))} moedas; imposto semanal a partir de ${formatCoins(gameCost('landTax'))})`, target: 'Reivindicar terra', enabled: true }} icon={Flag} onRun={() => onClaim(false)} /> : null}
      {ownership === null && hasClan ? <Command action={{ label: `Reivindicar para o clã (${formatCoins(gameCost('landClaim'))} da tesouraria)`, target: 'Reivindicar para o clã (tesouraria)', enabled: true }} icon={Flag} onRun={() => onClaim(true)} /> : null}
      {ownership !== null ? <Command action={{ label: 'Abandonar terra', target: 'Abandonar terra', enabled: true }} icon={Flag} onRun={onAbandon} /> : null}
    </Group>
  );
}

export function TileMenu({ tile, character, catalog, hunts = null, now = Date.now(), explore = null, onGather, onMove, onHunt = () => undefined, loadMagic, onBuild = () => undefined, onDismantle = () => undefined, onExplore = () => undefined, onProspect = () => undefined, onTerraform = () => undefined, dungeon = null, onDungeon = () => undefined, trade = null, onTrade = () => undefined, pvpTargets = [], onAttack = () => undefined, onClaim, onAbandon, auction = null, chest = null, hold, viewTiles = [], viewerClanId = null, onSiege = () => undefined, onAttackTower = () => undefined }: {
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
  /** Mercador neste hexágono (spec 020); null sem mercador. */
  trade?: MerchantOption | null;
  onTrade?(request: TradeRequest): void;
  /** Outros personagens visíveis neste hexágono (spec 029 FR-007). */
  pvpTargets?: readonly VisibleCharacterData[];
  onAttack?(targetId: string): void;
  /** Reivindicar ou abandonar o hexágono atual (spec 030 FR-005). */
  onClaim?(forClan: boolean): void;
  onAbandon?(): void;
  /** Leilão da terra, só em zona segura (spec 067). */
  auction?: AuctionActions | null;
  /** Baú ao alcance neste hexágono (spec 053 FR-006); null sem baú. */
  chest?: ChestActions | null;
  /** Porão do barco ao alcance (spec 070 FR-005). */
  hold?(vesselId: string): ChestActions;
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
      {actions.length === 0 && builds.length === 0 && !huntable && !explore && !prospect && !terraform && !dungeon && !trade && !chest && !vesselInReach(tile, character) && siege.length === 0 && !towerAttack && pvpTargets.length === 0 ? <p className="px-1.5 py-1 text-sm text-muted-foreground">Longe demais para agir aqui.</p> : null}
      <PvpCommands targets={pvpTargets} tile={tile} character={character} onAttack={onAttack} />
      {towerAttack ? <Group title="Guerra"><Command action={{ label: towerAttack, target: towerAttack, enabled: true }} icon={Swords} onRun={onAttackTower} /></Group> : null}
      <SiegeCommands options={siege} onSiege={onSiege} />
      <TradeCommands option={trade} onTrade={onTrade} />
      <DungeonCommand option={dungeon} onDungeon={onDungeon} />
      <ExploreCommand option={explore} onExplore={onExplore} />
      <ProspectCommand option={prospect} onProspect={onProspect} />
      <TerraformCommand option={terraform} onTerraform={onTerraform} />
      {chest ? <ChestPanel key={`chest-${tile.coord.q},${tile.coord.r}`} chest={chest} inventory={character.inventory} catalog={catalog} /> : null}
      <VesselCommands tile={tile} character={character} catalog={catalog} hold={hold} onDismantle={onDismantle} />
      <TileCommands actions={actions} onGather={onGather} onMove={(level) => onMove(tile, level)} />
      <HuntCommands tile={tile} character={character} hunts={hunts} onHunt={onHunt} loadMagic={loadMagic} />
      <PlantCommands options={builds.filter((b) => b.crop)} onPlant={onBuild} />
      <BuildCommands key={`${tile.coord.q},${tile.coord.r}`} coord={tile.coord} title={isWaterTile(tile, catalog) ? 'Estaleiro' : 'Construir'} options={builds.filter((b) => !b.crop)} onBuild={onBuild} onDismantle={onDismantle} />
      {onClaim && onAbandon ? <TerritoryCommands here={here} level={character.level ?? 0} ownership={ownershipOf(tile, viewer)} hasClan={Boolean(viewerClanId)} auction={auction} onClaim={onClaim} onAbandon={onAbandon} /> : null}
    </section>
  );
}
