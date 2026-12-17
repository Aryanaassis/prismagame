'use client';
import { formatCoins, gameCost } from '@/lib/game-client/costs';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  type ClanPermission,
  FOUNDER_RANK,
  MAX_RANKS,
  PERMISSION_LABEL,
  type RankContext,
  can,
  editableRanks,
  grantable,
  joinedText,
  memberMenu,
  memberStatus,
  permissionBit,
  rankName,
} from '@/lib/game-client/clan-view';
import type { ClanCommand, ClanMemberView, ClanPublicData, ClanScreenData } from '@/lib/game-client/protocol';
import { FloatingMenu, type FloatingMenuItem, type MenuPoint } from './FloatingMenu';
import { Ornament } from './Cockpit';
import { DiplomacyTab, TreasuryTab } from './ClanTabs';
import { WarPanel, type WarPanelProps } from './WarPanel';

/** Taxa de fundação (DEC-82); o servidor confere. */

type Act = (action: ClanCommand, body?: object) => Promise<void>;
type Browse = () => Promise<{ readonly clans: readonly ClanPublicData[]; readonly total: number } | null>;
type Clan = NonNullable<ClanScreenData['clan']>;
type ClanApp = Clan['applications'][number];

/**
 * Tela de Clã (Manifesto III 2.4; specs 021 e 022). Sem clã: convites, candidatura pendente ou clãs que recrutam, e a
 * fundação. Com clã: Visão Geral (textos, texto interno e recrutamento), Membros, Candidaturas e Ranks.
 */
export function ClanScreen({ me, load, browse, act, reloadKey, war }: { me: string; load(): Promise<ClanScreenData | null>; browse: Browse; act: Act; reloadKey: number; war?: WarPanelProps }) {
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
      {data === null ? (
        <p className="text-sm text-muted-foreground">Carregando o clã…</p>
      ) : data.clan ? (
        <ClanView clan={data.clan} rankId={data.rankId} me={me} browse={browse} act={run} war={war} />
      ) : (
        <NoClan invitations={data.invitations} application={data.application} browse={browse} act={run} />
      )}
    </section>
  );
}

function NoClan({ invitations, application, browse, act }: { invitations: ClanScreenData['invitations']; application: ClanScreenData['application']; browse: Browse; act: Act }) {
  return (
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
      <h2 className="font-headline text-lg font-bold tracking-wide">Clã</h2>
      <p className="text-sm text-muted-foreground">Você não tem clã. Aceite um convite, candidate-se ou funde o seu.</p>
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
      {application ? (
        <div className="space-y-1 rounded border p-2 text-sm">
          <p className="font-medium">{`Candidatura enviada a [${application.tag}] ${application.name}`}</p>
          <p className="text-xs text-muted-foreground">{application.message}</p>
          <Button size="sm" variant="ghost" onClick={() => void act('withdraw')}>
            Retirar
          </Button>
        </div>
      ) : (
        <RecruitingClans browse={browse} act={act} />
      )}
      <FoundForm act={act} />
    </div>
  );
}

function RecruitingClans({ browse, act }: { browse: Browse; act: Act }) {
  const [clans, setClans] = useState<readonly ClanPublicData[]>([]);
  const [target, setTarget] = useState<ClanPublicData | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    void browse().then((res) => setClans((res?.clans ?? []).filter((c) => c.recruiting)));
  }, [browse]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    void act('apply', { clanId: target.id, message }).then(() => {
      setTarget(null);
      setMessage('');
    });
  };
  return (
    <div className="space-y-1 border-t pt-2">
      <h3 className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Clãs que recrutam</h3>
      {clans.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum clã aberto no momento.</p>
      ) : (
        <ul aria-label="Clãs que recrutam" className="space-y-1">
          {clans.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-sm">
              <span className="flex-1 truncate">{`[${c.tag}] ${c.name} · ${c.memberCount} ${c.memberCount === 1 ? 'membro' : 'membros'}`}</span>
              <Button size="sm" variant="outline" onClick={() => setTarget(c)}>
                Candidatar-se
              </Button>
            </li>
          ))}
        </ul>
      )}
      {target ? (
        <form aria-label={`Candidatar-se a ${target.name}`} onSubmit={submit} className="space-y-1 rounded border p-2">
          <Textarea aria-label="Recado da candidatura" placeholder="Escreva um recado curto (até 200 caracteres)" value={message} maxLength={200} onChange={(e) => setMessage(e.target.value)} />
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={message.trim() === ''}>
              Enviar candidatura
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setTarget(null)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : null}
    </div>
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
        {`Fundar · ${formatCoins(gameCost('clanFound'))} moedas`}
      </Button>
    </form>
  );
}

