'use client';
/**
 * Anatomia do cockpit (Manifesto Cap. III 2.1, mobile first; spec 004 FR-012, FR-013 e FR-018): barra de status no
 * topo e barra com os 5 ícones. Tela única (DEC-55): o painel mostra uma tela por vez em qualquer largura; no desktop
 * o mapa fica sempre ao lado. As telas só mudam o que está visível.
 */
import { Backpack, Map as MapIcon, ScrollText, Shield, Sparkles, UserRound, Users, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type Screen = 'map' | 'inventory' | 'skills' | 'journal' | 'account';

/** Classe de um painel do lado do mapa: só a tela atual aparece (celular e desktop). */
export function paneClass(screen: Screen, own: Screen): string {
  return screen === own ? 'flex min-h-0 flex-1 flex-col gap-2' : 'hidden';
}

interface StatusBarProps {
  name: string;
  location: string;
  connected: boolean;
  /** Vida (spec 006 FR-013): curta na barra, com o tempo até encher no título; null em servidor sem vida. */
  health?: { short: string; long: string } | null;
  screen: Screen;
  /** Alterna a tela (Diário, Conta) e volta ao mapa no segundo toque. */
  onToggle(screen: Screen): void;
}

const STATUS_BUTTONS: ReadonlyArray<{ id: Screen; label: string; icon: LucideIcon }> = [
  { id: 'journal', label: 'Diário', icon: ScrollText },
  { id: 'account', label: 'Conta', icon: UserRound },
];

export function StatusBar(props: StatusBarProps) {
  const { name, location, connected, health = null, screen, onToggle } = props;
  return (
    <header className="flex items-center gap-2 border-b bg-card px-3 py-1.5 lg:col-span-2">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold leading-tight">{name}</h1>
        <p className="truncate text-sm text-muted-foreground">{location}</p>
      </div>
      {health ? (
        <span className="shrink-0 text-xs tabular-nums" title={health.long} aria-label={health.long}>
          {health.short}
        </span>
      ) : null}
      <span className={connected ? 'text-xs text-emerald-400' : 'text-xs text-accent'}>{connected ? 'online' : 'reconectando…'}</span>
      {STATUS_BUTTONS.map(({ id, label, icon: Icon }) => (
        <Button key={id} type="button" variant="ghost" size="icon" aria-label={label} title={label} aria-pressed={screen === id} className={screen === id ? 'text-accent' : ''} onClick={() => onToggle(id)}>
          <Icon aria-hidden="true" />
        </Button>
      ))}
    </header>
  );
}

interface NavItem {
  readonly id: Screen | 'clan' | 'social';
  readonly label: string;
  readonly icon: LucideIcon;
}

/** Clã e Social existem no Manifesto, mas não no servidor ainda: aparecem desabilitados ("em breve"). */
const NAV: readonly NavItem[] = [
  { id: 'map', label: 'Mapa', icon: MapIcon },
  { id: 'inventory', label: 'Inventário', icon: Backpack },
  { id: 'skills', label: 'Skills', icon: Sparkles },
  { id: 'clan', label: 'Clã', icon: Shield },
  { id: 'social', label: 'Social', icon: Users },
];

const isScreen = (id: NavItem['id']): id is Screen => id !== 'clan' && id !== 'social';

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
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs disabled:opacity-50 ${current || news ? 'text-accent' : 'text-muted-foreground'} ${news ? 'nav-attention' : ''}`}
          >
            <Icon className="h-5 w-5" aria-hidden />
            <span aria-hidden="true">{label}</span>
            {enabled ? null : <span className="text-[10px] leading-none" aria-hidden="true">em breve</span>}
          </button>
        );
      })}
    </nav>
  );
}
