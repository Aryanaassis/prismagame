'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ACTION_LABEL, RANK_LABEL, canEditDescription, canEditMotd, canInvite, joinedText, memberActions, memberStatus } from '@/lib/game-client/clan-view';
import type { ClanCommand, ClanMemberView, ClanRank, ClanScreenData } from '@/lib/game-client/protocol';
import { Ornament } from './Cockpit';

/** Taxa de fundação (DEC-82); o servidor confere. */
const FOUND_COST = 100;

type Act = (action: ClanCommand, body?: object) => Promise<void>;
type Clan = NonNullable<ClanScreenData['clan']>;

/**
 * Tela de Clã (Manifesto III 2.4; spec 021 FR-005). Sem clã: os convites recebidos e a fundação. Com clã: Visão Geral
 * (nome, tag, descrição e Mensagem do Dia) e Membros (rank, status, ingresso e a gestão conforme o rank). Relê a cada
 * evento de clã (`reloadKey`) e depois de cada comando.
 */
export function ClanScreen({ me, load, act, reloadKey }: { me: string; load(): Promise<ClanScreenData | null>; act: Act; reloadKey: number }) {
  const [data, setData] = useState<ClanScreenData | null>(null);
  const reload = useCallback(async () => setData(await load()), [load]);
  useEffect(() => {
    void reload();
  }, [reload, reloadKey]);
  const run: Act = async (action, body) => {
    await act(action, body);
    await reload();
  };
  return (
    <section aria-label="Clã" className="relative flex min-h-0 flex-1 flex-col gap-2 rounded-md border bg-card p-3">
      <Ornament />
      {data === null ? <p className="text-sm text-muted-foreground">Carregando o clã…</p> : data.clan ? <ClanView clan={data.clan} rank={data.rank} me={me} act={run} /> : <NoClan invitations={data.invitations} act={run} />}
    </section>
  );
}

function NoClan({ invitations, act }: { invitations: ClanScreenData['invitations']; act: Act }) {
  return (
    <>
      <h2 className="font-headline text-lg font-bold tracking-wide">Clã</h2>
      <p className="text-sm text-muted-foreground">Você não tem clã. Aceite um convite ou funde o seu.</p>
      {invitations.length > 0 ? (
        <ul aria-label="Convites recebidos" className="space-y-1">
          {invitations.map((i) => (
            <li key={i.clanId} className="flex items-center gap-2 text-sm">
              <span className="flex-1 truncate">{`[${i.tag}] ${i.name}`}</span>
              <Button size="sm" onClick={() => void act('accept', { clanId: i.clanId })}>
                Aceitar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void act('decline', { clanId: i.clanId })}>
                Recusar
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <FoundForm act={act} />
    </>
  );
}

function FoundForm({ act }: { act: Act }) {
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act('found', { name, tag });
  };
  return (
    <form aria-label="Fundar clã" onSubmit={submit} className="space-y-2 border-t pt-2">
      <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Fundar um clã</h3>
      <Input aria-label="Nome do clã" placeholder="Nome (3 a 50 letras)" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
      <Input aria-label="Tag" placeholder="Tag (2 a 5, A–Z e 0–9)" value={tag} maxLength={5} onChange={(e) => setTag(e.target.value.toUpperCase())} />
      <Button type="submit" className="w-full" disabled={name.trim() === '' || tag.trim() === ''}>
        {`Fundar · ${FOUND_COST} moedas`}
      </Button>
    </form>
  );
}

function ClanView({ clan, rank, me, act }: { clan: Clan; rank: ClanRank | null; me: string; act: Act }) {
  return (
    <>
      <h2 className="font-headline text-lg font-bold tracking-wide">
        <span className="text-accent">{`[${clan.tag}]`}</span> {clan.name}
      </h2>
      <Tabs defaultValue="overview" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="grid grid-cols-2">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="members">{`Membros (${clan.members.length})`}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-2 overflow-y-auto">
          <ClanText label="Descrição" value={clan.description} field="description" editable={canEditDescription(rank)} act={act} />
          <ClanText label="Mensagem do Dia" value={clan.motd} field="motd" editable={canEditMotd(rank)} act={act} />
          <Button variant="ghost" className="w-full" onClick={() => void act('leave')}>
            {clan.members.length === 1 ? 'Sair e desfazer o clã' : 'Sair do clã'}
          </Button>
        </TabsContent>
        <TabsContent value="members" className="min-h-0 space-y-2 overflow-y-auto">
          <ul aria-label="Membros" className="space-y-1">
            {clan.members.map((m) => (
              <MemberRow key={m.characterId} member={m} actions={memberActions(rank, me, m)} act={act} />
            ))}
          </ul>
          {canInvite(rank) ? <Invites clan={clan} act={act} /> : null}
        </TabsContent>
      </Tabs>
    </>
  );
}

function ClanText({ label, value, field, editable, act }: { label: string; value: string; field: 'description' | 'motd'; editable: boolean; act: Act }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null) {
    return (
      <div className="space-y-1">
        <Textarea aria-label={label} value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} />
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void act('texts', { [field]: draft }).then(() => setDraft(null))}>
            Salvar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
            Cancelar
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <h3 className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
        {editable ? (
          <Button size="sm" variant="ghost" aria-label={`Editar ${label}`} onClick={() => setDraft(value)}>
            Editar
          </Button>
        ) : null}
      </h3>
      <p className="whitespace-pre-wrap text-sm">{value || '—'}</p>
    </div>
  );
}

function MemberRow({ member, actions, act }: { member: ClanMemberView; actions: readonly (keyof typeof ACTION_LABEL)[]; act: Act }) {
  return (
    <li className="rounded border px-2 py-1 text-sm">
      <div className="flex items-baseline gap-2">
        <span className="flex-1 truncate font-medium">{member.name}</span>
        <span className="text-xs text-accent">{RANK_LABEL[member.rank]}</span>
      </div>
      <p className="text-xs text-muted-foreground">{`${memberStatus(member)} · desde ${joinedText(member.joinedAt)}`}</p>
      {actions.length > 0 ? (
        <div className="flex flex-wrap gap-1 pt-1">
          {actions.map((a) => (
            <Button key={a} size="sm" variant="outline" aria-label={`${ACTION_LABEL[a]} ${member.name}`} onClick={() => void act('manage', { characterId: member.characterId, action: a })}>
              {ACTION_LABEL[a]}
            </Button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function Invites({ clan, act }: { clan: Clan; act: Act }) {
  const [name, setName] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act('invite', { name }).then(() => setName(''));
  };
  return (
    <div className="space-y-1 border-t pt-2">
      <form aria-label="Convidar" onSubmit={submit} className="flex gap-2">
        <Input aria-label="Nome do personagem" placeholder="Convidar pelo nome" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={name.trim() === ''}>
          Convidar
        </Button>
      </form>
      {clan.invites.map((i) => (
        <p key={i.characterId} className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="flex-1 truncate">{`Convite pendente: ${i.name}`}</span>
          <Button size="sm" variant="ghost" onClick={() => void act('cancel-invite', { characterId: i.characterId })}>
            Cancelar
          </Button>
        </p>
      ))}
    </div>
  );
}
