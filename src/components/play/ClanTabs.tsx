'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type RankContext, can, joinedText } from '@/lib/game-client/clan-view';
import type { ClanCommand, ClanScreenData } from '@/lib/game-client/protocol';

type Act = (action: ClanCommand, body?: object) => Promise<void>;
type Clan = NonNullable<ClanScreenData['clan']>;

const KIND_LABEL: Readonly<Record<'DEPOSIT' | 'WITHDRAW' | 'UPKEEP', string>> = {
  DEPOSIT: 'Depósito',
  WITHDRAW: 'Saque',
  UPKEEP: 'Manutenção',
};

const positiveInt = (s: string) => Number.isInteger(Number(s)) && Number(s) > 0;

/** Aba Tesouraria do clã (spec 022 I4): saldo, aviso de atraso, depósito, saque (permissão TREASURY) e extrato. */
export function TreasuryTab({ clan, ctx, act }: { clan: Clan; ctx: RankContext; act: Act }) {
  const [deposit, setDeposit] = useState('');
  const onDeposit = (e: FormEvent) => {
    e.preventDefault();
    if (positiveInt(deposit)) void act('deposit', { amount: Number(deposit) }).then(() => setDeposit(''));
  };
  return (
    <div className="space-y-2">
      <div className="rounded border p-2 text-sm">
        <p className="font-medium">{`Tesouraria: ${clan.treasury} moedas`}</p>
        {clan.arrears > 0 ? <p className="text-xs font-medium text-destructive">{`Em atraso: ${clan.arrears} moedas (recrutamento bloqueado)`}</p> : null}
      </div>
      <form aria-label="Depositar na tesouraria" onSubmit={onDeposit} className="flex gap-2">
        <Input aria-label="Valor do depósito" type="number" min={1} placeholder="Moedas para depositar" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        <Button size="sm" type="submit" disabled={!positiveInt(deposit)}>
          Depositar
        </Button>
      </form>
      {can(ctx, 'TREASURY') ? <WithdrawForm members={clan.members} act={act} /> : null}
      <TreasuryLog entries={clan.treasuryLog} />
    </div>
  );
}

function WithdrawForm({ members, act }: { members: Clan['members']; act: Act }) {
  const [withdraw, setWithdraw] = useState('');
  const [target, setTarget] = useState(members[0]?.characterId ?? '');
  const onWithdraw = (e: FormEvent) => {
    e.preventDefault();
    if (target && positiveInt(withdraw)) void act('withdraw-treasury', { characterId: target, amount: Number(withdraw) }).then(() => setWithdraw(''));
  };
  return (
    <form aria-label="Sacar da tesouraria" onSubmit={onWithdraw} className="flex flex-wrap gap-2">
      <select aria-label="Membro destinatário" value={target} onChange={(e) => setTarget(e.target.value)} className="rounded border bg-background px-2 py-1 text-sm">
        {members.map((m) => (
          <option key={m.characterId} value={m.characterId}>
            {m.name}
          </option>
        ))}
      </select>
      <Input aria-label="Valor do saque" type="number" min={1} placeholder="Moedas" value={withdraw} onChange={(e) => setWithdraw(e.target.value)} className="w-28" />
      <Button size="sm" type="submit" variant="outline" disabled={!target || !positiveInt(withdraw)}>
        Sacar
      </Button>
    </form>
  );
}

function TreasuryLog({ entries }: { entries: Clan['treasuryLog'] }) {
  if (entries.length === 0) return <p className="text-xs text-muted-foreground">Sem movimentos na tesouraria.</p>;
  return (
    <ul aria-label="Extrato da tesouraria" className="space-y-1">
      {entries.map((e) => (
        <li key={e.id} className="flex items-center justify-between rounded border px-2 py-1 text-xs">
          <span>{`${KIND_LABEL[e.kind]}${e.characterName ? ` · ${e.characterName}` : ''} · ${joinedText(e.at)}`}</span>
          <span className={e.delta > 0 ? 'font-medium text-emerald-500' : 'font-medium text-amber-500'}>{e.delta > 0 ? `+${e.delta}` : `${e.delta}`}</span>
        </li>
      ))}
    </ul>
  );
}
