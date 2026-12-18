'use client';
/**
 * O Tear do Destino (Manifesto V 2.3; spec 078): o Guardião monta a missão em formulário, sem código. Gatilho,
 * condições, objetivos em ordem e recompensas; o servidor confere tudo e devolve a lista de erros.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Catalog, QuestDefData } from '@/lib/game-client/protocol';
import { EMPTY_QUEST, emptyObjective, questDraft, type ConditionDraft, type ObjectiveDraft, type ObjectiveKind, type QuestDraft } from '@/lib/game-client/quest-draft';
import { objectiveText, rewardText } from '@/lib/game-client/quest-view';
import { skillLabel } from '@/lib/game-client/view-model';

export interface QuestsPanelProps {
  catalog: Catalog;
  quests: readonly QuestDefData[] | null;
  load(): Promise<void>;
  onSave(draft: QuestDraft): Promise<boolean>;
}

const SELECT = 'w-full rounded-md border bg-background px-2 py-1.5 text-sm';
type Set<T> = (patch: Partial<T>) => void;
type Option = { readonly value: string; readonly label: string };

function Pick({ label, value, options, onChange }: { label: string; value: string; options: readonly Option[]; onChange(v: string): void }) {
  return (
    <select aria-label={label} className={SELECT} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— escolha —</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-1"><Label>{label}</Label>{children}</div>;
}

function options(catalog: Catalog, quests: readonly QuestDefData[]) {
  return {
    items: catalog.items.map((i) => ({ value: i.id, label: i.name })),
    creatures: (catalog.creatures ?? []).map((c) => ({ value: c.id, label: c.name })),
    merchants: (catalog.economy?.merchants ?? []).map((m) => ({ value: m.id, label: m.name })),
    skills: [...new Set(catalog.resources.map((r) => r.requiredSkillId).concat(['combat', 'defense', 'crafting', 'fishing', 'farming']))].map((s) => ({ value: s, label: skillLabel(s) })),
    quests: quests.map((q) => ({ value: q.id, label: q.title })),
  };
}
type Options = ReturnType<typeof options>;

const KINDS: readonly Option[] = [{ value: 'FETCH', label: 'Obter item (FETCH)' }, { value: 'KILL', label: 'Vencer caçadas (KILL)' }, { value: 'REACH', label: 'Ir a um ponto (REACH)' }, { value: 'TALK', label: 'Falar com Relicário (TALK)' }];

function ObjectiveRow({ o, i, opts, set, move, remove }: { o: ObjectiveDraft; i: number; opts: Options; set: Set<ObjectiveDraft>; move(d: -1 | 1): void; remove(): void }) {
  const ref = o.kind === 'FETCH' ? opts.items : o.kind === 'KILL' ? opts.creatures : opts.merchants;
  return (
    <li aria-label={`Objetivo ${i + 1}`} className="space-y-1.5 rounded border p-2">
      <div className="flex items-center gap-1.5">
        <span className="w-5 text-sm font-bold">{i + 1}.</span>
        <select aria-label="Tipo de objetivo" className={SELECT} value={o.kind} onChange={(e) => set({ ...emptyObjective(e.target.value as ObjectiveKind) })}>
          {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <Button type="button" size="icon" variant="ghost" aria-label="Subir objetivo" onClick={() => move(-1)}><ArrowUp className="h-4 w-4" /></Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Descer objetivo" onClick={() => move(1)}><ArrowDown className="h-4 w-4" /></Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Remover objetivo" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {o.kind === 'REACH' ? <><Input aria-label="q do ponto" value={o.q} onChange={(e) => set({ q: e.target.value })} /><Input aria-label="r do ponto" value={o.r} onChange={(e) => set({ r: e.target.value })} /></> : <div className="col-span-2"><Pick label="Alvo do objetivo" value={o.ref} options={ref} onChange={(v) => set({ ref: v })} /></div>}
        {o.kind === 'TALK' ? null : <Input aria-label={o.kind === 'REACH' ? 'Raio' : 'Quantidade'} value={o.amount} onChange={(e) => set({ amount: e.target.value })} />}
      </div>
      <Input aria-label="Texto do objetivo" placeholder="Texto para o jogador (opcional)" value={o.text} onChange={(e) => set({ text: e.target.value })} />
    </li>
  );
}

function ConditionRow({ c, opts, set, remove }: { c: ConditionDraft; opts: Options; set: Set<ConditionDraft>; remove(): void }) {
  return (
    <li className="flex items-center gap-1.5">
      <select aria-label="Tipo de condição" className={SELECT} value={c.kind} onChange={(e) => set({ kind: e.target.value as ConditionDraft['kind'], ref: '', amount: '' })}>
        <option value="SKILL">Skill mínima</option>
        <option value="QUEST">Missão concluída</option>
      </select>
      <Pick label="Alvo da condição" value={c.ref} options={c.kind === 'SKILL' ? opts.skills : opts.quests} onChange={(v) => set({ ref: v })} />
      {c.kind === 'SKILL' ? <Input aria-label="Pontos mínimos" className="w-24" placeholder="50,0" value={c.amount} onChange={(e) => set({ amount: e.target.value })} /> : null}
      <Button type="button" size="icon" variant="ghost" aria-label="Remover condição" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
    </li>
  );
}

const swap = <T,>(list: readonly T[], i: number, j: number): T[] => {
  const out = [...list];
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
};
const patchAt = <T,>(list: readonly T[], i: number, patch: Partial<T>): T[] => list.map((x, k) => (k === i ? { ...x, ...patch } : x));

function TriggerFields({ d, opts, set }: { d: QuestDraft; opts: Options; set: Set<QuestDraft> }) {
  return (
    <Field label="Gatilho (onde se aceita)">
      <div className="flex gap-1.5">
        <select aria-label="Tipo de gatilho" className={SELECT} value={d.triggerKind} onChange={(e) => set({ triggerKind: e.target.value as 'TALK' | 'AREA' })}>
          <option value="TALK">Falar com Relicário</option>
          <option value="AREA">Entrar numa área</option>
        </select>
        {d.triggerKind === 'TALK' ? <Pick label="Relicário do gatilho" value={d.triggerRef} options={opts.merchants} onChange={(v) => set({ triggerRef: v })} /> : (
          <><Input aria-label="q da área" value={d.triggerQ} onChange={(e) => set({ triggerQ: e.target.value })} /><Input aria-label="r da área" value={d.triggerR} onChange={(e) => set({ triggerR: e.target.value })} /><Input aria-label="Raio da área" value={d.triggerRadius} onChange={(e) => set({ triggerRadius: e.target.value })} /></>
        )}
      </div>
    </Field>
  );
}

function RewardFields({ d, opts, set }: { d: QuestDraft; opts: Options; set: Set<QuestDraft> }) {
  return (
    <Field label="Recompensas (até 1.000 moedas, 5 itens × 100, 5,0 pontos)">
      <div className="grid grid-cols-3 gap-1.5">
        <Input aria-label="Moedas" value={d.coins} onChange={(e) => set({ coins: e.target.value })} />
        <Pick label="Skill da recompensa" value={d.skillId} options={opts.skills} onChange={(v) => set({ skillId: v })} />
        <Input aria-label="Pontos de skill" placeholder="1,0" value={d.skillPoints} onChange={(e) => set({ skillPoints: e.target.value })} />
      </div>
      <ul className="space-y-1">
        {d.items.map((it, i) => (
          <li key={i} className="flex gap-1.5">
            <Pick label="Item da recompensa" value={it.itemId} options={opts.items} onChange={(v) => set({ items: patchAt(d.items, i, { itemId: v }) })} />
            <Input aria-label="Quantidade do item" className="w-20" value={it.quantity} onChange={(e) => set({ items: patchAt(d.items, i, { quantity: e.target.value }) })} />
            <Button type="button" size="icon" variant="ghost" aria-label="Remover item" onClick={() => set({ items: d.items.filter((_, k) => k !== i) })}><Trash2 className="h-4 w-4" /></Button>
          </li>
        ))}
      </ul>
      <Button type="button" size="sm" variant="outline" onClick={() => set({ items: [...d.items, { itemId: '', quantity: '1' }] })}><Plus className="mr-1 h-4 w-4" />Item</Button>
    </Field>
  );
}

function HeadFields({ d, isNew, set }: { d: QuestDraft; isNew: boolean; set: Set<QuestDraft> }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Id"><Input aria-label="Id da missão" disabled={!isNew} value={d.id} onChange={(e) => set({ id: e.target.value })} /></Field>
        <Field label="Título"><Input aria-label="Título" value={d.title} onChange={(e) => set({ title: e.target.value })} /></Field>
      </div>
      <Field label="Abertura (a fala do Relicário)"><textarea aria-label="Abertura" className="min-h-16 w-full rounded-md border bg-background p-2 text-sm" value={d.intro} onChange={(e) => set({ intro: e.target.value })} /></Field>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex items-center gap-1.5"><input type="checkbox" aria-label="Ativa" checked={d.active} onChange={(e) => set({ active: e.target.checked })} />Ativa</label>
        <Field label="Repetir a cada (h)"><Input aria-label="Repetir a cada horas" className="w-24" placeholder="uma vez" value={d.repeatHours} onChange={(e) => set({ repeatHours: e.target.value })} /></Field>
        <Field label="De"><Input aria-label="Disponível de" type="datetime-local" value={d.from} onChange={(e) => set({ from: e.target.value })} /></Field>
        <Field label="Até"><Input aria-label="Disponível até" type="datetime-local" value={d.to} onChange={(e) => set({ to: e.target.value })} /></Field>
      </div>
    </>
  );
}

function QuestForm({ initial, opts, isNew, onSave, onCancel }: { initial: QuestDraft; opts: Options; isNew: boolean; onSave(d: QuestDraft): Promise<boolean>; onCancel(): void }) {
  const [d, setD] = useState<QuestDraft>(initial);
  const set: Set<QuestDraft> = (patch) => setD((prev) => ({ ...prev, ...patch }));
  const objectives = d.objectives;
  return (
    <form aria-label="Missão" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void onSave(d).then((ok) => ok && onCancel()); }}>
      <HeadFields d={d} isNew={isNew} set={set} />
      <TriggerFields d={d} opts={opts} set={set} />
      <Field label="Condições">
        <ul className="space-y-1">{d.conditions.map((c, i) => <ConditionRow key={i} c={c} opts={opts} set={(p) => set({ conditions: patchAt(d.conditions, i, p) })} remove={() => set({ conditions: d.conditions.filter((_, k) => k !== i) })} />)}</ul>
        <Button type="button" size="sm" variant="outline" onClick={() => set({ conditions: [...d.conditions, { kind: 'SKILL', ref: '', amount: '' }] })}><Plus className="mr-1 h-4 w-4" />Condição</Button>
      </Field>
      <Field label="Objetivos (em ordem)">
        <ol className="space-y-1.5">{objectives.map((o, i) => <ObjectiveRow key={i} o={o} i={i} opts={opts} set={(p) => set({ objectives: patchAt(objectives, i, p) })} move={(dir) => set({ objectives: swap(objectives, i, i + dir) })} remove={() => set({ objectives: objectives.filter((_, k) => k !== i) })} />)}</ol>
        <Button type="button" size="sm" variant="outline" onClick={() => set({ objectives: [...objectives, emptyObjective()] })}><Plus className="mr-1 h-4 w-4" />Objetivo</Button>
      </Field>
      <RewardFields d={d} opts={opts} set={set} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit">Gravar missão</Button>
      </div>
    </form>
  );
}

function QuestList({ quests, catalog, onEdit }: { quests: readonly QuestDefData[]; catalog: Catalog; onEdit(q: QuestDefData): void }) {
  if (quests.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma missão ainda.</p>;
  return (
    <ul aria-label="Missões do mundo" className="space-y-1.5">
      {quests.map((q) => (
        <li key={q.id} className="flex items-start gap-2 rounded border p-2 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{q.title} <span className="text-xs text-muted-foreground">{q.id}{q.active ? '' : ' · desativada'}</span></p>
            <p className="text-xs text-muted-foreground">{q.objectives.map((o) => objectiveText(o, catalog)).join(' → ')}</p>
            <p className="text-xs text-muted-foreground">{rewardText(q.rewards, catalog)}</p>
          </div>
          <Button size="sm" variant="outline" aria-label={`Editar ${q.title}`} onClick={() => onEdit(q)}>Editar</Button>
        </li>
      ))}
    </ul>
  );
}

export function QuestsPanel({ catalog, quests, load, onSave }: QuestsPanelProps) {
  const [editing, setEditing] = useState<{ draft: QuestDraft; isNew: boolean } | null>(null);
  // a lista é lida ao abrir a aba
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);
  const opts = options(catalog, quests ?? []);
  if (editing) return <QuestForm key={editing.draft.id || 'nova'} initial={editing.draft} opts={opts} isNew={editing.isNew} onSave={onSave} onCancel={() => setEditing(null)} />;
  return (
    <section aria-label="Construtor de missões" className="space-y-3">
      <div className="flex justify-between gap-2">
        <p className="text-sm text-muted-foreground">Missões com gatilho, condições, objetivos e recompensas, sem código (Manifesto V 2.3).</p>
        <Button size="sm" onClick={() => setEditing({ draft: EMPTY_QUEST, isNew: true })}><Plus className="mr-1 h-4 w-4" />Nova missão</Button>
      </div>
      {quests === null ? <p className="text-sm text-muted-foreground">Carregando…</p> : <QuestList quests={quests} catalog={catalog} onEdit={(q) => setEditing({ draft: questDraft(q), isNew: false })} />}
    </section>
  );
}
