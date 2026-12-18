'use client';
/** Tela do Diário: os acontecimentos e as missões (spec 078 FR-006), uma aba de cada vez (DEC-55). */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { JournalEntry } from '@/lib/game-client/journal';
import { JournalPanel } from './ActivityPanels';
import { QuestsPanel, type QuestsPanelProps } from './QuestsPanel';

export function JournalScreen({ entries, quests }: { entries: readonly JournalEntry[]; quests?: QuestsPanelProps }) {
  const [tab, setTab] = useState<'journal' | 'quests'>('journal');
  if (!quests) return <JournalPanel entries={entries} />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div role="tablist" aria-label="Seções do diário" className="flex gap-1">
        <Button type="button" size="sm" role="tab" aria-selected={tab === 'journal'} variant={tab === 'journal' ? 'secondary' : 'ghost'} onClick={() => setTab('journal')}>Diário</Button>
        <Button type="button" size="sm" role="tab" aria-selected={tab === 'quests'} variant={tab === 'quests' ? 'secondary' : 'ghost'} onClick={() => setTab('quests')}>Missões</Button>
      </div>
      {tab === 'journal' ? <JournalPanel entries={entries} /> : <QuestsPanel {...quests} />}
    </div>
  );
}
