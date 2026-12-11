'use client';
/** Guerra de Clãs (spec 036; spec 031): guerras, declaração e Torre de Controle. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { ClanWarData, WarStatus } from '@/lib/game-client/protocol';

export interface WarPanelProps {
  load(): Promise<readonly ClanWarData[] | null>;
  declare(targetClanId: string): Promise<void>;
  buildTower(): Promise<void>;
}

const STATUS: Record<WarStatus, string> = { WARMUP: 'Aviso prévio', ACTIVE: 'Em guerra', ENDED: 'Encerrada' };

export function WarPanel({ load, declare, buildTower }: WarPanelProps) {
  const [wars, setWars] = useState<readonly ClanWarData[]>([]);
  const [target, setTarget] = useState('');
  const reload = useCallback(async () => setWars((await load()) ?? []), [load]);
  useEffect(() => { void reload(); }, [reload]);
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
            <span className="block text-xs text-muted-foreground">{`${w.attackerClanId} ${w.scoreAttacker} × ${w.scoreDefender} ${w.defenderClanId}`}</span>
          </li>
        ))}
      </ul>
      <form aria-label="Declarar guerra" onSubmit={submit} className="flex gap-1.5">
        <input aria-label="Clã alvo" placeholder="ID do clã alvo" value={target} onChange={(e) => setTarget(e.target.value)} className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm" />
        <Button type="submit" size="sm" variant="destructive" disabled={target.trim() === ''}>Declarar · 50.000</Button>
      </form>
      <Button size="sm" variant="outline" onClick={() => void buildTower().then(reload)}>Erguer Torre de Controle (500 moedas)</Button>
    </section>
  );
}
