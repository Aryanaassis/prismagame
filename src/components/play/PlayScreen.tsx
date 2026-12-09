'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AccountPanel } from './AccountPanel';
import type { GameSession } from '@/hooks/useGame';
import type { Tile } from '@/lib/game-client/protocol';
import { AuthPanel } from './AuthPanel';
import { CharacterPicker } from './CharacterPicker';
import { HexMap } from './HexMap';
import { InventoryPanel, SkillsPanel, TileMenu } from './SidePanels';
import { ActiveActions, JournalPanel, Notifications } from './ActivityPanels';
import { journalEntry, type JournalEntry } from '@/lib/game-client/journal';

/** Relógio de parede para a contagem regressiva (só exibição; o servidor decide o fim da ação). */
function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function ErrorBanner({ message, onDismiss }: { message: string | null; onDismiss(): void }) {
  if (!message) return null;
  return (
    <div role="alert" className="mx-auto mb-4 flex max-w-3xl items-center justify-between rounded-md border border-destructive bg-destructive/10 px-4 py-2 text-sm">
      <span>{message}</span>
      <Button variant="ghost" size="sm" onClick={onDismiss}>
        Fechar
      </Button>
    </div>
  );
}

function StatusHeader({ name, connected }: { name: string; connected: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-lg font-semibold">{name}</h1>
      <span className={connected ? 'text-xs text-emerald-500' : 'text-xs text-amber-500'}>{connected ? 'online' : 'reconectando…'}</span>
    </div>
  );
}

function GameView({ session }: { session: GameSession }) {
  const [selected, setSelected] = useState<Tile | null>(null);
  const now = useNow();
  const { character, viewport, catalog, events } = session;
  const journal = useMemo(() => events.map((e) => journalEntry(e, catalog)).filter((e): e is JournalEntry => e !== null), [events, catalog]);
  if (!character || !viewport) return <p className="text-center text-muted-foreground">Carregando o mundo…</p>;
  const current = viewport.tiles.find((t) => selected !== null && t.coord.q === selected.coord.q && t.coord.r === selected.coord.r) ?? null;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
      <section className="aspect-square min-w-0 rounded-lg border bg-background p-2" aria-label="Mundo">
        <HexMap tiles={viewport.tiles} position={character.position} selected={current?.coord ?? null} onSelect={setSelected} homeKey={character.id} />
      </section>
      <aside className="space-y-4">
        <StatusHeader name={character.name} connected={session.connected} />
        <ActiveActions character={character} catalog={catalog} now={now} />
        {current && catalog ? (
          <TileMenu tile={current} character={character} catalog={catalog} onGather={(id) => void session.gather(id)} onMove={(t) => void session.move(t.coord)} />
        ) : (
          <p className="text-sm text-muted-foreground">Clique num hexágono para ver as ações.</p>
        )}
        <JournalPanel entries={journal} />
        <InventoryPanel character={character} catalog={catalog} />
        <SkillsPanel character={character} onToggleLock={(id, locked) => void session.toggleLock(id, locked)} />
        <Button variant="ghost" className="w-full" onClick={() => void session.signOut()}>
          Sair
        </Button>
        <AccountPanel onDelete={session.deleteAccount} />
      </aside>
      <Notifications entries={journal} />
    </div>
  );
}

function PhaseBody({ session }: { session: GameSession }) {
  switch (session.phase) {
    case 'loading':
      return <p className="text-center text-muted-foreground">Conectando ao servidor…</p>;
    case 'signedOut':
      return <AuthPanel onSubmit={session.signIn} />;
    case 'choosing':
      return (
        <div className="mx-auto max-w-md space-y-4">
          <CharacterPicker characters={session.characters} onSelect={(id) => void session.select(id)} onCreate={session.createCharacter} onSignOut={() => void session.signOut()} />
          <AccountPanel onDelete={session.deleteAccount} />
        </div>
      );
    default:
      return <GameView session={session} />;
  }
}

export function PlayScreen({ session }: { session: GameSession }) {
  return (
    <main className="min-h-screen bg-background p-4">
      <ErrorBanner message={session.error} onDismiss={session.dismissError} />
      <PhaseBody session={session} />
    </main>
  );
}
