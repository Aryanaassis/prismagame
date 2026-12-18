'use client';
/**
 * O Editor de Diálogo do Tear do Destino (Manifesto V 2.3; spec 082): a conversa do Relicário em árvore. Cada fala
 * aparece recuada sob a resposta que leva até ela; cada resposta escolhe a fala seguinte (ou encerra), o teste de
 * skill com a fala de falha e o evento (começar missão, dar item). O servidor confere tudo e devolve os erros.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { CornerDownRight, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EMPTY_DIALOG, freshNodeId, treeOrder, type TreeRow } from '@/lib/game-client/dialog-tree';
import type { Catalog, DialogDefData, DialogNodeData, DialogOptionData, QuestDefData } from '@/lib/game-client/protocol';
import { skillLabel } from '@/lib/game-client/view-model';

export interface DialogsPanelProps {
  catalog: Catalog;
  dialogs: readonly DialogDefData[] | null;
  quests: readonly QuestDefData[] | null;
  load(): Promise<void>;
  loadQuests(): Promise<void>;
  onSave(def: DialogDefData): Promise<boolean>;
}

const SELECT = 'rounded-md border bg-background px-2 py-1 text-sm';
type Opt = { readonly value: string; readonly label: string };
const END = '';

function Pick({ label, value, options, onChange, empty = '— escolha —' }: { label: string; value: string; options: readonly Opt[]; onChange(v: string): void; empty?: string }) {
  return (
    <select aria-label={label} className={SELECT} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-1"><Label>{label}</Label>{children}</div>;
}

interface Refs {
  readonly nodes: readonly Opt[];
  readonly skills: readonly Opt[];
  readonly items: readonly Opt[];
  readonly quests: readonly Opt[];
}

const points = (stored: number) => (stored / 10).toString().replace('.', ',');
const stored = (text: string) => Math.round(Number(text.replace(',', '.')) * 10) || 0;

/** O evento da resposta: nenhum, começar missão ou dar item. */
function ActionFields({ o, refs, set }: { o: DialogOptionData; refs: Refs; set(patch: Partial<DialogOptionData>): void }) {
  const kind = o.action?.kind ?? '';
  const quest = o.action?.kind === 'START_QUEST' ? o.action : null;
  const gift = o.action?.kind === 'GIVE_ITEM' ? o.action : null;
  const change = (k: string) => set({ action: k === 'START_QUEST' ? { kind: 'START_QUEST', questId: '' } : k === 'GIVE_ITEM' ? { kind: 'GIVE_ITEM', itemId: '', quantity: 1 } : undefined });
  const setQuest = (questId: string) => set({ action: { kind: 'START_QUEST', questId } });
  const setGift = (itemId: string, quantity: number) => set({ action: { kind: 'GIVE_ITEM', itemId, quantity } });
  return (
    <span className="flex flex-wrap items-center gap-1">
      <select aria-label="Evento" className={SELECT} value={kind} onChange={(e) => change(e.target.value)}>
        <option value="">sem evento</option>
        <option value="START_QUEST">começar missão</option>
        <option value="GIVE_ITEM">dar item (1 vez)</option>
      </select>
      {quest ? <Pick label="Missão do evento" value={quest.questId} options={refs.quests} onChange={setQuest} /> : null}
      {gift ? <Pick label="Item do presente" value={gift.itemId} options={refs.items} onChange={(itemId) => setGift(itemId, gift.quantity)} /> : null}
      {gift ? <Input aria-label="Quantidade do presente" className="w-16" value={gift.quantity} onChange={(e) => setGift(gift.itemId, Number(e.target.value) || 0)} /> : null}
    </span>
  );
}

/** O teste de skill da resposta e para onde vai quem não passa. */
function CheckFields({ o, refs, set }: { o: DialogOptionData; refs: Refs; set(patch: Partial<DialogOptionData>): void }) {
  if (!o.check) return <Button type="button" size="sm" variant="ghost" onClick={() => set({ check: { skillId: '', min: 0 } })}>+ teste de skill</Button>;
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Pick label="Skill do teste" value={o.check.skillId} options={refs.skills} onChange={(skillId) => set({ check: { skillId, min: o.check?.min ?? 0 } })} />
      <Input aria-label="Pontos do teste" className="w-16" value={points(o.check.min)} onChange={(e) => set({ check: { skillId: o.check?.skillId ?? '', min: stored(e.target.value) } })} />
      <Pick label="Se falhar" value={o.failNext ?? END} options={refs.nodes} empty="se falhar: não deixa escolher" onChange={(v) => set({ failNext: v || undefined })} />
      <Button type="button" size="icon" variant="ghost" aria-label="Tirar o teste" onClick={() => set({ check: undefined, failNext: undefined })}><Trash2 className="h-3.5 w-3.5" /></Button>
    </span>
  );
}

