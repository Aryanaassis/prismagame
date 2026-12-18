'use client';
/**
 * A conversa com o Relicário (Manifesto V 2.3; spec 082): a fala do NPC e as respostas do jogador. O servidor diz a
 * fala seguinte, dá o presente e começa a missão; a resposta que pede uma skill que falta vem apagada, com o motivo.
 */
import { useEffect, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { itemName } from '@/lib/game-client/inventory-view';
import { formatSkill, skillLabel } from '@/lib/game-client/view-model';
import type { Catalog, DialogSummaryData, TalkNodeData, TalkResultData } from '@/lib/game-client/protocol';

export interface TalkWindowProps {
  readonly merchantId: string;
  readonly merchantName: string;
  readonly catalog: Catalog;
  loadDialogs(): Promise<readonly DialogSummaryData[]>;
  talk(dialogId: string, answer?: { nodeId: string; option: number }): Promise<TalkResultData | null>;
  onClose(): void;
}

/** O que a última resposta fez: o presente, a missão aceita ou o teste de skill que falhou. */
function outcomeText(r: TalkResultData, catalog: Catalog): string | null {
  if (r.gave) return `Recebeu ${r.gave.quantity} ${itemName(r.gave.itemId, catalog)}.`;
  if (r.started) return 'Missão aceita. Veja no Diário (J).';
  return r.failed ? 'Não deu certo: falta perícia.' : null;
}

/** O estado da conversa: os assuntos, a fala da vez e o que a última resposta fez. */
function useConversation({ merchantId, catalog, loadDialogs, talk, onClose }: TalkWindowProps) {
  const [dialogs, setDialogs] = useState<readonly DialogSummaryData[] | null>(null);
  const [node, setNode] = useState<TalkNodeData | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    void loadDialogs().then((all) => {
      const mine = all.filter((d) => d.merchantId === merchantId);
      setDialogs(mine);
      if (mine.length === 1) void talk(mine[0]!.id).then((r) => setNode(r?.node ?? null));
    });
    // abre uma vez por Relicário
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchantId]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  const start = (id: string) => void talk(id).then((r) => { setNote(null); setNode(r?.node ?? null); });
  const answer = (option: number) => {
    if (!node) return;
    void talk(node.dialogId, { nodeId: node.nodeId, option }).then((r) => {
      if (!r) return;
      const said = outcomeText(r, catalog);
      setNote(said);
      // sem fala seguinte nem nada a contar, a conversa acabou
      if (!r.node && !said) onClose();
      setNode(r.node);
    });
  };
  return { dialogs, node, note, start, answer };
}

function NodeBody({ node, onAnswer }: { node: TalkNodeData; onAnswer(option: number): void }) {
  return (
    <>
      <p className="whitespace-pre-line text-sm leading-relaxed text-amber-50">{node.text}</p>
      <ol aria-label="Respostas" className="space-y-1">
        {node.options.map((o, i) => (
          <li key={i}>
            <button type="button" disabled={!o.enabled} onClick={() => onAnswer(i)} className="w-full rounded border border-amber-800/60 px-2 py-1.5 text-left text-sm text-amber-100 hover:bg-amber-500/15 disabled:cursor-not-allowed disabled:opacity-50">
              {i + 1}. {o.text}{o.need ? <span className="ml-1 text-xs text-muted-foreground">(pede {skillLabel(o.need.skillId)} {formatSkill(o.need.min)})</span> : null}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function Topics({ dialogs, onStart }: { dialogs: readonly DialogSummaryData[] | null; onStart(id: string): void }) {
  if (dialogs === null) return <p className="text-sm text-muted-foreground">…</p>;
  if (dialogs.length === 0) return <p className="text-sm text-muted-foreground">O Relicário não tem o que dizer agora.</p>;
  return <ul aria-label="Assuntos" className="space-y-1">{dialogs.map((d) => <li key={d.id}><Button type="button" variant="outline" className="w-full justify-start" onClick={() => onStart(d.id)}>{d.title}</Button></li>)}</ul>;
}

export function TalkWindow(props: TalkWindowProps) {
  const { merchantName, onClose } = props;
  const { dialogs, node, note, start, answer } = useConversation(props);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-2 sm:items-center" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-label={`Conversa: ${merchantName}`} className="w-full max-w-md space-y-3 rounded-lg border-2 border-amber-700/70 bg-[#1b1612] p-3 shadow-2xl">
        <header className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-headline text-lg font-bold text-amber-100"><MessageCircle className="h-4 w-4" aria-hidden="true" />{merchantName}</h2>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Fechar conversa" onClick={onClose}><X className="h-4 w-4" aria-hidden="true" /></Button>
        </header>
        {note ? <p role="status" className="rounded bg-amber-500/15 px-2 py-1 text-sm text-amber-100">{note}</p> : null}
        {node ? <NodeBody node={node} onAnswer={answer} /> : <Topics dialogs={dialogs} onStart={start} />}
      </section>
    </div>
  );
}
