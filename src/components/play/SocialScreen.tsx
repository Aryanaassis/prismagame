'use client';
/**
 * Tela Social: Chat Regional e Chat de Clã (spec 034 FR-005; DEC-55 tela única com lista rolável interna).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ChatChannel, ChatMessageData } from '@/lib/game-client/protocol';
import { CitiesPanel, type CitiesPanelProps } from './CitiesPanel';
import { P2pMarketPanel, type P2pMarketPanelProps } from './P2pMarketPanel';
import { RankingPanel, type RankingPanelProps } from './RankingPanel';
import { FriendsPanel, MailPanel, type Compose } from './MailFriends';
import { ContractsPanel, type ContractsPanelProps } from './ContractsPanel';
import type { SocialActions } from '@/hooks/useSocial';

interface ChatProps {
  load(channel: ChatChannel): Promise<readonly ChatMessageData[] | null>;
  send(channel: ChatChannel, body: string): Promise<boolean>;
}

interface SocialScreenProps extends ChatProps {
  /** Spec 036: sem eles, a tela mostra só o chat. */
  cities?: CitiesPanelProps;
  market?: P2pMarketPanelProps;
  /** Spec 022 FR-007: ranking e página pública do clã. */
  ranking?: RankingPanelProps;
  /** Spec 076: correio e amigos; `compose` abre uma carta (vinda do mapa), `reloadKey` relê ao chegar aviso. */
  social?: { readonly actions: SocialActions; readonly compose: Compose | null; readonly reloadKey: number; write(to: string): void };
  /** Spec 077: o edital dos Relicários. */
  contracts?: ContractsPanelProps;
}

type SocialTab = 'chat' | 'mail' | 'friends' | 'contracts' | 'cities' | 'market' | 'ranking';
const TABS: readonly [SocialTab, string][] = [['chat', 'Chat'], ['mail', 'Correio'], ['friends', 'Amigos'], ['contracts', 'Contratos'], ['cities', 'Cidades'], ['market', 'Mercado'], ['ranking', 'Ranking']];

const shown = (id: SocialTab, { cities, market, ranking, social, contracts }: SocialScreenProps): boolean => id === 'chat' || Boolean({ cities, market, ranking, contracts, mail: social, friends: social }[id]);

/** Tela Social (Manifesto III 2.1): Chat | Correio | Amigos | Cidades | Mercado | Ranking, uma por vez (DEC-55). */
export function SocialScreen(props: SocialScreenProps) {
  const { load, send, cities, market, ranking, social } = props;
  const [tab, setTab] = useState<SocialTab>('chat');
  useEffect(() => { if (social?.compose) setTab('mail'); }, [social?.compose]);
  if (!cities && !market && !ranking && !social && !props.contracts) return <ChatScreen load={load} send={send} />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div role="tablist" aria-label="Seções sociais" className="flex flex-wrap gap-1">
        {TABS.filter(([id]) => shown(id, props)).map(([id, label]) => (
          <Button key={id} type="button" size="sm" role="tab" aria-selected={tab === id} variant={tab === id ? 'secondary' : 'ghost'} onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>
      <TabBody tab={tab} {...props} />
    </div>
  );
}

/** O conteúdo da seção escolhida. */
function TabBody(props: SocialScreenProps & { tab: SocialTab }) {
  const { tab, cities, market, ranking, social } = props;
  if (tab === 'mail' && social) return <MailPanel actions={social.actions} compose={social.compose} reloadKey={social.reloadKey} />;
  if (tab === 'friends' && social) return <FriendsPanel actions={social.actions} reloadKey={social.reloadKey} onWrite={social.write} />;
  if (tab === 'contracts' && props.contracts) return <ContractsPanel {...props.contracts} />;
  if (tab === 'cities' && cities) return <CitiesPanel {...cities} />;
  if (tab === 'market' && market) return <P2pMarketPanel {...market} />;
  if (tab === 'ranking' && ranking) return <RankingPanel {...ranking} />;
  return <ChatScreen load={props.load} send={props.send} />;
}

function ChatFeed({ messages, loading }: { messages: readonly ChatMessageData[]; loading: boolean }) {
  return (
    <div aria-label="Mensagens do chat" className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto rounded-md border bg-background/60 p-2 text-sm">
      {messages.length === 0 ? (
        <p className="text-xs text-muted-foreground">{loading ? 'Carregando…' : 'Nenhuma mensagem neste canal ainda.'}</p>
      ) : (
        messages.map((m) => (
          <div key={m.id} className="leading-snug">
            <span className="font-semibold text-amber-300">{m.authorName}: </span>
            <span className="break-words text-foreground">{m.body}</span>
          </div>
        ))
      )}
    </div>
  );
}

function ChatScreen({ load, send }: ChatProps) {
  const [channel, setChannel] = useState<ChatChannel>('local');
  const [messages, setMessages] = useState<readonly ChatMessageData[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async (ch: ChatChannel) => {
    setLoading(true);
    const list = await load(ch);
    setMessages(list ?? []);
    setLoading(false);
  }, [load]);

  useEffect(() => { void refresh(channel); }, [channel, refresh]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !(await send(channel, text))) return;
    setDraft('');
    await refresh(channel);
  };

  return (
    <section aria-label="Social e Chat" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Canais de chat" className="flex gap-1">
          <Button type="button" size="sm" variant={channel === 'local' ? 'default' : 'outline'} role="tab" aria-selected={channel === 'local'} onClick={() => setChannel('local')}>
            Região
          </Button>
          <Button type="button" size="sm" variant={channel === 'clan' ? 'default' : 'outline'} role="tab" aria-selected={channel === 'clan'} onClick={() => setChannel('clan')}>
            Clã
          </Button>
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label="Atualizar chat" onClick={() => void refresh(channel)} disabled={loading}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>
      <ChatFeed messages={messages} loading={loading} />
      <form onSubmit={(e) => void submit(e)} className="flex gap-1.5">
        <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder={channel === 'local' ? 'Falar na região…' : 'Falar no clã…'} aria-label="Mensagem de chat" className="h-9 min-w-0 flex-1 rounded-md border bg-background px-2.5 text-sm" />
        <Button type="submit" size="sm" aria-label="Enviar mensagem" disabled={draft.trim().length === 0}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </section>
  );
}
