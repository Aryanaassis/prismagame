'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type RankContext, can, joinedText } from '@/lib/game-client/clan-view';
import type { ClanCommand, ClanPublicData, ClanScreenData } from '@/lib/game-client/protocol';

type Act = (action: ClanCommand, body?: object) => Promise<void>;
type Browse = () => Promise<{ readonly clans: readonly ClanPublicData[]; readonly total: number } | null>;
type Clan = NonNullable<ClanScreenData['clan']>;

const KIND_LABEL: Readonly<Record<Clan['treasuryLog'][number]['kind'], string>> = {
  DEPOSIT: 'Depósito',
  WITHDRAW: 'Saque',
  UPKEEP: 'Manutenção',
  WAR: 'Guerra',
  LAND_TAX: 'Imposto da terra',
  LAND_CLAIM: 'Compra de terra',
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

const REL_LABEL: Readonly<Record<'ALLY' | 'NAP' | 'HOSTILE', string>> = {
  ALLY: 'Aliança',
  NAP: 'Pacto',
  HOSTILE: 'Hostil',
};

function RelationRow({ r, canEdit, act }: { r: Clan['relations'][number]; canEdit: boolean; act: Act }) {
  return (
    <li className="flex items-center gap-2 rounded border px-2 py-1 text-xs">
      <span className="flex-1 truncate">{`[${r.tag}] ${r.name} · ${REL_LABEL[r.kind]}${r.status === 'PENDING' ? ' (pendente)' : ''}`}</span>
      {canEdit && r.status === 'PENDING' && !r.proposedByMe ? (
        <Button size="sm" onClick={() => void act('diplomacy-accept', { clanId: r.clanId })}>
          Aceitar
        </Button>
      ) : null}
      {canEdit && (r.kind !== 'HOSTILE' || r.proposedByMe) ? (
        <Button size="sm" variant="ghost" onClick={() => void act('diplomacy-end', { clanId: r.clanId })}>
          Encerrar
        </Button>
      ) : null}
    </li>
  );
}

/** Aba Diplomacia do clã (spec 022 I5): relações ativas/pendentes, aceitar/desfazer e propor nova relação. */
export function DiplomacyTab({ clan, ctx, browse, act }: { clan: Clan; ctx: RankContext; browse: Browse; act: Act }) {
  const canEdit = can(ctx, 'DIPLOMACY');
  return (
    <div className="space-y-2">
      {canEdit ? <ProposeRelationForm myClanId={clan.id} browse={browse} act={act} /> : null}
      {clan.relations.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhuma relação diplomática.</p>
      ) : (
        <ul aria-label="Relações diplomáticas" className="space-y-1">
          {clan.relations.map((r) => (
            <RelationRow key={r.clanId} r={r} canEdit={canEdit} act={act} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ProposeRelationForm({ myClanId, browse, act }: { myClanId: string; browse: Browse; act: Act }) {
  const [others, setOthers] = useState<readonly ClanPublicData[]>([]);
  const [target, setTarget] = useState('');
  const [kind, setKind] = useState<'ALLY' | 'NAP' | 'HOSTILE'>('ALLY');
  useEffect(() => {
    void browse().then((res) => {
      const list = (res?.clans ?? []).filter((c) => c.id !== myClanId);
      setOthers(list);
      if (list[0]) setTarget((cur) => cur || list[0]!.id);
    });
  }, [browse, myClanId]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (target) void act('diplomacy', { clanId: target, kind });
  };
  if (others.length === 0) return null;
  return (
    <form aria-label="Propor diplomacia" onSubmit={submit} className="flex flex-wrap gap-2">
      <select aria-label="Clã alvo" value={target} onChange={(e) => setTarget(e.target.value)} className="rounded border bg-background px-2 py-1 text-xs">
        {others.map((c) => (
          <option key={c.id} value={c.id}>{`[${c.tag}] ${c.name}`}</option>
        ))}
      </select>
      <select aria-label="Tipo de relação" value={kind} onChange={(e) => setKind(e.target.value as 'ALLY' | 'NAP' | 'HOSTILE')} className="rounded border bg-background px-2 py-1 text-xs">
        <option value="ALLY">Aliança</option>
        <option value="NAP">Pacto</option>
        <option value="HOSTILE">Hostil</option>
      </select>
      <Button size="sm" type="submit">
        Enviar
      </Button>
    </form>
  );
}