function OverviewTab({ clan, ctx, act }: { clan: Clan; ctx: RankContext; act: Act }) {
  return (
    <>
      {can(ctx, 'EDIT_TEXTS') ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={clan.recruiting} onChange={(e) => void act('recruitment', { open: e.target.checked })} />
          Aberto a candidaturas
        </label>
      ) : null}
      <ClanText label="Descrição" value={clan.description} field="description" editable={can(ctx, 'EDIT_TEXTS')} act={act} />
      <ClanText label="Mensagem do Dia" value={clan.motd} field="motd" editable={can(ctx, 'EDIT_MOTD')} act={act} />
      <ClanText label="Texto interno" value={clan.internalText} field="internalText" editable={can(ctx, 'EDIT_TEXTS')} act={act} />
      <Button variant="ghost" className="w-full" onClick={() => void act('leave')}>
        {clan.members.length === 1 ? 'Sair e desfazer o clã' : 'Sair do clã'}
      </Button>
    </>
  );
}

interface ClanViewProps { clan: Clan; rankId: number | null; me: string; browse: Browse; act: Act; war?: WarPanelProps | undefined }

function ClanView(props: ClanViewProps) {
  const { clan, rankId, me, browse, act, war } = props;
  const ctx: RankContext = { ranks: clan.ranks, viewer: rankId };
  return (
    <>
      <h2 className="font-headline text-lg font-bold tracking-wide">
        <span className="text-accent">{`[${clan.tag}]`}</span> {clan.name}
      </h2>
      <p className="text-xs text-muted-foreground">{`Seu rank: ${rankId === null ? '—' : rankName(clan.ranks, rankId)}`}</p>
      <Tabs defaultValue="overview" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="flex flex-wrap gap-1 h-auto text-[11px]">
          <TabsTrigger value="overview">Geral</TabsTrigger>
          <TabsTrigger value="members">{`Membros (${clan.members.length})`}</TabsTrigger>
          <TabsTrigger value="applications">{`Candidaturas (${clan.applications.length})`}</TabsTrigger>
          <TabsTrigger value="circulars">Circulares</TabsTrigger>
          <TabsTrigger value="diplomacy">Diplomacia</TabsTrigger>
          <TabsTrigger value="treasury">Tesouraria</TabsTrigger>
          <TabsTrigger value="ranks">Ranks</TabsTrigger>
          {war ? <TabsTrigger value="war">Guerra</TabsTrigger> : null}
        </TabsList>
        <TabsContent value="overview" className="space-y-2 overflow-y-auto">
          <OverviewTab clan={clan} ctx={ctx} act={act} />
        </TabsContent>
        <TabsContent value="members" className="min-h-0 space-y-2 overflow-y-auto">
          <Members clan={clan} ctx={ctx} me={me} act={act} />
          {can(ctx, 'INVITE') ? <Invites clan={clan} act={act} /> : null}
        </TabsContent>
        <TabsContent value="applications" className="min-h-0 overflow-y-auto">
          <ApplicationsTab clan={clan} ctx={ctx} act={act} />
        </TabsContent>
        <TabsContent value="circulars" className="min-h-0 space-y-2 overflow-y-auto">
          <CircularsTab clan={clan} ctx={ctx} act={act} />
        </TabsContent>
        <TabsContent value="diplomacy" className="min-h-0 space-y-2 overflow-y-auto">
          <DiplomacyTab clan={clan} ctx={ctx} browse={browse} act={act} />
        </TabsContent>
        <TabsContent value="treasury" className="min-h-0 space-y-2 overflow-y-auto">
          <TreasuryTab clan={clan} ctx={ctx} act={act} />
        </TabsContent>
        <TabsContent value="ranks" className="min-h-0 overflow-y-auto">
          <RanksEditor key={JSON.stringify(clan.ranks)} ctx={ctx} act={act} />
        </TabsContent>
        {war ? (
          <TabsContent value="war" className="flex min-h-0 flex-1 flex-col">
            <WarPanel {...war} myClanId={clan.id} />
          </TabsContent>
        ) : null}
      </Tabs>
    </>
  );
}

