'use client';
/** Magia da caçada (spec 060 FR-004): qual conjurar, com que contramedida, e o preço, junto das criaturas. */
import { useEffect, useState } from 'react';
import { ItemIcon } from './ItemIcon';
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
      </div>
      {spell ? <Mitigations mitigations={magic.mitigations} chosen={mitigation?.itemId ?? null} onChoose={(id) => onCast({ spellId: spell.id, ...(id ? { mitigationItemId: id } : {}) })} /> : null}
      {spell ? <p className="text-xs text-red-300/90">{spellPriceText(spell, mitigation, magic.mana)}</p> : null}
    </div>
  );
}

/** A contramedida escolhida pelo desenho (spec 075); tocar de novo tira. */
function Mitigations({ mitigations, chosen, onChoose }: { mitigations: readonly { readonly itemId: string; readonly name: string; readonly quantity: number }[]; chosen: string | null; onChoose(itemId: string | null): void }) {
  return (
    <div role="group" aria-label="Contramedida" className="flex flex-wrap gap-1">
      {mitigations.map((m) => (
        <button key={m.itemId} type="button" aria-label={`${m.name} (${m.quantity})`} aria-pressed={chosen === m.itemId} disabled={m.quantity < 1} onClick={() => onChoose(chosen === m.itemId ? null : m.itemId)}
          className={`relative h-9 w-9 rounded-sm bg-[#17110c] p-0.5 ring-1 ring-inset disabled:opacity-30 ${chosen === m.itemId ? 'ring-2 ring-amber-300' : 'ring-amber-900/60'}`}>
          <ItemIcon itemId={m.itemId} className="h-full w-full" />
          <span aria-hidden="true" className="absolute bottom-0 right-0.5 text-[10px] font-bold text-amber-50 [text-shadow:0_0_3px_#000]">{m.quantity}</span>
        </button>
      ))}
    </div>
  );
}
