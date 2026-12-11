'use client';
/**
 * Tela Social: Chat Regional e Chat de Clã (spec 034 FR-005; DEC-55 tela única com lista rolável interna).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ChatChannel, ChatMessageData } from '@/lib/game-client/protocol';

interface SocialScreenProps {
  load(channel: ChatChannel): Promise<readonly ChatMessageData[] | null>;
  send(channel: ChatChannel, body: string): Promise<boolean>;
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

export function SocialScreen({ load, send }: SocialScreenProps) {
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