function ClanText({ label, value, field, editable, act }: { label: string; value: string; field: 'description' | 'motd' | 'internalText'; editable: boolean; act: Act }) {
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

/** Membros: clicar num nome abre o menu flutuante com as ações permitidas, junto do mouse. */
function Members({ clan, ctx, me, act }: { clan: Clan; ctx: RankContext; me: string; act: Act }) {
  const [menu, setMenu] = useState<{ member: ClanMemberView; at: MenuPoint } | null>(null);
  const close = useCallback(() => setMenu(null), []);
  const items = (m: ClanMemberView): FloatingMenuItem[] =>
    memberMenu(ctx, me, m).map((i) => ({
      key: i.action === 'SET_RANK' ? `rank-${i.rankId}` : i.action,
      label: i.label,
      danger: i.action !== 'SET_RANK',
      onSelect: () => void act('manage', { characterId: m.characterId, action: i.action, ...(i.action === 'SET_RANK' ? { rankId: i.rankId } : {}) }),
    }));
  return (
    <>
      <ul aria-label="Membros" className="space-y-1">
        {clan.members.map((m) => (
          <li key={m.characterId}>
            <button
              type="button"
              aria-label={`Membro ${m.name}`}
              aria-haspopup="menu"
              className="w-full rounded border px-2 py-1 text-left text-sm hover:border-accent/60 hover:bg-accent/10"
              onClick={(e) => setMenu({ member: m, at: { x: e.clientX, y: e.clientY } })}
            >
              <span className="flex items-baseline gap-2">
                <span className="flex-1 truncate font-medium">{m.name}</span>
                <span className="text-xs text-accent">{rankName(clan.ranks, m.rankId)}</span>
              </span>
              <span className="block text-xs text-muted-foreground">{`${memberStatus(m)} · desde ${joinedText(m.joinedAt)}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {menu ? (
        <FloatingMenu at={menu.at} title={menu.member.name} items={items(menu.member)} onClose={close}>
          {items(menu.member).length === 0 ? <p className="px-3 py-2 text-xs text-muted-foreground">Nenhuma ação para você aqui.</p> : null}
        </FloatingMenu>
      ) : null}
    </>
  );
}

type DraftRank = { id?: number; name: string; perms: number };

/** Ranks: a hierarquia inteira à vista; os de baixo do seu, editáveis (nome, permissões, ordem, novo, apagar). */
function RanksEditor({ ctx, act }: { ctx: RankContext; act: Act }) {
  const fixed = ctx.ranks.slice(0, ctx.ranks.length - editableRanks(ctx).length);
  const [draft, setDraft] = useState<DraftRank[]>(() => editableRanks(ctx).map((r) => ({ ...r })));
  const editing = can(ctx, 'MANAGE_RANKS');
  const set = (i: number, patch: Partial<DraftRank>) => setDraft((d) => d.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, by: number) => setDraft((d) => (i + by < 0 || i + by >= d.length ? d : d.map((r, j) => (j === i ? d[i + by]! : j === i + by ? d[i]! : r))));
  return (
    <div className="space-y-2">
      <ol aria-label="Hierarquia" className="space-y-1 text-sm">
        {fixed.map((r) => (
          <li key={r.id} className="rounded border border-dashed px-2 py-1 text-muted-foreground">{`${r.name}${r.id === FOUNDER_RANK ? ' · tudo' : ''}`}</li>
        ))}
      </ol>
      {editing ? (
        <>
          {draft.map((r, i) => (
            <RankRow key={r.id ?? `novo-${i}`} rank={r} grant={grantable(ctx)} onChange={(patch) => set(i, patch)} onMove={(by) => move(i, by)} onRemove={() => setDraft((d) => d.filter((_, j) => j !== i))} />
          ))}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={fixed.length + draft.length >= MAX_RANKS} onClick={() => setDraft((d) => [...d, { name: 'Novo rank', perms: 0 }])}>
              Novo rank
            </Button>
            <Button size="sm" onClick={() => void act('ranks', { ranks: draft })}>
              Salvar ranks
            </Button>
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Só quem tem “Gerir ranks” muda a hierarquia.</p>
      )}
    </div>
  );
}

function RankRow({ rank, grant, onChange, onMove, onRemove }: { rank: DraftRank; grant: readonly ClanPermission[]; onChange(p: Partial<DraftRank>): void; onMove(by: number): void; onRemove(): void }) {
  return (
    <fieldset aria-label={`Rank ${rank.name}`} className="space-y-1 rounded border px-2 py-1">
      <div className="flex gap-1">
        <Input aria-label="Nome do rank" value={rank.name} maxLength={30} onChange={(e) => onChange({ name: e.target.value })} />
        <Button size="sm" variant="ghost" aria-label="Subir" onClick={() => onMove(-1)}>
          ↑
        </Button>
        <Button size="sm" variant="ghost" aria-label="Descer" onClick={() => onMove(1)}>
          ↓
        </Button>
        <Button size="sm" variant="ghost" aria-label="Apagar rank" onClick={onRemove}>
          ✕
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-x-2 text-xs">
        {grant.map((p) => (
          <label key={p} className="flex items-center gap-1">
            <input type="checkbox" checked={(rank.perms & permissionBit(p)) !== 0} onChange={(e) => onChange({ perms: e.target.checked ? rank.perms | permissionBit(p) : rank.perms & ~permissionBit(p) })} />
            {PERMISSION_LABEL[p]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ApplicationRow({ app, canAccept, onPick }: { app: ClanApp; canAccept: boolean; onPick(app: ClanApp, at: MenuPoint): void }) {
  const details = (
    <>
      <span className="block font-medium">{app.name}</span>
      <span className="block text-xs text-muted-foreground">{`${app.message} · ${joinedText(app.at)}`}</span>
    </>
  );
  if (!canAccept) return <div className="rounded border px-2 py-1 text-sm">{details}</div>;
  return (
    <button
      type="button"
      aria-label={`Candidatura ${app.name}`}
      aria-haspopup="menu"
      className="w-full rounded border px-2 py-1 text-left text-sm hover:border-accent/60 hover:bg-accent/10"
      onClick={(e) => onPick(app, { x: e.clientX, y: e.clientY })}
    >
      {details}
    </button>
  );
}

function ApplicationsTab({ clan, ctx, act }: { clan: Clan; ctx: RankContext; act: Act }) {
  const [menu, setMenu] = useState<{ app: ClanApp; at: MenuPoint } | null>(null);
  const close = useCallback(() => setMenu(null), []);
  const canAccept = can(ctx, 'ACCEPT_APPLICATIONS');
  const items = (a: ClanApp): FloatingMenuItem[] => [
    { key: 'accept', label: 'Aceitar', onSelect: () => void act('application', { characterId: a.characterId, accept: true }) },
    { key: 'decline', label: 'Recusar', danger: true, onSelect: () => void act('application', { characterId: a.characterId, accept: false }) },
  ];
  if (clan.applications.length === 0) return <p className="text-xs text-muted-foreground">Nenhuma candidatura pendente.</p>;
  return (
    <>
      <ul aria-label="Candidaturas" className="space-y-1">
        {clan.applications.map((a) => (
          <li key={a.characterId}>
            <ApplicationRow app={a} canAccept={canAccept} onPick={(app, at) => setMenu({ app, at })} />
          </li>
        ))}
      </ul>
      {menu ? <FloatingMenu at={menu.at} title={menu.app.name} items={items(menu.app)} onClose={close} /> : null}
    </>
  );
}

function CircularsTab({ clan, ctx, act }: { clan: Clan; ctx: RankContext; act: Act }) {
  const [body, setBody] = useState('');
  const canSend = can(ctx, 'CIRCULAR');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void act('circular', { body }).then(() => setBody(''));
  };
  return (
    <div className="space-y-2">
      {canSend ? (
        <form aria-label="Nova circular" onSubmit={submit} className="space-y-1">
          <Textarea aria-label="Texto da circular" placeholder="Mensagem a todos os membros (até 1.000 caracteres)" value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
          <Button size="sm" type="submit" disabled={body.trim() === ''}>
            Enviar circular
          </Button>
        </form>
      ) : null}
      {clan.circulars.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhuma circular ainda.</p>
      ) : (
        <ul aria-label="Circulares" className="space-y-1">
          {clan.circulars.map((c) => (
            <li key={c.id} className="rounded border px-2 py-1 text-sm">
              <span className="block text-xs text-muted-foreground">{`${c.authorName} · ${joinedText(c.at)}`}</span>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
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
