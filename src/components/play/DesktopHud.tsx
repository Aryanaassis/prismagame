'use client';
/**
 * HUD flutuante do desktop (spec 028; DEC-91): acabamento medieval tátil inspirado na clareza do The Settlers Online
 * (sem copiar arte/nomes). Exibido só em `lg:` (>= 1024 px); o celular mantém o cockpit móvel intacto.
 */
import { Backpack, Compass, Crown, Flame, HelpCircle, Map as MapIcon, ScrollText, Shield, Sparkles, UserRound, Users, Weight, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { VitalBars, type Screen } from './Cockpit';
import { type VitalText, vitalTexts } from '@/lib/game-client/vitals-view';
import { objectName } from '@/lib/game-client/objects';
import { rideOf } from '@/lib/game-client/worn';
import { vesselAboard } from '@/lib/game-client/vessel-view';
import { formatHexDistance, hexDistance, SHORTCUT_HELP, formatWeightKg } from '@/lib/game-client/desktop-shortcuts';
import type { HealthText } from '@/lib/game-client/hunt-view';
import type { JournalEntry } from '@/lib/game-client/journal';
import type { JourneyStep } from '@/lib/game-client/journey';
import type { Catalog, CharacterState } from '@/lib/game-client/protocol';
import { jobEndsAt } from '@/lib/game-client/view-model';
import { jobActionLabel } from '@/lib/game-client/vfx';

function formatCountdown(ms: number): string {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

const SURFACE = 'border border-amber-500/35 bg-[#1b1612]/92 shadow-[0_8px_28px_rgba(0,0,0,0.55)] backdrop-blur-sm';

interface DesktopTopBarProps {
  /** Para o nome do transporte em uso (spec 075). */
  catalog?: Catalog | null;
  character: CharacterState;
  location: string;
  connected: boolean;
  health: HealthText | null;
  progress: number | null;
  now: number;
  screen: Screen;
  onToggle(screen: Screen): void;
  onOpenHelp(): void;
  adminMode?: { readonly available: boolean; readonly enabled: boolean; toggle(): Promise<void> } | undefined;
}

function AdminModeButton({ adminMode }: { adminMode?: DesktopTopBarProps['adminMode'] }) {
  if (!adminMode?.available) return null;
  const active = adminMode.enabled;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={active ? 'Desativar Modo Admin' : 'Ativar Modo Admin'}
      aria-pressed={active}
      title={active ? 'Modo Admin ATIVO (clique para desativar)' : 'Ativar Modo Admin (moedas infinitas, skills 100 e todos os itens)'}
      onClick={() => void adminMode.toggle()}
      className={`h-8 gap-1 px-2 text-xs ${active ? 'bg-amber-500/25 font-semibold text-amber-300 ring-1 ring-amber-400/60' : 'text-amber-200/70 hover:text-amber-100'}`}
    >
      <Crown className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{active ? 'Admin ON' : 'Admin'}</span>
    </Button>
  );
}

/** Andar tem três jeitos; as outras ações têm o nome delas. */
function moveLabel(character: CharacterState): string | null {
  if (character.activeJob?.type !== 'MOVE') return null;
  if (vesselAboard(character)) return 'Navegando';
  return character.activeJob.running ? 'Correndo' : null;
}

/** Peso e como se viaja: a pé, de montaria, de carroça ou no barco. */
function Burden({ character, catalog }: { character: CharacterState; catalog: Catalog | null }) {
  const boat = vesselAboard(character);
  const ride = boat ? objectName(boat.kind) : rideOf(character, catalog).label;
  return (
    <div className="flex items-center gap-1.5 text-xs text-amber-100/90" title={boat ? `A bordo: ${ride}` : ride ? `Transporte: ${ride}` : 'A pé'}>
      <Weight className="h-3.5 w-3.5 text-amber-400/80" aria-hidden="true" />
      {/* a capacidade do servidor já soma a montaria e a carroça (spec 055 FR-004) */}
      <span className="tabular-nums">{formatWeightKg(character.inventoryWeightCurrent, character.inventoryWeightMax)}</span>
      {ride ? <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200">{ride}</span> : null}
    </div>
  );
}

/** Placa flutuante no topo esquerdo/direito do desktop: personagem, vida, peso/montaria, moedas e ação em curso. */
export function DesktopTopBar(props: DesktopTopBarProps) {
  const { character, location, connected, health, progress, now, screen, onToggle, onOpenHelp } = props;
  const job = character.activeJob;
  const remainingMs = job ? Math.max(0, jobEndsAt(job) - now) : 0;
  return (
    <header aria-label="Barra de estado" className="pointer-events-none fixed inset-x-3 top-3 z-20 hidden items-start justify-between gap-3 lg:flex">
      <div className={`pointer-events-auto flex items-center gap-3 rounded-lg px-3.5 py-2 ${SURFACE}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate font-headline text-base font-bold tracking-wide text-amber-100">{character.name}</h1>
            {connected ? (
              <span className="h-2 w-2 rounded-full bg-emerald-400" title="online"><span className="sr-only">online</span></span>
            ) : (
              <span className="text-xs text-amber-300">reconectando…</span>
            )}
          </div>
          <p className="truncate text-xs text-amber-200/70">{location}</p>
        </div>
        <div className="h-7 w-px bg-amber-500/25" aria-hidden="true" />
        {health ? <DesktopHealth health={health} vitals={vitalTexts(character, now)} /> : null}
        <Burden character={character} catalog={props.catalog ?? null} />
        {character.coins !== undefined ? (
          <div aria-label={`${character.coins} moedas`} className="text-right" title={`${character.coins} moedas`}>
            <div aria-hidden="true" className="text-[10px] uppercase tracking-wider text-amber-200/60">Moedas</div>
            <div aria-hidden="true" className="text-sm font-semibold leading-none tabular-nums text-amber-400">{character.coins}</div>
          </div>
        ) : null}
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        {job ? <ActiveJobPill label={moveLabel(character) ?? jobActionLabel(job.type)} remaining={job.goal ? formatHexDistance(hexDistance(job.target, job.goal)) : formatCountdown(remainingMs)} progress={job.goal ? null : progress} /> : null}
        <div className={`flex items-center gap-1 rounded-lg px-1.5 py-1 ${SURFACE}`}>
          <AdminModeButton adminMode={props.adminMode} />
          <Button type="button" variant="ghost" size="icon" aria-label="Atalhos (?)" title="Atalhos (?)" onClick={onOpenHelp}>
            <HelpCircle className="h-4 w-4 text-amber-200/80" />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Conta" title="Conta" aria-pressed={screen === 'account'} className={screen === 'account' ? 'text-amber-400' : 'text-amber-200/80'} onClick={() => onToggle('account')}>
            <UserRound className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}

function DesktopHealth({ health, vitals }: { health: HealthText; vitals: readonly VitalText[] }) {
  const pct = Math.round((health.current / health.max) * 100);
  return (
    <div className="w-28 space-y-0.5">
    <div role="meter" aria-label={health.long} title={health.long} aria-valuemin={0} aria-valuemax={health.max} aria-valuenow={health.current} className="space-y-0.5">
      <div className="flex justify-between text-[10px] tracking-wider text-amber-200/70">
        <span>VIDA</span>
        <span className="tabular-nums text-amber-50">{`${health.current}/${health.max}`}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-black/50">
        <div className="h-full rounded-full bg-gradient-to-r from-red-700 to-red-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
      <VitalBars vitals={vitals} />
    </div>
  );
}

function ActiveJobPill({ label, remaining, progress }: { label: string; remaining: string; progress: number | null }) {
  return (
    <div className={`relative overflow-hidden rounded-lg px-3 py-1.5 text-xs text-amber-100 ${SURFACE}`}>
      <span className="font-medium">{label}</span>
      <span className="ml-2 tabular-nums text-amber-300">{remaining}</span>
      {progress !== null ? <div data-testid="job-strip" className="absolute bottom-0 left-0 h-0.5 bg-amber-400" style={{ width: `${Math.round(progress * 100)}%` }} /> : null}
    </div>
  );
}

interface DockItem {
  readonly id: Screen;
  readonly label: string;
  readonly hotkey?: string;
  readonly icon: LucideIcon;
}

const DOCK_ITEMS: readonly DockItem[] = [
  { id: 'map', label: 'Mapa', hotkey: 'Esc', icon: MapIcon },
  { id: 'inventory', label: 'Inventário', hotkey: 'I', icon: Backpack },
  { id: 'skills', label: 'Skills', hotkey: 'K', icon: Sparkles },
  { id: 'magic', label: 'Magia', hotkey: 'M', icon: Flame },
  { id: 'clan', label: 'Clã', hotkey: 'G', icon: Shield },
  { id: 'journal', label: 'Diário', hotkey: 'J', icon: ScrollText },
  { id: 'social', label: 'Social', hotkey: 'C', icon: Users },
];

type DockAttention = Partial<Readonly<Record<Screen, boolean>>>;

/** Dock flutuante centralizado embaixo no desktop (estilo medieval tátil, com atalhos e pulsos da Jornada). */
export function DesktopDock({ screen, onChange, attention = {} }: { screen: Screen; onChange(screen: Screen): void; attention?: DockAttention }) {
  return (
    <nav aria-label="Telas do jogo" className={`fixed bottom-3 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-1 rounded-xl px-2 py-1.5 lg:flex ${SURFACE}`}>
      {DOCK_ITEMS.map(({ id, label, hotkey, icon: Icon }) => {
        const active = screen === id;
        const news = attention[id] === true;
        return (
          <button
            key={id}
            type="button"
            aria-current={active ? 'page' : undefined}
            aria-label={`${label}${news ? ' (novidade)' : ''}`}
            data-attention={news ? 'true' : undefined}
            title={`${label}${hotkey ? ` (${hotkey})` : ''}`}
            onClick={() => onChange(active && id !== 'map' ? 'map' : id)}
            className={`group relative flex min-w-[68px] flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[11px] tracking-wide transition disabled:opacity-35 ${active ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50' : news ? 'text-amber-300 ring-1 ring-amber-400/60 nav-attention' : 'text-amber-100/75 hover:bg-amber-500/10 hover:text-amber-100'}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span aria-hidden="true">{label}</span>
            {hotkey ? <kbd aria-hidden="true" className="absolute right-1 top-0.5 rounded bg-black/45 px-1 text-[9px] text-amber-200/70">{hotkey}</kbd> : null}
          </button>
        );
      })}
    </nav>
  );
}

