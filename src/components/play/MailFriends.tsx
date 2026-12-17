'use client';
/** Correio e Amigos da tela Social (spec 076 FR-006): cartas só de texto, amigos com o estado de conexão e bloqueio. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Ban, Check, Mail, MailOpen, PenLine, Reply, Trash2, UserMinus, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SocialActions } from '@/hooks/useSocial';
import type { FriendData, FriendsData, LetterData, MailboxData } from '@/lib/game-client/protocol';

const inputClass = 'h-8 min-w-0 rounded-md border bg-background px-2 text-sm';

export type MailActions = Pick<SocialActions, 'loadMail' | 'sendLetter' | 'readLetter' | 'deleteLetter'>;
export type FriendActions = Pick<SocialActions, 'loadFriends' | 'requestFriend' | 'acceptFriend' | 'dropFriend' | 'blockCharacter' | 'unblockCharacter'>;

/** A quem escrever, vindo de fora (o menu do mapa ou a lista de amigos); cada `seq` novo abre a carta uma vez. */
export interface Compose {
  readonly to: string;
  readonly subject?: string;
  readonly seq: number;
}

const when = (at: number) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function Writer({ draft, onSend, onCancel }: { draft: Compose; onSend(to: string, subject: string, body: string): Promise<boolean>; onCancel(): void }) {
  const [to, setTo] = useState(draft.to);
  const [subject, setSubject] = useState(draft.subject ?? '');
  const [body, setBody] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await onSend(to.trim(), subject.trim(), body.trim())) onCancel();
  };
  return (
    <form aria-label="Nova carta" onSubmit={(e) => void submit(e)} className="flex min-h-0 flex-1 flex-col gap-1.5">
      <input aria-label="Para" placeholder="Para (nome do personagem)" value={to} maxLength={50} onChange={(e) => setTo(e.target.value)} className={inputClass} />
      <input aria-label="Assunto" placeholder="Assunto" value={subject} maxLength={60} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
      <textarea aria-label="Texto da carta" placeholder="Escreva a carta… (só texto: itens viajam com quem os carrega)" value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} className="min-h-28 flex-1 resize-none rounded-md border bg-background p-2 text-sm" />
      <div className="flex justify-end gap-1.5">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancelar</Button>
        <Button type="submit" size="sm" disabled={!to.trim() || !subject.trim() || !body.trim()}>Enviar</Button>
      </div>
    </form>
  );
}

function LetterView({ letter, onReply, onDelete, onBack }: { letter: LetterData; onReply(): void; onDelete(): void; onBack(): void }) {
  return (
    <article aria-label={`Carta: ${letter.subject}`} className="flex min-h-0 flex-1 flex-col gap-1.5">
      <header className="text-sm">
        <h3 className="font-headline font-bold">{letter.subject}</h3>
        <p className="text-xs text-muted-foreground">{`De ${letter.fromName} · ${when(letter.sentAt)}`}</p>
      </header>
      <p className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap rounded-md border bg-background/60 p-2 text-sm">{letter.body}</p>
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={onBack}>Voltar</Button>
        <Button size="sm" variant="ghost" aria-label="Apagar carta" onClick={onDelete}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
        {letter.fromId ? <Button size="sm" onClick={onReply}><Reply className="mr-1 h-4 w-4" aria-hidden="true" />Responder</Button> : null}
      </div>
    </article>
  );
}

