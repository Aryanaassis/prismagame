'use client';
/**
 * Anatomia do cockpit (Manifesto Cap. III 2.1, mobile first; spec 004 FR-012 e FR-013): barra de status no topo e
 * barra inferior com os 5 ícones. No celular, uma tela por vez; no desktop (lg), tudo lado a lado, sem funções
 * exclusivas: as telas só mudam o que está visível.
 */
import { Backpack, Map as MapIcon, Shield, Sparkles, UserRound, Users, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type Screen = 'map' | 'inventory' | 'skills' | 'account';

/** Classe de um painel: visível na tela atual do celular e sempre no desktop. */
export function paneClass(screen: Screen, own: Screen, desktop = 'lg:block'): string {
  return `${screen === own ? '' : 'hidden '}${desktop}`;
}

interface StatusBarProps {
  name: string;
  location: string;
  connected: boolean;
  screen: Screen;
  onAccount(): void;
}

export function StatusBar({ name, location, connected, screen, onAccount }: StatusBarProps) {
  return (
    <header className="flex items-center gap-3 border-b bg-card px-4 py-2">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold leading-tight">{name}</h1>
        <p className="truncate text-sm text-muted-foreground">{location}</p>
      </div>
      <span className={connected ? 'text-xs text-emerald-400' : 'text-xs text-accent'}>{connected ? 'online' : 'reconectando…'}</span>
      <Button type="button" variant="ghost" size="icon" className="lg:hidden" aria-label="Conta" aria-pressed={screen === 'account'} onClick={onAccount}>
        <UserRound aria-hidden="true" />
      </Button>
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

export function BottomNav({ screen, onChange }: { screen: Screen; onChange(screen: Screen): void }) {
  return (
    <nav aria-label="Telas do jogo" className="grid grid-cols-5 border-t bg-card lg:hidden">
      {NAV.map(({ id, label, icon: Icon }) => {
        const enabled = isScreen(id);
        const current = enabled && screen === id;
        return (
          <button
            key={id}
            type="button"
            disabled={!enabled}
            aria-current={current ? 'page' : undefined}
            aria-label={enabled ? label : `${label} (em breve)`}
            onClick={() => enabled && onChange(id)}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs disabled:opacity-50 ${current ? 'text-accent' : 'text-muted-foreground'}`}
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
