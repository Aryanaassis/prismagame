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
}

const STATUS: Record<WarStatus, string> = { WARMUP: 'Aviso prévio', ACTIVE: 'Em guerra', ENDED: 'Encerrada' };

export function WarPanel({ load, declare, buildTower, browseClans }: WarPanelProps) {
  const [wars, setWars] = useState<readonly ClanWarData[]>([]);
  const [clans, setClans] = useState<readonly ClanPublicData[]>([]);
  const [target, setTarget] = useState('');
  const reload = useCallback(async () => setWars((await load()) ?? []), [load]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => { if (browseClans) void browseClans().then((res) => setClans(res?.clans ?? [])); }, [browseClans]);
  const nameOf = (id: string) => {
    const found = clans.find((c) => c.id === id);
    return found ? `[${found.tag}] ${found.name}` : id;
  };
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
            <span className="block text-xs text-muted-foreground">{`${nameOf(w.attackerClanId)} ${w.scoreAttacker} × ${w.scoreDefender} ${nameOf(w.defenderClanId)}`}</span>
          </li>
        ))}
      </ul>
      <form aria-label="Declarar guerra" onSubmit={submit} className="flex gap-1.5">
        {clans.length > 0 ? (
          <select aria-label="Clã alvo" value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm">
            <option value="">Escolher clã alvo…</option>
            {clans.map((c) => <option key={c.id} value={c.id}>{`[${c.tag}] ${c.name}`}</option>)}
          </select>
        ) : (
          <input aria-label="Clã alvo" placeholder="ID do clã alvo" value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" />
        )}
        <Button type="submit" size="sm" variant="destructive" disabled={target.trim() === ''}>{`Declarar · ${formatCoins(gameCost('warDeclare'))}`}</Button>
      </form>
      <Button size="sm" variant="outline" onClick={() => void buildTower().then(reload)}>{`Erguer Torre de Controle (${formatCoins(gameCost('controlTower'))} moedas)`}</Button>
    </section>
  );
}