function LetterList({ box, onOpen }: { box: MailboxData; onOpen(letter: LetterData): void }) {
  if (box.letters.length === 0) return <p className="text-xs text-muted-foreground">Nenhuma carta.</p>;
  return (
    <ul aria-label="Cartas" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
      {box.letters.map((l) => (
        <li key={l.id}>
          <button type="button" onClick={() => onOpen(l)} className="flex w-full items-center gap-2 rounded border px-2 py-1.5 text-left text-sm hover:bg-muted">
            {l.readAt === null ? <Mail className="h-4 w-4 shrink-0 text-amber-300" aria-label="não lida" /> : <MailOpen className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <span className={`min-w-0 flex-1 truncate ${l.readAt === null ? 'font-semibold' : ''}`}>{l.subject}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{l.fromName}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A caixa de cartas: lista, leitura, resposta e escrita. Relê quando chega carta (`reloadKey`). */
export function MailPanel({ actions, compose, reloadKey = 0 }: { actions: MailActions; compose?: Compose | null; reloadKey?: number }) {
  const [box, setBox] = useState<MailboxData | null>(null);
  const [open, setOpen] = useState<LetterData | null>(null);
  const [draft, setDraft] = useState<Compose | null>(null);
  const reload = useCallback(async () => setBox(await actions.loadMail()), [actions]);
  useEffect(() => { void reload(); }, [reload, reloadKey]);
  useEffect(() => { if (compose) { setOpen(null); setDraft(compose); } }, [compose]);
  const read = (letter: LetterData) => {
    setOpen(letter);
    if (letter.readAt === null) void actions.readLetter(letter.id).then(reload);
  };
  const remove = (letter: LetterData) => { setOpen(null); void actions.deleteLetter(letter.id).then(reload); };
  const write = (next: Compose) => { setOpen(null); setDraft(next); };
  return (
    <section aria-label="Correio" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{box ? `${box.unread} não lida${box.unread === 1 ? '' : 's'} · guarda as 100 mais novas` : 'Carregando…'}</p>
        {draft ? null : <Button size="sm" onClick={() => write({ to: '', seq: 0 })}><PenLine className="mr-1 h-4 w-4" aria-hidden="true" />Escrever</Button>}
      </div>
      {draft ? <Writer key={draft.seq} draft={draft} onSend={actions.sendLetter} onCancel={() => setDraft(null)} /> : null}
      {!draft && open ? <LetterView letter={open} onBack={() => setOpen(null)} onDelete={() => remove(open)} onReply={() => write({ to: open.fromName, subject: `Re: ${open.subject}`.slice(0, 60), seq: open.id })} /> : null}
      {!draft && !open && box ? <LetterList box={box} onOpen={read} /> : null}
    </section>
  );
}

const STATUS_TEXT: Readonly<Record<FriendData['status'], string>> = { FRIEND: '', INCOMING: 'quer ser seu amigo', OUTGOING: 'pedido enviado' };

function FriendRow({ friend, actions, onWrite, after }: { friend: FriendData; actions: FriendActions; onWrite(name: string): void; after(p: Promise<boolean>): void }) {
  const { characterId: id, name, status, online } = friend;
  return (
    <li className="flex items-center gap-2 rounded border px-2 py-1 text-sm">
      <span aria-label={online ? 'conectado' : 'desconectado'} className={`h-2 w-2 shrink-0 rounded-full ${online ? 'bg-emerald-400' : 'bg-muted-foreground/40'}`} />
      <span className="min-w-0 flex-1 truncate">{name}<span className="ml-1.5 text-xs text-muted-foreground">{STATUS_TEXT[status]}</span></span>
      {status === 'INCOMING' ? <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Aceitar ${name}`} onClick={() => after(actions.acceptFriend(id))}><Check className="h-4 w-4" aria-hidden="true" /></Button> : null}
      {status === 'FRIEND' ? <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Escrever a ${name}`} onClick={() => onWrite(name)}><PenLine className="h-4 w-4" aria-hidden="true" /></Button> : null}
      <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={status === 'FRIEND' ? `Desfazer amizade com ${name}` : status === 'INCOMING' ? `Recusar ${name}` : `Cancelar pedido a ${name}`} onClick={() => after(actions.dropFriend(id))}>
        {status === 'FRIEND' ? <UserMinus className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
      </Button>
      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" aria-label={`Bloquear ${name}`} onClick={() => after(actions.blockCharacter(name))}><Ban className="h-4 w-4" aria-hidden="true" /></Button>
    </li>
  );
}

function NameForm({ label, button, onSubmit }: { label: string; button: string; onSubmit(name: string): Promise<boolean> }) {
  const [name, setName] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await onSubmit(name.trim())) setName('');
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="flex gap-1.5">
      <input aria-label={label} placeholder="Nome do personagem" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} className={`${inputClass} flex-1`} />
      <Button type="submit" size="sm" disabled={!name.trim()}>{button}</Button>
    </form>
  );
}

/** Amigos, pedidos e bloqueados. Do amigo, só o nome e se está conectado. */
export function FriendsPanel({ actions, onWrite, reloadKey = 0 }: { actions: FriendActions; onWrite(name: string): void; reloadKey?: number }) {
  const [data, setData] = useState<FriendsData | null>(null);
  const reload = useCallback(async () => setData(await actions.loadFriends()), [actions]);
  useEffect(() => { void reload(); }, [reload, reloadKey]);
  const after = (p: Promise<boolean>) => void p.then(reload);
  const ask = async (name: string) => { const ok = await actions.requestFriend(name); await reload(); return ok; };
  const block = async (name: string) => { const ok = await actions.blockCharacter(name); await reload(); return ok; };
  return (
    <section aria-label="Amigos" className="flex min-h-0 flex-1 flex-col gap-2">
      <NameForm label="Pedir amizade a" button="Pedir" onSubmit={ask} />
      <ul aria-label="Lista de amigos" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {data && data.friends.length === 0 ? <li className="text-xs text-muted-foreground">Nenhum amigo ainda. Peça pelo nome ou pelo menu de quem estiver no mapa.</li> : null}
        {data?.friends.map((f) => <FriendRow key={f.characterId} friend={f} actions={actions} onWrite={onWrite} after={after} />)}
      </ul>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground">{`Bloqueados (${data?.blocked.length ?? 0}): não recebe cartas nem pedidos deles`}</summary>
        <div className="mt-1.5 space-y-1.5">
          <NameForm label="Bloquear" button="Bloquear" onSubmit={block} />
          <ul aria-label="Bloqueados" className="space-y-1">
            {data?.blocked.map((b) => (
              <li key={b.characterId} className="flex items-center gap-2 rounded border px-2 py-1">
                <span className="flex-1 truncate">{b.name}</span>
                <Button size="sm" variant="ghost" className="h-7" aria-label={`Desbloquear ${b.name}`} onClick={() => after(actions.unblockCharacter(b.characterId))}><UserPlus className="mr-1 h-4 w-4" aria-hidden="true" />Desbloquear</Button>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </section>
  );
}