function OptionRow({ o, i, refs, set, remove, add }: { o: DialogOptionData; i: number; refs: Refs; set(patch: Partial<DialogOptionData>): void; remove(): void; add(): void }) {
  return (
    <li aria-label={`Resposta ${i + 1}`} className="space-y-1 rounded border border-dashed p-1.5">
      <div className="flex items-center gap-1">
        <CornerDownRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <Input aria-label="Texto da resposta" value={o.text} onChange={(e) => set({ text: e.target.value })} />
        <Pick label="Leva a" value={o.next ?? END} options={refs.nodes} empty="— encerra —" onChange={(v) => set({ next: v || undefined })} />
        <Button type="button" size="sm" variant="ghost" aria-label="Nova fala depois desta resposta" onClick={add}>+ fala</Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Remover resposta" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
      </div>
      <div className="flex flex-wrap gap-2 pl-5"><CheckFields o={o} refs={refs} set={set} /><ActionFields o={o} refs={refs} set={set} /></div>
    </li>
  );
}

type Edit = (fn: (d: DialogDefData) => DialogDefData) => void;

const mapNode = (d: DialogDefData, id: string, fn: (n: DialogNodeData) => DialogNodeData): DialogDefData => ({ ...d, nodes: d.nodes.map((n) => (n.id === id ? fn(n) : n)) });
const clean = (o: DialogOptionData): DialogOptionData => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as unknown as DialogOptionData;

/** Uma fala nova, já ligada à resposta `i` da fala `from`. */
function linkNew(d: DialogDefData, from: string, i: number): DialogDefData {
  const id = freshNodeId(d.nodes);
  const point = (o: DialogOptionData, k: number) => (k === i ? { ...o, next: id } : o);
  const linked = mapNode(d, from, (n) => ({ ...n, options: n.options.map(point) }));
  return { ...linked, nodes: [...linked.nodes, { id, text: '', options: [{ text: 'Até logo.' }] }] };
}

/** As mudanças de uma fala: texto, respostas e a fala nova ligada à resposta. */
function nodeEdits(node: DialogNodeData, edit: Edit) {
  const on = (fn: (n: DialogNodeData) => DialogNodeData) => edit((d) => mapNode(d, node.id, fn));
  return {
    text: (text: string) => on((n) => ({ ...n, text })),
    option: (i: number, patch: Partial<DialogOptionData>) => on((n) => ({ ...n, options: n.options.map((o, k) => (k === i ? clean({ ...o, ...patch }) : o)) })),
    removeOption: (i: number) => on((n) => ({ ...n, options: n.options.filter((_, k) => k !== i) })),
    addOption: () => on((n) => ({ ...n, options: [...n.options, { text: '' }] })),
    remove: () => edit((d) => ({ ...d, nodes: d.nodes.filter((n) => n.id !== node.id) })),
    addAfter: (i: number) => edit((d) => linkNew(d, node.id, i)),
  };
}

function NodeCard({ row, isRoot, refs, edit }: { row: TreeRow; isRoot: boolean; refs: Refs; edit: Edit }) {
  const { node, depth, loose } = row;
  const on = nodeEdits(node, edit);
  const indent = { marginLeft: Math.min(depth, 8) * 20 };
  const answers = node.options.map((o, i) => <OptionRow key={i} o={o} i={i} refs={refs} set={(p) => on.option(i, p)} remove={() => on.removeOption(i)} add={() => on.addAfter(i)} />);
  const tag = (isRoot ? 'Início · ' : '') + node.id + (loose ? ' · solta: nenhuma resposta leva até aqui' : '');
  return (
    <li aria-label={'Fala ' + node.id} style={indent} className={loose ? 'space-y-1.5 rounded border border-red-500/60 p-2' : 'space-y-1.5 rounded border border-amber-800/50 p-2'}>
      <p className="text-xs text-muted-foreground">{tag}</p>
      <textarea aria-label={'Texto da fala ' + node.id} className="min-h-14 w-full rounded-md border bg-background p-2 text-sm" value={node.text} onChange={(e) => on.text(e.target.value)} />
      <ul className="space-y-1">{answers}</ul>
      <div className="flex gap-1">
        <Button type="button" size="sm" variant="outline" onClick={on.addOption}><Plus className="mr-1 h-3.5 w-3.5" />Resposta</Button>
        {isRoot ? null : <Button type="button" size="sm" variant="ghost" onClick={on.remove}>Apagar fala</Button>}
      </div>
    </li>
  );
}

