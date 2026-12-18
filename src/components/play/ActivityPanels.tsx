'use client';
/**
 * Ações Ativas, notificações e diário da sessão (Manifesto Cap. III 1.4 e 2.1; spec 004 FR-010 e FR-011).
 * O tempo exibido é só leitura do relógio local; quem decide o fim da ação é o servidor.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Hourglass } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { NOTIFY_MS, jobLabel, type JournalEntry, type JournalTone } from '@/lib/game-client/journal';
import type { Catalog, CharacterState } from '@/lib/game-client/protocol';
import { actionProgress, formatSeconds, jobEndsAt } from '@/lib/game-client/view-model';
import { formatHexDistance, hexDistance } from '@/lib/game-client/desktop-shortcuts';
import { Ornament } from './Cockpit';

/** Ações Ativas numa linha (spec 007 FR-004); sem ação não ocupa espaço: o menu do hexágono já diz o que dá para fazer. */
export function ActiveActions({ character, catalog, now, onStop }: { character: CharacterState; catalog: Catalog | null; now: number; onStop?: () => void }) {
  const job = character.activeJob;
  if (!job) return null;
  const label = jobLabel(job, catalog);
  const endsAt = jobEndsAt(job);
  const remaining = endsAt - now;
  // Sem startedAt (servidor antigo), não há como desenhar a barra: só o tempo restante.
  // viagem longa (spec 071): o relógio é só do trecho em curso; o que importa é a distância que falta
  const left = job.goal ? formatHexDistance(hexDistance(job.target, job.goal)) : null;
  const percent = left !== null || job.startedAt === undefined ? null : Math.round(actionProgress(job.startedAt, endsAt, now) * 100);
  return (
    <section aria-label="Ações Ativas" className="shrink-0 space-y-1 rounded-md border bg-card px-3 py-1.5">
      <p className="flex items-center gap-2 text-sm">
        <Hourglass className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
        <span className="flex-1 truncate">{label}{job.auto ? <span className="ml-1.5 text-xs text-sky-300">{job.auto === 'roam' ? '· itinerante' : '· até acabar'}</span> : null}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{left !== null ? `faltam ${left}` : remaining > 0 ? `faltam ${formatSeconds(remaining)}` : 'concluindo…'}</span>
      </p>
      {percent !== null ? <Progress value={percent} aria-label={`Progresso de ${label}`} className="h-1" /> : null}
      {job.auto && onStop ? <button type="button" onClick={onStop} className="text-xs text-sky-300 hover:underline">Parar a coleta automática (termina o golpe atual)</button> : null}
    </section>
  );
}

const TONE_BORDER: Readonly<Record<JournalTone, string>> = {
  success: 'border-l-accent',
  info: 'border-l-muted-foreground',
  warning: 'border-l-destructive',
};

/**
 * Agenda a saída de cada notificação NOTIFY_MS depois de ela poder ser vista: com a aba escondida, o relógio só
 * começa quando o jogador volta (spec 004, casos de borda), senão a notificação sumiria sem ninguém ver.
 */
function useVisibleExpiry(remove: (id: number) => void) {
  const waiting = useRef<number[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const removeRef = useRef(remove);
  removeRef.current = remove;
  const schedule = useCallback((id: number) => {
    timers.current.push(setTimeout(() => removeRef.current(id), NOTIFY_MS));
  }, []);
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) return;
      waiting.current.splice(0).forEach(schedule);
    };
    document.addEventListener('visibilitychange', onVisibility);
    const pending = timers.current;
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      pending.forEach(clearTimeout);
    };
  }, [schedule]);
  return useCallback(
    (id: number) => {
      if (document.hidden) waiting.current.push(id);
      else schedule(id);
    },
    [schedule],
  );
}

/** Notificações discretas: região viva educada, sem roubar o foco; cada uma some em NOTIFY_MS. */
export function Notifications({ entries }: { entries: readonly JournalEntry[] }) {
  // O que já existia ao montar não vira notificação (só o que chega depois).
  const seen = useRef<Set<number> | null>(null);
  if (seen.current === null) seen.current = new Set(entries.map((e) => e.id));
  const [toasts, setToasts] = useState<JournalEntry[]>([]);
  const expire = useVisibleExpiry((id) => setToasts((current) => current.filter((t) => t.id !== id)));

  useEffect(() => {
    const known = seen.current as Set<number>;
    const fresh = entries.filter((e) => e.notify && !known.has(e.id));
    entries.forEach((e) => known.add(e.id));
    if (fresh.length === 0) return;
    setToasts((current) => [...fresh, ...current]);
    fresh.forEach((entry) => expire(entry.id));
  }, [entries, expire]);

  return (
    <div role="status" aria-label="Notificações" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 lg:bottom-4 flex flex-col items-center gap-2 px-4">
      {/* uma por vez (spec 007 FR-006): a mais recente; as outras seguem no Diário */}
      {toasts.slice(0, 1).map((t) => (
        <p key={t.id} className={`rounded-md border border-l-4 bg-card px-3 py-1.5 text-sm text-card-foreground shadow-lg ${TONE_BORDER[t.tone]}`}>
          {t.text}
        </p>
      ))}
    </div>
  );
}

const clock = (at: number) => new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/**
 * Diário da sessão: o que aconteceu, mais novo primeiro (só desta sessão: spec 004 Q4). A lista é de tamanho não
 * limitado, então é uma das rolagens permitidas pela DEC-55, dentro da área fixa da tela.
 */
export function JournalPanel({ entries }: { entries: readonly JournalEntry[] }) {
  const title = `Diário da sessão (${entries.length})`;
  return (
    <section aria-label={title} className="relative flex min-h-0 flex-1 flex-col rounded-md border bg-card p-3 text-sm">
      <Ornament />
      <h2 className="font-headline text-lg font-bold tracking-wide">{title}</h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Nada aconteceu ainda.</p>
      ) : (
        <ol className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
          {entries.map((e) => (
            <li key={e.id} className="flex gap-2">
              <time className="shrink-0 text-muted-foreground" dateTime={new Date(e.at).toISOString()}>
                {clock(e.at)}
              </time>
              <span>{e.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
