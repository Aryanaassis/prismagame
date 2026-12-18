'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Onde o clique aconteceu (coordenadas da janela). */
export interface MenuPoint {
  readonly x: number;
  readonly y: number;
}

export interface FloatingMenuItem {
  readonly key: string;
  readonly label: string;
  readonly hint?: string;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  onSelect(): void;
}

const GAP = 8;

/** Encaixa a caixa na janela: abre à direita e abaixo do clique; vira para o outro lado se não couber. */
export function placeMenu(at: MenuPoint, size: { width: number; height: number }, view: { width: number; height: number }): MenuPoint {
  // à direita do clique; sem espaço, à esquerda; sem espaço nos dois lados, encostado na borda (spec 080 FR-002)
  const right = at.x + GAP;
  const left = at.x - GAP - size.width;
  const x = right + size.width <= view.width - GAP ? right : left >= GAP ? left : Math.max(GAP, view.width - GAP - size.width);
  const y = Math.max(GAP, Math.min(at.y, view.height - GAP - size.height));
  return { x, y };
}

/**
 * Painel flutuante junto do mouse (direção do PO, 2026-12-10): no PC, as ações abrem perto do ponto do clique, não num
 * painel fixo. Fica encaixado na janela e fecha com Esc ou com um clique fora. Sem biblioteca: uma caixa fixa.
 */
export function FloatingPanel({ at, label, role = 'dialog', onClose, className = '', children }: { at: MenuPoint; label: string; role?: 'dialog' | 'menu'; onClose(): void; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<MenuPoint>({ x: at.x + GAP, y: at.y });
  // a posição é refeita a cada mudança de tamanho (outra categoria, o seletor de formato): nada fica fora da janela
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const place = () => setPos(placeMenu(at, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(place);
    watch.observe(el);
    window.addEventListener('resize', place);
    return () => { watch.disconnect(); window.removeEventListener('resize', place); };
  }, [at]);
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [onClose]);
  return (
    <div ref={box} role={role} aria-label={label} style={{ left: pos.x, top: pos.y, maxHeight: `calc(100vh - ${2 * GAP}px)` }} className={`fixed z-50 overflow-y-auto rounded-md border-2 border-accent/60 bg-card text-sm shadow-xl shadow-black/40 ${className}`}>
      {children}
    </div>
  );
}

/** Menu contextual: o painel flutuante com um título e uma linha por ação; escolher fecha. */
export function FloatingMenu({ at, title, items, onClose, children }: { at: MenuPoint; title: string; items: readonly FloatingMenuItem[]; onClose(): void; children?: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, []);
  return (
    <FloatingPanel at={at} label={title} role="menu" onClose={onClose} className="min-w-44 max-w-72 overflow-hidden">
      <p className="truncate border-b border-accent/40 bg-accent/15 px-3 py-1.5 font-headline text-xs font-bold uppercase tracking-[0.12em] text-accent">{title}</p>
      {children}
      <ul ref={list} className="py-1">
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                onClose();
                item.onSelect();
              }}
              className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left hover:bg-accent/20 focus:bg-accent/20 focus:outline-none disabled:opacity-40 ${item.danger ? 'text-destructive' : ''}`}
            >
              <span>{item.label}</span>
              {item.hint ? <span className="text-xs text-muted-foreground">{item.hint}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </FloatingPanel>
  );
}
