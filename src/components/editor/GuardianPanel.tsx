'use client';
/**
 * O Painel do Guardião e o Cetro da Justiça (Manifesto V 1.1 e 1.3; spec 083). Em cima, a saúde do mundo, a balança
 * econômica, os alertas e as denúncias; embaixo, a busca e a ficha do personagem, com as intervenções. Toda
 * intervenção pede a confirmação dupla: o botão abre a confirmação, e só o nome digitado libera.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Guardian } from '@/hooks/useGuardian';
import type { DashboardData, InspectionData, Intervention, SanctionKind } from '@/lib/game-client/protocol-guardian';

const n = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const when = (ms: number) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function Card({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded border p-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Vitals({ board }: { board: DashboardData }) {
  const { world, runtime } = board;
  return (
    <div aria-label="Métricas vitais" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Card label="Conectados agora" value={runtime ? n(runtime.connections) : '—'} />
      <Card label="Personagens online" value={n(world.charactersOnline)} />
      <Card label="Contas novas (24 h)" value={n(world.registrations24h)} />
      <Card label="Ativos (24 h)" value={n(world.activeCharacters24h)} />
      <Card label="CPU do processo" value={runtime ? `${n(runtime.cpuPercent)}%` : '—'} />
      <Card label="Memória" value={runtime ? `${runtime.rssMb} MB` : '—'} />
      <Card label="Laço (p95)" value={runtime ? `${n(runtime.loopDelayMs)} ms` : '—'} />
      <Card label="Latência da API (média / p95)" value={runtime ? `${n(runtime.latency.avgMs)} / ${n(runtime.latency.p95Ms)} ms` : '—'} />
    </div>
  );
}

function FlowRow({ reason, inflow, outflow }: { reason: string; inflow: number; outflow: number }) {
  return (
    <tr>
      <td>{reason}</td>
      <td className="text-right tabular-nums">{n(inflow)}</td>
      <td className="text-right tabular-nums">{n(outflow)}</td>
    </tr>
  );
}

function Economy({ board }: { board: DashboardData }) {
  const { world } = board;
  const rows = world.flows24h.map((f) => <FlowRow key={f.reason} reason={f.reason} inflow={f.in} outflow={f.out} />);
  return (
    <div aria-label="Balança econômica" className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Card label="Massa monetária" value={n(world.moneySupply)} />
        <Card label="Trocas (24 h)" value={`${n(world.trades24h.count)} · ${n(world.trades24h.volume)}`} />
      </div>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma moeda entrou nem saiu nas últimas 24 h.</p> : null}
      <table className={rows.length === 0 ? 'hidden' : 'w-full text-sm'}>
        <thead><tr className="text-left text-xs text-muted-foreground"><th>Motivo</th><th className="text-right">Entrou</th><th className="text-right">Saiu</th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
  );
}

const ALERT_CLASS = { red: 'rounded bg-red-500/15 px-2 py-1 text-red-200', amber: 'rounded bg-amber-500/15 px-2 py-1 text-amber-100' } as const;

function Alerts({ board, guardian }: { board: DashboardData; guardian: Guardian }) {
  const alerts = board.alerts.length === 0 ? <li className="text-muted-foreground">Nenhum alerta.</li> : board.alerts.map((a, i) => <li key={i} className={ALERT_CLASS[a.level]}>{a.text}</li>);
  return (
    <div className="space-y-2">
      <ul aria-label="Alertas" className="space-y-1 text-sm">
        {alerts}
      </ul>
      <ul aria-label="Denúncias abertas" className="space-y-1 text-sm">
        {board.reports.map((r) => (
          <li key={r.id} className="flex items-center gap-2 rounded border p-1.5">
            <span className="min-w-0 flex-1">{`${r.reporterName} denunciou ${r.targetName}: ${r.reason} · ${when(r.createdAt)}`}</span>
            <Button size="sm" variant="outline" onClick={() => void guardian.open(r.targetId)}>Ver</Button>
            <Button size="sm" variant="ghost" onClick={() => void guardian.closeReport(r.id)}>Fechar</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const ACTS: readonly { readonly value: string; readonly label: string; readonly timed: boolean; readonly reason: boolean }[] = [
  { value: 'MUTE', label: 'Silenciar (MUTE)', timed: true, reason: true },
  { value: 'FREEZE', label: 'Congelar (FREEZE)', timed: true, reason: true },
  { value: 'JAIL', label: 'Prender (JAIL)', timed: true, reason: true },
  { value: 'summon', label: 'Convocar (SUMMON)', timed: false, reason: false },
  { value: 'kick', label: 'Desconectar (FORCE_DISCONNECT)', timed: false, reason: false },
  { value: 'ban', label: 'Banir a conta (BAN)', timed: false, reason: true },
  { value: 'unban', label: 'Desbanir a conta', timed: false, reason: false },
];

function interventionOf(value: string, form: { minutes: string; reason: string }, confirm: string, me: string | null): Intervention | null {
  if (value === 'MUTE' || value === 'FREEZE' || value === 'JAIL') return { kind: 'sanction', sanction: value, minutes: Number(form.minutes), reason: form.reason, confirm };
  if (value === 'summon') return me ? { kind: 'summon', to: me, confirm } : null;
  if (value === 'kick' || value === 'ban' || value === 'unban') return { kind: value, confirm, ...(form.reason ? { reason: form.reason } : {}) };
  return null;
}

/** A intervenção com a confirmação dupla: escolher, revisar e digitar o nome. */
function Scepter({ sheet, guardian }: { sheet: InspectionData; guardian: Guardian }) {
  const [value, setValue] = useState('MUTE');
  const [form, setForm] = useState({ minutes: '60', reason: '' });
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const act = ACTS.find((a) => a.value === value)!;
  const options = ACTS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>);
  const name = sheet.character.name;
  const run = async () => {
    const intervention = interventionOf(value, form, typed, value === 'summon' ? await guardian.myCharacter() : null);
    if (intervention && (await guardian.act(sheet.character.id, intervention))) { setConfirming(false); setTyped(''); }
  };
  return (
    <div aria-label="Intervenção" className="space-y-2 rounded border border-red-900/60 p-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <select aria-label="Intervenção" className="rounded-md border bg-background px-2 py-1 text-sm" value={value} onChange={(e) => { setValue(e.target.value); setConfirming(false); }}>
          {options}
        </select>
        {act.timed ? <Input aria-label="Minutos" className="w-24" value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} /> : null}
        {act.reason ? <Input aria-label="Motivo" className="min-w-40 flex-1" placeholder="motivo (vai para o Livro dos Atos)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /> : null}
        <Button size="sm" variant="destructive" onClick={() => setConfirming(true)}>Aplicar…</Button>
      </div>
      {confirming ? (
        <div role="alertdialog" aria-label="Confirmar intervenção" className="space-y-1.5 rounded bg-red-500/10 p-2 text-sm">
          <p>{`${act.label} em ${name}${act.timed ? ` por ${form.minutes} min` : ''}. Para confirmar, digite o nome do personagem.`}</p>
          <div className="flex gap-1.5">
            <Input aria-label="Nome para confirmar" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <Button size="sm" variant="destructive" disabled={typed.trim().toLowerCase() !== name.trim().toLowerCase()} onClick={() => void run()}>Confirmar</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancelar</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const SANCTION_LABEL: Record<SanctionKind, string> = { MUTE: 'Silenciado', FREEZE: 'Congelado', JAIL: 'Preso' };
const FIELD: Record<SanctionKind, 'mutedUntil' | 'frozenUntil' | 'jailedUntil'> = { MUTE: 'mutedUntil', FREEZE: 'frozenUntil', JAIL: 'jailedUntil' };

function SanctionChip({ label, onLift }: { label: string; onLift(): void }) {
  return (
    <li className="flex items-center gap-1 rounded bg-red-500/15 px-2 py-0.5">
      {label}
      <Button size="sm" variant="ghost" onClick={onLift}>Retirar</Button>
    </li>
  );
}

function Sheet({ sheet, guardian }: { sheet: InspectionData; guardian: Guardian }) {
  const c = sheet.character;
  const headline = `${c.name} · Q ${c.position.q}, R ${c.position.r}${c.level !== 0 ? ` (nível ${c.level})` : ''} · ${n(c.coins)} moedas · ${c.online ? 'online' : 'offline'}`;
  const active = (Object.keys(FIELD) as SanctionKind[]).filter((k) => (sheet.sanctions[FIELD[k]] ?? 0) > Date.now());
  const chips = active.map((k) => <SanctionChip key={k} label={`${SANCTION_LABEL[k]} até ${when(sheet.sanctions[FIELD[k]]!)}`} onLift={() => void guardian.act(c.id, { kind: 'lift', sanction: k })} />);
  const lines = [...sheet.acts.map((a) => `${when(a.at)} · ato ${a.action}`), ...sheet.events.map((e) => `${when(e.at)} · ${e.type}`)].map((line, i) => <li key={i}>{line}</li>);
  return (
    <section aria-label={`Ficha de ${c.name}`} className="space-y-2 rounded border p-2 text-sm">
      <p className="font-semibold">{headline}</p>
      <ul aria-label="Sanções em vigor" className="flex flex-wrap gap-1.5">
        {active.length === 0 ? <li className="text-muted-foreground">Sem sanções.</li> : chips}
      </ul>
      <Scepter key={c.id} sheet={sheet} guardian={guardian} />
      <details><summary className="cursor-pointer text-xs text-muted-foreground">Últimos eventos ({sheet.events.length}) e atos do Livro ({sheet.acts.length})</summary>
        <ul className="mt-1 space-y-0.5 text-xs">{lines}</ul>
      </details>
    </section>
  );
}

export function GuardianPanel({ guardian }: { guardian: Guardian }) {
  const [name, setName] = useState('');
  // o painel é lido ao abrir a aba e pelo botão de atualizar
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void guardian.loadBoard(); }, []);
  const board = guardian.board;
  return (
    <section aria-label="Painel do Guardião" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><ShieldAlert className="h-4 w-4" aria-hidden="true" />O Olho Onisciente e o Cetro da Justiça (Manifesto V 1.1 e 1.3).</p>
        <Button size="sm" variant="outline" onClick={() => void guardian.loadBoard()}><RefreshCw className="mr-1 h-4 w-4" />Atualizar</Button>
      </div>
      {board ? <Vitals board={board} /> : <p className="text-sm text-muted-foreground">Carregando…</p>}
      {board ? <Economy board={board} /> : null}
      {board ? <Alerts board={board} guardian={guardian} /> : null}
      <form aria-label="Buscar personagem" className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); void guardian.find(name); }}>
        <Input aria-label="Nome do personagem" placeholder="nome (começo)" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="sm">Buscar</Button>
      </form>
      <ul aria-label="Personagens encontrados" className="flex flex-wrap gap-1.5">{guardian.found.map((c) => <li key={c.id}><Button size="sm" variant="outline" onClick={() => void guardian.open(c.id)}>{c.name}</Button></li>)}</ul>
      {guardian.sheet ? <Sheet sheet={guardian.sheet} guardian={guardian} /> : null}
    </section>
  );
}
