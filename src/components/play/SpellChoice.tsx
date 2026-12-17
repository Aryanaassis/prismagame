'use client';
/** Magia da caçada (spec 060 FR-004): qual conjurar, com que contramedida, e o preço, junto das criaturas. */
import { useEffect, useState } from 'react';
import type { HuntCast, MagicScreenData } from '@/lib/game-client/protocol';
import { type SpellRow, spellPriceText } from '@/lib/game-client/magic-view';

const selectClass = 'h-7 min-w-0 flex-1 rounded-md border bg-background px-1.5 text-xs';

export function SpellChoice({ load, cast, onCast }: { load(): Promise<MagicScreenData | null>; cast: HuntCast | null; onCast(cast: HuntCast | null): void }) {
  const [magic, setMagic] = useState<MagicScreenData | null>(null);
  useEffect(() => {
    let live = true;
    void load().then((m) => { if (live) setMagic(m); });
    return () => { live = false; };
    // uma leitura por abertura do menu: a sessão recria `load` a cada renderização
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const learned: readonly SpellRow[] = magic?.spells.filter((s) => s.learned) ?? [];
  if (!magic || learned.length === 0) return null;
  const spell = learned.find((s) => s.id === cast?.spellId) ?? null;
  const mitigation = magic.mitigations.find((m) => m.itemId === cast?.mitigationItemId) ?? null;
  return (
    <div className="space-y-1 px-1.5 pb-1">
      <div className="flex gap-1">
        <select aria-label="Magia da caçada" value={spell?.id ?? ''} onChange={(e) => onCast(e.target.value ? { spellId: e.target.value } : null)} className={selectClass}>
          <option value="">Sem magia</option>
          {learned.map((s) => <option key={s.id} value={s.id} disabled={(s.fragmentsHave ?? 0) < 1}>{`${s.name} (${s.fragmentsHave ?? 0} frag.)`}</option>)}
        </select>
        {spell ? (
          <select aria-label="Contramedida" value={mitigation?.itemId ?? ''} onChange={(e) => onCast({ spellId: spell.id, ...(e.target.value ? { mitigationItemId: e.target.value } : {}) })} className={selectClass}>
            <option value="">Sem contramedida</option>
            {magic.mitigations.map((m) => <option key={m.itemId} value={m.itemId} disabled={m.quantity < 1}>{`${m.name} (${m.quantity})`}</option>)}
          </select>
        ) : null}
      </div>
      {spell ? <p className="text-xs text-red-300/90">{spellPriceText(spell, mitigation, magic.mana)}</p> : null}
    </div>
  );
}