/** Guia discreto de 1 linha da Jornada Inaugural fluida (spec 035 FR-003; dispensável). */
export function JourneyGuide({ step, onDismiss }: { step: JourneyStep | null; onDismiss(): void }) {
  if (!step) return null;
  return (
    <div aria-label="Primeiros passos" className={`fixed left-3 top-[78px] z-20 hidden max-w-md items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-amber-100 lg:flex ${SURFACE}`}>
      <Compass className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span className="shrink-0 font-semibold text-amber-300">{`${step.step}/${step.total}`}</span>
      <span className="truncate" title={step.hint}>{step.hint}</span>
      <button type="button" aria-label="Dispensar guia" onClick={onDismiss} className="ml-1 rounded p-0.5 text-amber-200/70 hover:bg-amber-500/15 hover:text-amber-100">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** Diário compacto no canto inferior esquerdo do desktop (3 últimas linhas; expande ao clicar). */
export function DesktopMiniJournal({ entries, onExpand }: { entries: readonly JournalEntry[]; onExpand(): void }) {
  const recent = entries.slice(-3);
  return (
    <button
      type="button"
      onClick={onExpand}
      aria-label="Abrir diário completo"
      className={`fixed bottom-3 left-3 z-20 hidden w-72 flex-col items-start gap-1 rounded-lg px-3 py-2 text-left transition hover:border-amber-400/60 lg:flex ${SURFACE}`}
    >
      <div className="flex w-full items-center justify-between text-[10px] uppercase tracking-wider text-amber-300/80">
        <span>Diário</span>
        <kbd className="rounded bg-black/45 px-1 text-[9px] text-amber-200/70">J</kbd>
      </div>
      {recent.length === 0 ? (
        <p className="text-xs text-amber-100/50">Nenhuma atividade recente.</p>
      ) : (
        recent.map((entry) => (
          <p key={entry.id} className="w-full truncate text-xs text-amber-100/85">
            {entry.text}
          </p>
        ))
      )}
    </button>
  );
}

/** Janela de ajuda dos atalhos de teclado (tecla `?`). */
export function ShortcutHelpModal({ open, onClose }: { open: boolean; onClose(): void }) {
  if (!open) return null;
  return (
    <div role="dialog" aria-label="Atalhos de teclado" className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4" onClick={onClose}>
      <div className={`w-full max-w-sm rounded-xl p-4 text-amber-50 ${SURFACE}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-headline text-base font-bold tracking-wide text-amber-200">Atalhos de teclado</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="Fechar ajuda" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <ul className="space-y-1.5 text-sm">
          {SHORTCUT_HELP.map((s) => (
            <li key={s.keyLabel} className="flex items-center justify-between gap-2">
              <span className="text-amber-100/85">{s.description}</span>
              <kbd className="rounded border border-amber-500/40 bg-black/50 px-2 py-0.5 font-mono text-xs text-amber-300">{s.keyLabel}</kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
