'use client';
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
import type { ClanCommand, ClanMemberView, ClanScreenData } from '@/lib/game-client/protocol';
import { FloatingMenu, type FloatingMenuItem, type MenuPoint } from './FloatingMenu';
import { Ornament } from './Cockpit';

/** Taxa de fundação (DEC-82); o servidor confere. */
const FOUND_COST = 100;

type Act = (action: ClanCommand, body?: object) => Promise<void>;
type Clan = NonNullable<ClanScreenData['clan']>;

/**
 * Tela de Clã (Manifesto III 2.4; spec 021 FR-005). Sem clã: os convites recebidos e a fundação. Com clã: Visão Geral
 * (nome, tag, descrição e Mensagem do Dia), Membros (clicar abre o menu flutuante de ações) e Ranks (spec 022). Relê a cada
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
      {data === null ? <p className="text-sm text-muted-foreground">Carregando o clã…</p> : data.clan ? <ClanView clan={data.clan} rankId={data.rankId} me={me} act={run} /> : <NoClan invitations={data.invitations} act={run} />}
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

function ClanView({ clan, rankId, me, act }: { clan: Clan; rankId: number | null; me: string; act: Act }) {
  const ctx: RankContext = { ranks: clan.ranks, viewer: rankId };
  return (
    <>
      <h2 className="font-headline text-lg font-bold tracking-wide">
        <span className="text-accent">{`[${clan.tag}]`}</span> {clan.name}
      </h2>
      <p className="text-xs text-muted-foreground">{`Seu rank: ${rankId === null ? '—' : rankName(clan.ranks, rankId)}`}</p>
      <Tabs defaultValue="overview" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="grid grid-cols-3">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="members">{`Membros (${clan.members.length})`}</TabsTrigger>
          <TabsTrigger value="ranks">Ranks</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-2 overflow-y-auto">
          <ClanText label="Descrição" value={clan.description} field="description" editable={can(ctx, 'EDIT_TEXTS')} act={act} />
          <ClanText label="Mensagem do Dia" value={clan.motd} field="motd" editable={can(ctx, 'EDIT_MOTD')} act={act} />
          <Button variant="ghost" className="w-full" onClick={() => void act('leave')}>
            {clan.members.length === 1 ? 'Sair e desfazer o clã' : 'Sair do clã'}
          </Button>
        </TabsContent>
        <TabsContent value="members" className="min-h-0 space-y-2 overflow-y-auto">
          <Members clan={clan} ctx={ctx} me={me} act={act} />
          {can(ctx, 'INVITE') ? <Invites clan={clan} act={act} /> : null}
        </TabsContent>
        <TabsContent value="ranks" className="min-h-0 overflow-y-auto">
          <RanksEditor key={JSON.stringify(clan.ranks)} ctx={ctx} act={act} />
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
