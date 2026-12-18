'use client';
/**
 * Missões do jogador (spec 078 FR-006): em curso, com o objetivo da vez e o botão "Avançar"; disponíveis, com onde
 * aceitar e o que falta; concluídas. O servidor confere tudo de novo a cada clique.
 */
import { useCallback, useEffect, useState } from 'react';
import { Check, Flag, ScrollText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Catalog, CharacterState, QuestBoardData, QuestViewData } from '@/lib/game-client/protocol';
import { blockText, objectiveProgress, objectiveText, rewardText } from '@/lib/game-client/quest-view';

export interface QuestsPanelProps {
  load(): Promise<QuestBoardData | null>;
  act(questId: string, action: 'accept' | 'advance' | 'abandon'): Promise<void>;
  character: Pick<CharacterState, 'inventory'>;
  catalog: Catalog | null;
  /** Muda quando chega aviso de missão concluída ou o personagem muda: relê o quadro. */
  reloadKey?: unknown;
}

function Active({ view, props, run }: { view: QuestViewData; props: QuestsPanelProps; run(action: 'advance' | 'abandon'): void }) {
  const { quest, step = 0, count = 0, ready } = view;
  return (
    <li aria-label={`Em curso: ${quest.title}`} className="space-y-1 rounded border border-amber-700/50 px-2 py-1.5 text-sm">
      <p className="font-headline font-bold">{quest.title}</p>
      <ol className="space-y-0.5 text-xs">
        {quest.objectives.map((o, i) => {
          const progress = i === step ? objectiveProgress(o, count, props.character.inventory) : null;
          return (
            <li key={i} className={i < step ? 'text-muted-foreground line-through' : i === step ? 'text-foreground' : 'text-muted-foreground'}>
              {i < step ? <Check className="mr-1 inline h-3 w-3" aria-hidden="true" /> : <span className="mr-1">{i + 1}.</span>}
              {objectiveText(o, props.catalog)}{progress ? ` · ${progress}` : ''}
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-amber-200/80">{`Recompensa: ${rewardText(quest.rewards, props.catalog)}`}</p>
      <div className="flex justify-end gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => run('abandon')}>Desistir</Button>
        <Button size="sm" variant={ready ? 'default' : 'secondary'} disabled={!ready} aria-label={`Avançar: ${quest.title}`} onClick={() => run('advance')}>{step + 1 >= quest.objectives.length ? 'Concluir' : 'Avançar'}</Button>
      </div>
    </li>
  );
}

function Available({ view, props, titleOf, run }: { view: QuestViewData; props: QuestsPanelProps; titleOf(id: string): string; run(): void }) {
  const { quest } = view;
  const why = blockText(view.block, quest, props.catalog, titleOf);
  return (
    <li aria-label={`Disponível: ${quest.title}`} className="space-y-1 rounded border px-2 py-1.5 text-sm">
      <p className="font-headline font-bold">{quest.title}</p>
      {quest.intro ? <p className="whitespace-pre-wrap text-xs italic text-muted-foreground">{quest.intro}</p> : null}
      <p className="text-xs text-amber-200/80">{`Recompensa: ${rewardText(quest.rewards, props.catalog)}`}</p>
      <div className="flex items-center justify-end gap-2">
        {why ? <span className="flex-1 text-xs text-muted-foreground">{why}</span> : null}
        <Button size="sm" variant={why ? 'secondary' : 'default'} disabled={why !== null} aria-label={`Aceitar: ${quest.title}`} onClick={run}>Aceitar</Button>
      </div>
    </li>
  );
}

/** O título de uma missão que o quadro conhece (para "concluir X"); o id, se não conhece. */
const titleOf = (data: QuestBoardData) => (id: string): string => [...data.available, ...data.active].find((v) => v.quest.id === id)?.quest.title ?? data.done.find((d) => d.id === id)?.title ?? id;

export function QuestsPanel(props: QuestsPanelProps) {
  const { load, act, reloadKey } = props;
  const [data, setData] = useState<QuestBoardData | null>(null);
  const reload = useCallback(async () => setData(await load()), [load]);
  useEffect(() => { void reload(); }, [reload, reloadKey]);
  const run = (questId: string, action: 'accept' | 'advance' | 'abandon') => void act(questId, action).then(reload);
  if (!data) return <p className="text-xs text-muted-foreground">Carregando…</p>;
  return (
    <section aria-label="Missões" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      <h3 className="flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-muted-foreground"><Flag className="h-3.5 w-3.5" aria-hidden="true" />Em curso</h3>
      <ul aria-label="Missões em curso" className="space-y-1.5">
        {data.active.length === 0 ? <li className="text-xs text-muted-foreground">Nenhuma missão em curso.</li> : data.active.map((v) => <Active key={v.quest.id} view={v} props={props} run={(a) => run(v.quest.id, a)} />)}
      </ul>
      <h3 className="flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] text-muted-foreground"><ScrollText className="h-3.5 w-3.5" aria-hidden="true" />Disponíveis</h3>
      <ul aria-label="Missões disponíveis" className="space-y-1.5">
        {data.available.length === 0 ? <li className="text-xs text-muted-foreground">Nenhuma por agora.</li> : data.available.map((v) => <Available key={v.quest.id} view={v} props={props} titleOf={titleOf(data)} run={() => run(v.quest.id, 'accept')} />)}
      </ul>
      {data.done.length > 0 ? <p className="text-xs text-muted-foreground">{`Concluídas: ${data.done.map((d) => d.title).join(', ')}`}</p> : null}
    </section>
  );
}
