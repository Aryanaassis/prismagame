'use client';
/** Os dados de um item (spec 075 FR-004): a ficha fixa, com os botões, e a dica que segue o ponteiro sobre a grade. */
import { useCallback, useState, type MouseEvent, type ReactNode } from 'react';
import { itemFacts, itemName } from '@/lib/game-client/inventory-view';
import type { GridItem } from '@/lib/game-client/item-grid';
import type { Catalog } from '@/lib/game-client/protocol';

const QUALITY_TEXT: Readonly<Record<string, string>> = { COMMON: 'text-foreground', EXCELLENT: 'text-sky-300', MASTERWORK: 'text-amber-300' };

function Facts({ item, catalog }: { item: GridItem; catalog: Catalog | null }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
      {itemFacts(item, catalog).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** O item escolhido, com o que dá para fazer com ele: é por aqui que se joga no toque, sem arrastar nem clique direito. */
export function ItemDetail({ item, catalog, children }: { item: GridItem; catalog: Catalog | null; children?: ReactNode }) {
  return (
    <section aria-label="Detalhes do item" className="shrink-0 space-y-1.5 border-t pt-2">
      <h3 className={`font-headline text-base font-bold leading-none tracking-wide ${QUALITY_TEXT[item.quality] ?? ''}`}>{itemName(item.itemId, catalog)}</h3>
      <Facts item={item} catalog={catalog} />
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </section>
  );
}

interface Tip {
  readonly item: GridItem;
  readonly x: number;
  readonly y: number;
}

const TIP = { width: 230, height: 170 };

/** A dica sob o mouse: mostra a ficha sem clique; no toque, quem faz isso é a ficha fixa. */
export function useItemTip(): { tip: Tip | null; hover(item: GridItem | null, e?: MouseEvent): void } {
  const [tip, setTip] = useState<Tip | null>(null);
  const hover = useCallback((item: GridItem | null, e?: MouseEvent) => {
    if (!item || !e || window.matchMedia?.('(hover: none)').matches) return setTip(null);
    const box = e.currentTarget.getBoundingClientRect();
    const right = box.right + 8 + TIP.width <= window.innerWidth;
    setTip({ item, x: right ? box.right + 8 : Math.max(4, box.left - 8 - TIP.width), y: Math.max(4, Math.min(box.top, window.innerHeight - TIP.height)) });
  }, []);
  return { tip, hover };
}

export function ItemTip({ tip, catalog, hint }: { tip: Tip | null; catalog: Catalog | null; hint?: ((item: GridItem) => string | null) | undefined }) {
  if (!tip) return null;
  const more = hint?.(tip.item);
  return (
    <div aria-hidden="true" data-testid="item-tip" style={{ left: tip.x, top: tip.y, width: TIP.width }} className="pointer-events-none fixed z-[65] space-y-1 rounded border border-amber-500/50 bg-[#0f0b08]/95 p-2 shadow-xl">
      <p className={`font-headline text-sm font-bold leading-tight ${QUALITY_TEXT[tip.item.quality] ?? ''}`}>{itemName(tip.item.itemId, catalog)}</p>
      <Facts item={tip.item} catalog={catalog} />
      {more ? <p className="border-t border-amber-900/60 pt-1 text-[11px] text-amber-200/70">{more}</p> : null}
    </div>
  );
}
