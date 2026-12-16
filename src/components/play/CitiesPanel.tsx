'use client';
/** Cidades de jogadores (spec 036; specs 032): lista, fundação, eleição e política do Prefeito. */
import { formatCoins, gameCost } from '@/lib/game-client/costs';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import type { CityData, CityPolicyInput } from '@/lib/game-client/protocol';

export interface CitiesPanelProps {
  me: string;
  load(): Promise<readonly CityData[] | null>;
  found(name: string): Promise<void>;
  run(cityId: string): Promise<void>;
  vote(cityId: string, candidateId: string): Promise<void>;
  setPolicy(cityId: string, policy: CityPolicyInput): Promise<void>;
}

const inputClass = 'h-8 min-w-0 rounded-md border bg-background px-2 text-sm';

function PolicyForm({ city, save }: { city: CityData; save(policy: CityPolicyInput): Promise<void> }) {
  const [land, setLand] = useState(city.landTaxPct);
  const [market, setMarket] = useState(city.marketTaxPct);
  const [sanctuary, setSanctuary] = useState(city.sanctuary);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save({ landTaxPct: land, marketTaxPct: market, sanctuary });
  };
  return (
    <form aria-label={`Política de ${city.name}`} onSubmit={submit} className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
      <label className="flex items-center gap-1">Terra %<input type="number" min={0} max={25} aria-label="Imposto de terra" value={land} onChange={(e) => setLand(Number(e.target.value))} className={`${inputClass} w-14`} /></label>
      <label className="flex items-center gap-1">Mercado %<input type="number" min={0} max={25} aria-label="Taxa de mercado" value={market} onChange={(e) => setMarket(Number(e.target.value))} className={`${inputClass} w-14`} /></label>
      <label className="flex items-center gap-1"><input type="checkbox" aria-label="Santuário" checked={sanctuary} onChange={(e) => setSanctuary(e.target.checked)} />Santuário</label>
      <Button type="submit" size="sm">Salvar política</Button>
    </form>
  );
}

function CityRow({ city, me, act }: { city: CityData; me: string; act: Omit<CitiesPanelProps, 'me' | 'load' | 'found'> }) {
  const [candidate, setCandidate] = useState('');
  const isMayor = city.mayorId === me;
  return (
    <li className="rounded border p-2 text-sm">
      <p className="font-semibold">{city.name}</p>
      <p className="text-xs text-muted-foreground">{`Centro ${city.center.q},${city.center.r} · terra ${city.landTaxPct}% · mercado ${city.marketTaxPct}%${city.sanctuary ? ' · Santuário' : ''}${isMayor ? ' · você é o Prefeito' : ''}`}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" onClick={() => void act.run(city.id)}>{`Candidatar-se (${formatCoins(gameCost('mayorFee'))})`}</Button>
        <input aria-label={`Candidato em ${city.name}`} placeholder="ID do candidato" value={candidate} onChange={(e) => setCandidate(e.target.value)} className={`${inputClass} w-32`} />
        <Button size="sm" variant="outline" disabled={candidate.trim() === ''} onClick={() => void act.vote(city.id, candidate.trim())}>Votar</Button>
      </div>
      {isMayor ? <PolicyForm city={city} save={(p) => act.setPolicy(city.id, p)} /> : null}
    </li>
  );
}

export function CitiesPanel(props: CitiesPanelProps) {
  const { me, load, found } = props;
  const [cities, setCities] = useState<readonly CityData[]>([]);
  const [name, setName] = useState('');
  const reload = useCallback(async () => setCities((await load()) ?? []), [load]);
  useEffect(() => { void reload(); }, [reload]);
  const wrap = <A extends unknown[]>(fn: (...a: A) => Promise<void>) => async (...a: A) => { await fn(...a); await reload(); };
  const act = { run: wrap(props.run), vote: wrap(props.vote), setPolicy: wrap(props.setPolicy) };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void wrap(found)(name.trim()).then(() => setName(''));
  };
  return (
    <section aria-label="Cidades" className="flex min-h-0 flex-1 flex-col gap-2">
      <ul aria-label="Lista de cidades" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
        {cities.length === 0 ? <li className="text-xs text-muted-foreground">Nenhuma cidade fundada ainda.</li> : cities.map((c) => <CityRow key={c.id} city={c} me={me} act={act} />)}
      </ul>
      <form aria-label="Fundar cidade" onSubmit={submit} className="flex gap-1.5">
        <input aria-label="Nome da cidade" placeholder="Nome da cidade" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} flex-1`} />
        <Button type="submit" size="sm" disabled={name.trim().length < 3}>{`Fundar · ${formatCoins(gameCost('cityFound'))}`}</Button>
      </form>
    </section>
  );
}