function HeadFields({ d, isNew, merchants, edit }: { d: DialogDefData; isNew: boolean; merchants: readonly Opt[]; edit: Edit }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Field label="Id"><Input aria-label="Id da conversa" disabled={!isNew} value={d.id} onChange={(e) => edit((x) => ({ ...x, id: e.target.value }))} /></Field>
      <Field label="Título"><Input aria-label="Título da conversa" value={d.title} onChange={(e) => edit((x) => ({ ...x, title: e.target.value }))} /></Field>
      <Field label="Quem fala"><Pick label="Relicário que fala" value={d.merchantId} options={merchants} onChange={(merchantId) => edit((x) => ({ ...x, merchantId }))} /></Field>
      <label className="flex items-end gap-1.5 pb-2 text-sm"><input type="checkbox" aria-label="Conversa ativa" checked={d.active} onChange={(e) => edit((x) => ({ ...x, active: e.target.checked }))} />Ativa</label>
    </div>
  );
}

function DialogForm({ initial, isNew, catalog, quests, onSave, onCancel }: { initial: DialogDefData; isNew: boolean; catalog: Catalog; quests: readonly QuestDefData[]; onSave(d: DialogDefData): Promise<boolean>; onCancel(): void }) {
  const [d, setD] = useState<DialogDefData>(initial);
  const edit: Edit = (fn) => setD((prev) => fn(prev));
  const refs: Refs = {
    nodes: d.nodes.map((n) => ({ value: n.id, label: `${n.id}: ${n.text.slice(0, 30) || '(sem texto)'}` })),
    skills: ['woodcutting', 'mining', 'foraging', 'crafting', 'combat', 'defense', 'farming', 'fishing'].map((s) => ({ value: s, label: skillLabel(s) })),
    items: catalog.items.map((i) => ({ value: i.id, label: i.name })),
    quests: quests.map((q) => ({ value: q.id, label: q.title })),
  };
  const merchants = (catalog.economy?.merchants ?? []).map((m) => ({ value: m.id, label: m.name }));
  const cards = treeOrder(d).map((row) => <NodeCard key={row.node.id} row={row} isRoot={row.node.id === d.root} refs={refs} edit={edit} />);
  return (
    <form aria-label="Conversa" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void onSave(d).then((ok) => ok && onCancel()); }}>
      <HeadFields d={d} isNew={isNew} merchants={merchants} edit={edit} />
      <ol aria-label="Árvore da conversa" className="space-y-1.5">{cards}</ol>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit">Gravar conversa</Button>
      </div>
    </form>
  );
}

export function DialogsPanel(props: DialogsPanelProps) {
  const { catalog, dialogs, quests, load, loadQuests, onSave } = props;
  const [editing, setEditing] = useState<{ def: DialogDefData; isNew: boolean } | null>(null);
  // as listas são lidas ao abrir a aba
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); void loadQuests(); }, []);
  if (editing) return <DialogForm key={editing.def.id || 'nova'} initial={editing.def} isNew={editing.isNew} catalog={catalog} quests={quests ?? []} onSave={onSave} onCancel={() => setEditing(null)} />;
  const name = (id: string) => catalog.economy?.merchants.find((m) => m.id === id)?.name ?? id;
  return (
    <section aria-label="Editor de diálogo" className="space-y-3">
      <div className="flex justify-between gap-2">
        <p className="text-sm text-muted-foreground">Conversas dos Relicários em árvore: falas, respostas, testes de skill, presentes e missões (Manifesto V 2.3).</p>
        <Button size="sm" onClick={() => setEditing({ def: EMPTY_DIALOG, isNew: true })}><Plus className="mr-1 h-4 w-4" />Nova conversa</Button>
      </div>
      {dialogs === null ? <p className="text-sm text-muted-foreground">Carregando…</p> : dialogs.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma conversa ainda.</p> : (
        <ul aria-label="Conversas do mundo" className="space-y-1.5">
          {dialogs.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded border p-2 text-sm">
              <p className="min-w-0 flex-1 font-medium">{d.title} <span className="text-xs text-muted-foreground">{d.id} · {name(d.merchantId)} · {d.nodes.length} falas{d.active ? '' : ' · desativada'}</span></p>
              <Button size="sm" variant="outline" aria-label={`Editar ${d.title}`} onClick={() => setEditing({ def: d, isNew: false })}>Editar</Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
