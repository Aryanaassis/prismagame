'use client';
/**
 * Anatomia do cockpit (Manifesto Cap. III 2.1, mobile first; spec 004 FR-012, FR-013 e FR-018): barra de status no
 * topo e barra com os 5 ícones. Tela única (DEC-55): o painel mostra uma tela por vez em qualquer largura; no desktop
 * o mapa fica sempre ao lado. As telas só mudam o que está visível.
 */
import { Backpack, Map as MapIcon, ScrollText, Shield, Sparkles, UserRound, Users, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { HealthText } from '@/lib/game-client/hunt-view';

export type Screen = 'map' | 'inventory' | 'skills' | 'clan' | 'journal' | 'account';

/** Classe de um painel do lado do mapa: só a tela atual aparece (celular e desktop). */
export function paneClass(screen: Screen, own: Screen): string {
  return screen === own ? 'flex min-h-0 flex-1 flex-col gap-2' : 'hidden';
}

interface StatusBarProps {
  name: string;
  location: string;
  connected: boolean;
  /** Vida (spec 006 FR-013; barra fina na spec 007 FR-005), com o tempo até encher no nome; null em servidor sem vida. */
  health?: HealthText | null;
  /** Saldo de moedas (spec 020); ausente em servidor sem moeda. */
  coins?: number | null | undefined;
  /** Andamento da ação atual em [0, 1] (spec 007 FR-004): faixa âmbar na base da barra; null sem ação. */
  progress?: number | null;
  screen: Screen;
  /** Alterna a tela (Diário, Conta) e volta ao mapa no segundo toque. */
  onToggle(screen: Screen): void;
}

const STATUS_BUTTONS: ReadonlyArray<{ id: Screen; label: string; icon: LucideIcon }> = [
  { id: 'journal', label: 'Diário', icon: ScrollText },
  { id: 'account', label: 'Conta', icon: UserRound },
];

/** Losango âmbar no meio da borda de cima de um painel: o ornamento do tom rpgístico (spec 007 FR-008). */
export function Ornament() {
  return <span aria-hidden="true" className="absolute -top-[5px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border border-accent/60 bg-card" />;
}

/** Vida como barra fina vermelha (Cap. III 2.1: "barras finas e claras de Vida"), com o número ao lado do rótulo. */
function HealthBar({ health }: { health: HealthText }) {
  const percent = Math.round((health.current / health.max) * 100);
  return (
    <div role="meter" aria-label={health.long} title={health.long} aria-valuemin={0} aria-valuemax={health.max} aria-valuenow={health.current} className="w-24 shrink-0 space-y-0.5 sm:w-28">
      <div className="flex justify-between text-[11px] leading-none tracking-wider text-muted-foreground">
        <span aria-hidden="true">VIDA</span>
        <span className="tabular-nums text-foreground">{`${health.current}/${health.max}`}</span>
      </div>
      <div className="h-1 rounded-full bg-muted">
        <div className="h-1 rounded-full bg-red-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Moedas (spec 020): rótulo pequeno e o número, no estilo da vida. */
function Purse({ coins }: { coins: number }) {
  return (
    <div aria-label={`${coins} moedas`} title={`${coins} moedas`} className="shrink-0 space-y-0.5 text-right">
      <div aria-hidden="true" className="text-[11px] leading-none tracking-wider text-muted-foreground">MOEDAS</div>
      <div aria-hidden="true" className="text-sm leading-none tabular-nums text-accent">{coins}</div>
    </div>
  );
}

/** Online: só um ponto verde (o texto fica para o leitor de tela). Reconectando: o aviso por extenso. */
function Connection({ connected }: { connected: boolean }) {
  if (!connected) return <span className="text-xs text-accent">reconectando…</span>;
  return (
    <span className="mx-1 h-2 w-2 shrink-0 rounded-full bg-emerald-400" title="online">
      <span className="sr-only">online</span>
    </span>
  );
}

export function StatusBar(props: StatusBarProps) {
  const { name, location, connected, health = null, coins = null, progress = null, screen, onToggle } = props;
  return (
    <header className="relative flex items-center gap-2 border-b bg-card py-1 pl-3 pr-1 lg:col-span-2">
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-headline text-base font-bold leading-tight tracking-wide">{name}</h1>
        <p className="truncate text-xs text-muted-foreground">{location}</p>
      </div>
      {coins === null || coins === undefined ? null : <Purse coins={coins} />}
      {health ? <HealthBar health={health} /> : null}
      <Connection connected={connected} />
      {STATUS_BUTTONS.map(({ id, label, icon: Icon }) => (
        <Button key={id} type="button" variant="ghost" size="icon" aria-label={label} title={label} aria-pressed={screen === id} className={screen === id ? 'text-accent' : ''} onClick={() => onToggle(id)}>
          <Icon aria-hidden="true" />
        </Button>
      ))}
      {progress === null ? null : <div data-testid="job-strip" aria-hidden="true" className="absolute bottom-[-1px] left-0 h-0.5 bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />}
    </header>
  );
}

interface NavItem {
  readonly id: Screen | 'social';
  readonly label: string;
  readonly icon: LucideIcon;
}

/** Social existe no Manifesto, mas não no servidor ainda: aparece desabilitado ("em breve"). O Clã chegou na spec 021. */
const NAV: readonly NavItem[] = [
  { id: 'map', label: 'Mapa', icon: MapIcon },
  { id: 'inventory', label: 'Inventário', icon: Backpack },
  { id: 'skills', label: 'Skills', icon: Sparkles },
  { id: 'clan', label: 'Clã', icon: Shield },
  { id: 'social', label: 'Social', icon: Users },
];

const isScreen = (id: NavItem['id']): id is Screen => id !== 'social';

/** Ícones que piscam uma vez na Jornada Inaugural (FR-016). */
type Attention = Partial<Readonly<Record<Screen, boolean>>>;

export function BottomNav({ screen, onChange, attention = {} }: { screen: Screen; onChange(screen: Screen): void; attention?: Attention }) {
  return (
    <nav aria-label="Telas do jogo" className="grid grid-cols-5 border-t bg-card lg:col-start-2 lg:row-start-3 lg:border-l">
      {NAV.map(({ id, label, icon: Icon }) => {
        const enabled = isScreen(id);
        const current = enabled && screen === id;
        const news = enabled && attention[id] === true;
        return (
          <button
            key={id}
            type="button"
            disabled={!enabled}
            aria-current={current ? 'page' : undefined}
            aria-label={enabled ? `${label}${news ? ' (novidade)' : ''}` : `${label} (em breve)`}
            data-attention={news ? 'true' : undefined}
            onClick={() => enabled && onChange(id)}
            title={enabled ? undefined : `${label} (em breve)`}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] uppercase tracking-wider disabled:opacity-40 ${current || news ? 'text-accent' : 'text-muted-foreground'} ${news ? 'nav-attention' : ''}`}
          >
            <Icon className="h-5 w-5" aria-hidden />
            <span aria-hidden="true">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
