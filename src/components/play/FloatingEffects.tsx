'use client';
/** Camada de efeitos visuais flutuantes (VFX) sobre o mapa, acionada pelos eventos do servidor (spec 039 FR-003). */
import { useEffect, useRef, useState } from 'react';
import type { Catalog, GameEvent } from '@/lib/game-client/protocol';
import { vfxForEvent, type VfxPopup, type VfxTone } from '@/lib/game-client/vfx';

const TONE_CLASS: Readonly<Record<VfxTone, string>> = {
  gain: 'border-emerald-400/50 bg-emerald-950/90 text-emerald-200',
  craft: 'border-amber-400/60 bg-amber-950/90 text-amber-200',
  combat: 'border-red-400/60 bg-red-950/90 text-red-200',
  coin: 'border-yellow-400/60 bg-yellow-950/90 text-yellow-200',
  skill: 'border-sky-400/60 bg-sky-950/90 text-sky-200',
};

const LIFETIME_MS = 1_700;

export function FloatingEffects({ events, catalog }: { events: readonly GameEvent[]; catalog: Catalog | null }) {
  const [popups, setPopups] = useState<readonly VfxPopup[]>([]);
  const seen = useRef<number>(events[0]?.eventId ?? 0);

  useEffect(() => {
    const fresh = events.filter((e) => e.eventId > seen.current);
    if (fresh.length === 0) return;
    seen.current = Math.max(seen.current, ...fresh.map((e) => e.eventId));
    const added = fresh.flatMap((e) => vfxForEvent(e, catalog));
    if (added.length === 0) return;
    setPopups((cur) => [...cur, ...added].slice(-8));
    const keys = new Set(added.map((a) => a.key));
    const timer = setTimeout(() => setPopups((cur) => cur.filter((p) => !keys.has(p.key))), LIFETIME_MS);
    return () => clearTimeout(timer);
  }, [events, catalog]);

  if (popups.length === 0) return null;
  return (
    <div aria-hidden="true" data-testid="floating-vfx" className="pointer-events-none fixed left-1/2 top-[42%] z-30 flex flex-col items-center gap-1">
      {popups.map((p) => (
        <span key={p.key} className={`vfx-float rounded-full border px-3 py-0.5 text-xs font-semibold shadow-lg backdrop-blur-sm ${TONE_CLASS[p.tone]}`}>
          {p.text}
        </span>
      ))}
    </div>
  );
}
