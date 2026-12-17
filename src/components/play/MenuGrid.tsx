'use client';
/**
 * Menu de ícones do clique direito (spec 074 FR-004): cada ação é um quadro com desenho e nome curto; o resto (custo,
 * tempo, motivo do bloqueio) aparece numa linha só, embaixo, ao passar o mouse ou tocar.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ERROR_MESSAGES } from '@/lib/game-client/view-model';
import { ItemIcon } from './ItemIcon';

/** O que o quadro mostra de uma ação: `label` é o nome completo ("Coletar Madeira"); o quadro mostra só o alvo. */
export interface CommandAction {
  readonly label: string;
  readonly target: string;
  readonly enabled: boolean;
  /** Motivo do bloqueio; o de ocupado aparece uma vez só, no topo do menu (spec 007 FR-003). */
  readonly hint?: string;
}

interface Info {
  readonly label: string;
  readonly notes: string;
}

const InfoContext = createContext<(info: Info | null) => void>(() => undefined);

interface CommandProps {
  action: CommandAction;
  icon: LucideIcon;
  /** Desenho do item, no lugar do ícone. */
  itemId?: string | undefined;
  /** "1,5 s", "3 Madeira · 8,0 s". */
  notes?: readonly (string | null | undefined)[];
  pressed?: boolean;
  onRun(): void;
}

const present = (texts: readonly (string | null | undefined)[]): string[] => texts.filter((t): t is string => Boolean(t));

export function Command(props: CommandProps) {
  const { action, icon: Icon, itemId, notes = [], pressed, onRun } = props;
  const { label, target, enabled, hint } = action;
  const show = useContext(InfoContext);
  const facts = present([...notes, hint === ERROR_MESSAGES.BUSY ? null : hint]);
  const tell = () => show({ label, notes: facts.join(' · ') });
  return (
    // o quadro, e não o botão, ouve o ponteiro: botão desabilitado não avisa por que não dá
    <div className="w-[62px]" onPointerEnter={tell} onPointerDown={tell} onPointerLeave={() => show(null)} onFocus={tell}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        disabled={!enabled}
        onClick={onRun}
        className={`flex h-[62px] w-full flex-col items-center justify-center gap-1 rounded border bg-[#17110c] p-1 hover:border-amber-400 hover:bg-amber-500/15 disabled:pointer-events-none disabled:opacity-40 ${pressed ? 'border-amber-400' : 'border-amber-900/60'}`}
      >
        {itemId ? <ItemIcon itemId={itemId} className="h-7 w-7" /> : <Icon className="h-6 w-6 text-amber-100" aria-hidden="true" />}
        <span className="line-clamp-2 w-full break-words text-center text-[10px] leading-[1.05] text-muted-foreground">{target}</span>
        {notes.length > 0 ? <span className="sr-only">{present(notes).map((n) => <span key={n}>{n}</span>)}</span> : null}
      </button>
      {hint && hint !== ERROR_MESSAGES.BUSY ? <p className="sr-only">{hint}</p> : null}
    </div>
  );
}

/** Ações do mesmo verbo, lado a lado; o título é pequeno e some quando o menu é curto. */
export function Group({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="max-w-full">
      <h3 className="px-1 pb-0.5 pt-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{title}</h3>
      {note}
      <div className="flex flex-wrap gap-1 px-1">{children}</div>
    </div>
  );
}

/** Moldura do menu: os quadros e, embaixo, a linha que explica o que está sob o ponteiro. */
export function MenuInfo({ children, idle }: { children: ReactNode; idle: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  return (
    <InfoContext.Provider value={setInfo}>
      {/* grupos lado a lado: o menu fica curto (spec 074 FR-004) */}
      <div className="flex flex-wrap items-start gap-x-2">{children}</div>
      <div aria-hidden="true" data-testid="menu-info" className="mt-1.5 min-h-[2.4rem] border-t px-1 pt-1 text-[11px] leading-tight text-muted-foreground">
        {info ? <><span className="text-foreground">{info.label}</span>{info.notes ? <span className="block">{info.notes}</span> : null}</> : idle}
      </div>
    </InfoContext.Provider>
  );
}
