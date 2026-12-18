'use client';
/**
 * Contratos do Relicário (spec 077 FR-005): o edital de todos os Relicários, visto de qualquer lugar; ao lado de um
 * deles, o botão entrega o que se tem, até o que falta. A moeda paga nasce do Relicário, sem taxa.
 */
import { serverNow } from '@/lib/game-client/server-clock';
import { useCallback, useEffect, useState } from 'react';
import { Coins, MapPin, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatHexDistance, hexDistance } from '@/lib/game-client/desktop-shortcuts';
import type { Axial, Catalog, CharacterState, ContractData } from '@/lib/game-client/protocol';
import { ItemIcon } from './ItemIcon';

export interface ContractsPanelProps {
  load(): Promise<readonly ContractData[] | null>;
  deliver(contractId: string, quantity: number): Promise<void>;
  character: Pick<CharacterState, 'position' | 'level' | 'inventory' | 'activeJob'>;
  catalog: Catalog | null;
  /** Só os deste Relicário (a janela do balcão). */
  merchantId?: string;
  /** Relógio da tela, para o tempo que falta. */
  now?: number;
}

/** "faltam 5 h", "faltam 40 min". */
export function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return minutes >= 60 ? `faltam ${Math.ceil(minutes / 60)} h` : `faltam ${minutes} min`;
}

const nearby = (at: Axial, character: ContractsPanelProps['character']) => (character.level ?? 0) === 0 && hexDistance(at, character.position) <= 1;

function ContractRow({ contract: c, props, onDeliver }: { contract: ContractData; props: ContractsPanelProps; onDeliver(c: ContractData, n: number): void }) {
  const { character, catalog, now = serverNow() } = props;
  const name = catalog?.items.find((i) => i.id === c.itemId)?.name ?? c.itemId;
  const left = c.total - c.delivered;
  const have = character.inventory[c.itemId] ?? 0;
  const here = nearby(c.at, character);
  const give = Math.min(have, left);
  const why = left === 0 ? 'Completo' : !here ? `Entregue no ${c.merchantName} (${formatHexDistance(hexDistance(c.at, character.position))})` : have === 0 ? `Você não tem ${name}` : character.activeJob ? 'Termine a ação atual' : null;
  return (
    <li aria-label={`${c.merchantName}: ${name}`} className="flex items-center gap-2 rounded border px-2 py-1.5 text-sm">
      <ItemIcon itemId={c.itemId} className="h-9 w-9 shrink-0 rounded-sm bg-[#17110c] p-0.5" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{`${name} · ${c.delivered}/${c.total}`}</p>
        <p className="truncate text-xs text-muted-foreground">
          <Coins className="mr-0.5 inline h-3 w-3 text-amber-400" aria-hidden="true" />{`${c.unitPrice} cada · ${timeLeft(c.endsAt - now)}`}
          {props.merchantId ? '' : <><MapPin className="ml-1.5 mr-0.5 inline h-3 w-3" aria-hidden="true" />{c.merchantName}</>}
        </p>
        {why ? <p className="truncate text-xs text-muted-foreground">{why}</p> : null}
      </div>
      {why === null ? <Button size="sm" aria-label={`Entregar ${give} ${name}`} onClick={() => onDeliver(c, give)}>{`Entregar ${give} (+${give * c.unitPrice})`}</Button> : null}
    </li>
  );
}

export function ContractsPanel(props: ContractsPanelProps) {
  const { load, deliver, merchantId } = props;
  const [list, setList] = useState<readonly ContractData[] | null>(null);
  const reload = useCallback(async () => setList(await load()), [load]);
  // `load` da sessão é estável; reler a cada mudança dele bastaria, mas a entrega também relê
  useEffect(() => { void reload(); }, [reload]);
  const shown = (list ?? []).filter((c) => !merchantId || c.merchantId === merchantId);
  const onDeliver = (c: ContractData, n: number) => void deliver(c.id, n).then(reload);
  return (
    <section aria-label="Contratos" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Os Relicários pagam acima do balcão por mercadoria de outras regiões. Entrega-se no próprio Relicário.</p>
        <Button type="button" size="icon" variant="ghost" aria-label="Atualizar contratos" onClick={() => void reload()}><RefreshCw className="h-4 w-4" aria-hidden="true" /></Button>
      </div>
      <ul aria-label="Lista de contratos" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {list === null ? <li className="text-xs text-muted-foreground">Carregando…</li> : shown.length === 0 ? <li className="text-xs text-muted-foreground">Nenhum contrato aberto.</li> : null}
        {shown.map((c) => <ContractRow key={c.id} contract={c} props={props} onDeliver={onDeliver} />)}
      </ul>
    </section>
  );
}
