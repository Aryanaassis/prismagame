'use client';
/** Guerra de Clãs (spec 036; spec 031): guerras, declaração e Torre de Controle. */
import { formatCoins, gameCost } from '@/lib/game-client/costs';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { ClanPublicData, ClanWarData, WarStatus } from '@/lib/game-client/protocol';

export interface WarPanelProps {
  load(): Promise<readonly ClanWarData[] | null>;
  declare(targetClanId: string): Promise<void>;
  buildTower(): Promise<void>;
  /** QoL (spec 039 FR-004): lista de clãs para escolher alvo pelo nome/tag. */
  browseClans?(): Promise<{ readonly clans: readonly ClanPublicData[]; readonly total: number } | null>;
  /** Nome de um clã fora da primeira página da lista. */
  loadClan?(clanId: string): Promise<ClanPublicData | null>;
  /** O próprio clã, que não é alvo. */
  myClanId?: string;
}

const STATUS: Record<WarStatus, string> = { WARMUP: 'Aviso prévio', ACTIVE: 'Em guerra', ENDED: 'Encerrada' };

const dateTime = (at: number) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Quando a guerra começa, acaba ou acabou: sem isto, o aviso prévio de 24 h não dizia nada. */
function whenText(w: ClanWarData): string {
  if (w.status === 'WARMUP') return `começa em ${dateTime(w.startsAt)}`;
  return w.status === 'ACTIVE' ? `até ${dateTime(w.endsAt)}` : `em ${dateTime(w.endsAt)}`;
}

/** Nomes dos clãs em guerra: os da lista pública e, para os demais, a página de cada um. */
function useClanNames(wars: readonly ClanWarData[], clans: readonly ClanPublicData[], loadClan: WarPanelProps['loadClan']): ReadonlyMap<string, string> {
  const [extra, setExtra] = useState<readonly ClanPublicData[]>([]);
  const names = new Map([...clans, ...extra].map((c) => [c.id, `[${c.tag}] ${c.name}`]));
  const missing = [...new Set(wars.flatMap((w) => [w.attackerClanId, w.defenderClanId]))].filter((id) => !names.has(id)).join(',');
  useEffect(() => {
    if (!missing || !loadClan) return undefined;
    let live = true;
    void Promise.all(missing.split(',').map((id) => loadClan(id))).then((found) => {
      const known = found.filter((c): c is ClanPublicData => c !== null);
      if (live && known.length > 0) setExtra((cur) => [...cur, ...known]);
    });
    return () => { live = false; };
  }, [missing, loadClan]);
  return names;
}

export function WarPanel(props: WarPanelProps) {
  const { load, declare, buildTower, browseClans, loadClan, myClanId } = props;
  const [wars, setWars] = useState<readonly ClanWarData[]>([]);
  const [clans, setClans] = useState<readonly ClanPublicData[]>([]);
  const [target, setTarget] = useState('');
  const reload = useCallback(async () => setWars((await load()) ?? []), [load]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (browseClans) void browseClans().then((res) => setClans(res?.clans ?? [])); }, [browseClans]);
  const names = useClanNames(wars, clans, loadClan);
  const nameOf = (id: string) => names.get(id) ?? 'Clã desconhecido';
  const targets = clans.filter((c) => c.id !== myClanId);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void declare(target.trim()).then(reload).then(() => setTarget(''));
  };
  return (
    <section aria-label="Guerra" className="flex min-h-0 flex-1 flex-col gap-2">
      <ul aria-label="Guerras do clã" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {wars.length === 0 ? <li className="text-xs text-muted-foreground">Nenhuma guerra.</li> : wars.map((w) => (
          <li key={w.id} className="rounded border px-2 py-1 text-sm">
            <span className="font-semibold">{STATUS[w.status]}</span>
            <span className="text-xs text-muted-foreground">{` · ${whenText(w)}`}</span>
            <span className="block text-xs text-muted-foreground">{`${nameOf(w.attackerClanId)} ${w.scoreAttacker} × ${w.scoreDefender} ${nameOf(w.defenderClanId)}`}</span>
          </li>
        ))}
      </ul>
      <form aria-label="Declarar guerra" onSubmit={submit} className="flex gap-1.5">
        {targets.length > 0 ? (
          <select aria-label="Clã alvo" value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm">
            <option value="">Escolher clã alvo…</option>
            {targets.map((c) => <option key={c.id} value={c.id}>{`[${c.tag}] ${c.name}`}</option>)}
          </select>
        ) : (
          <p className="flex-1 self-center text-xs text-muted-foreground">Não há outro clã no mundo.</p>
        )}
        <Button type="submit" size="sm" variant="destructive" disabled={target.trim() === ''}>{`Declarar · ${formatCoins(gameCost('warDeclare'))}`}</Button>
      </form>
      <p className="text-xs text-muted-foreground">Havendo cidades, a guerra se declara na Câmara Municipal de uma delas.</p>
      <Button size="sm" variant="outline" onClick={() => void buildTower().then(reload)}>{`Erguer Torre de Controle (${formatCoins(gameCost('controlTower'))} moedas)`}</Button>
    </section>
  );
}
