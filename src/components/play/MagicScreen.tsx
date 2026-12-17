'use client';
/**
 * Tela do Sistema de Magias (spec 046 FR-004; DEC-110).
 * Abas: Conjurar (magias aprendidas, mitigação e drenos ativos), Grimórios (por bioma) e Tomos & Supremo.
 */
import { useCallback, useEffect, useState } from 'react';
import { ItemIcon } from './ItemIcon';
import { BookOpen, Crown, Flame, ShieldAlert, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STAT_LABEL, castPrice, type SpellRow } from '@/lib/game-client/magic-view';
import type { MagicCastResult, MagicScreenData } from '@/lib/game-client/protocol';

type MagicTab = 'cast' | 'grimoires' | 'tomes';

export interface MagicScreenProps {
  load(): Promise<MagicScreenData | null>;
  assembleGrimoire(grimoireId: string): Promise<boolean>;
  bindTome(tomeId: string): Promise<boolean>;
  awakenSupreme(): Promise<boolean>;
  castSpell(spellId: string, mitigationItemId?: string): Promise<MagicCastResult | null>;
}

const TIER_BADGE: Record<string, string> = {
  grimoire: 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30',
  tome: 'bg-indigo-950/60 text-indigo-300 border-indigo-500/30',
  supreme: 'bg-amber-950/70 text-amber-300 border-amber-400/50',
};

function DrainBanner({ drains }: { drains: MagicScreenData['drains'] }) {
  if (drains.length === 0) return null;
  return (
    <div className="rounded-lg border border-red-500/40 bg-red-950/35 px-2.5 py-2 text-xs text-red-200">
      <div className="mb-1 flex items-center gap-1.5 font-semibold text-red-300">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Drenos de Essência Ativos</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {drains.map((d) => (
          <span key={d.id} className="rounded bg-red-900/50 px-1.5 py-0.5 text-[11px]">
            {`-${d.amount} ${STAT_LABEL[d.stat] ?? d.stat} (${d.expiresAt === null ? 'Permanente' : 'Temporário'})`}
          </span>
        ))}
      </div>
    </div>
  );
}

function MitigationBar({
  mitigations,
  selected,
  onSelect,
}: {
  mitigations: MagicScreenData['mitigations'];
  selected: string;
  onSelect(id: string): void;
}) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] uppercase tracking-wider text-amber-200/70">Contrapeso de Dreno</div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => onSelect('')}
          className={`rounded border px-2 py-1 text-[11px] transition ${selected === '' ? 'border-amber-400/60 bg-amber-500/20 text-amber-100' : 'border-border/50 bg-black/25 text-muted-foreground'}`}
        >
          Sem contrapeso
        </button>
        {mitigations.map((m) => (
          <button
            key={m.itemId}
            type="button"
            disabled={m.quantity <= 0}
            onClick={() => onSelect(m.itemId)}
            title={`${Math.round(m.healthReduction * 100)}% menos dreno de vida${m.blocksStatDrain ? ' + bloqueia dreno de atributo' : ''}`}
            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition disabled:opacity-40 ${selected === m.itemId ? 'border-amber-400/60 bg-amber-500/20 text-amber-100' : 'border-border/50 bg-black/25 text-amber-100/80'}`}
          >
            <ItemIcon itemId={m.itemId} className="h-5 w-5" />
            {`${m.name} (${m.quantity})`}
          </button>
        ))}
      </div>
    </div>
  );
}

function CastPane({
  data,
  mitigationId,
  onMitigation,
  onCast,
  busy,
}: {
  data: MagicScreenData;
  mitigationId: string;
  onMitigation(id: string): void;
  onCast(spellId: string): void;
  busy: boolean;
}) {
  const learned = data.spells.filter((s) => s.learned);
  const mitigation = data.mitigations.find((m) => m.itemId === mitigationId) ?? null;
  const priceOf = (sp: SpellRow) => castPrice(sp, mitigation, data.mana);
  if (learned.length === 0) {
    return (
      <div className="rounded-lg border border-amber-500/25 bg-black/25 p-3 text-xs text-muted-foreground">
        Você ainda não conhece nenhuma magia. Derrote criaturas mágicas para obter fragmentos de grimórios e monte seu primeiro grimório na aba{' '}
        <strong className="text-amber-200">Grimórios</strong>.
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <p className="text-[11px] text-muted-foreground">O dano da magia sai na caçada: escolha-a em Caçar, no menu do seu hexágono. Aqui se treina a maestria, pelo mesmo preço: vida e 1 fragmento. A mana paga até metade da vida.</p>
      <MitigationBar mitigations={data.mitigations} selected={mitigationId} onSelect={onMitigation} />
      <ul className="space-y-2">
        {learned.map((sp) => (
          <li key={sp.id} className="rounded-lg border border-amber-500/25 bg-black/30 p-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-amber-100">{sp.name}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] uppercase ${TIER_BADGE[sp.tier.toLowerCase()] ?? ''}`}>
                    {`Skill ${(sp.skillValue / 10).toFixed(1)}`}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{sp.description}</p>
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-red-300/90">
                  <span>{`Preço: ${priceOf(sp).health} de vida${priceOf(sp).mana > 0 ? ` e ${priceOf(sp).mana} de mana` : ''}`}</span>
                  {sp.fragmentsHave === undefined ? null : <span>{`Fragmentos: ${sp.fragmentsHave}`}</span>}
                  {sp.statDrain ? (
                    <span>
                      {`-${sp.statDrain.amount} ${STAT_LABEL[sp.statDrain.stat] ?? sp.statDrain.stat} (${sp.statDrain.permanent ? 'Permanente' : 'Temp.'})`}
                    </span>
                  ) : null}
                </div>
              </div>
              <Button type="button" size="sm" disabled={busy || data.health.current <= priceOf(sp).health || sp.fragmentsHave === 0} onClick={() => onCast(sp.id)}>
                Treinar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GrimoiresPane({ data, onAssemble, busy }: { data: MagicScreenData; onAssemble(id: string): void; busy: boolean }) {
  return (
    <ul className="space-y-2">
      {data.grimoires.map((g) => {
        const ready = !g.unlocked && g.fragmentsHave >= g.fragmentsRequired;
        return (
          <li key={g.id} className="rounded-lg border border-amber-500/25 bg-black/30 p-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-amber-100">{g.name}</div>
                <div className="text-[11px] text-muted-foreground">
                  {g.unlocked ? 'Grimório desbloqueado' : `Fragmentos: ${g.fragmentsHave} / ${g.fragmentsRequired}`}
                </div>
              </div>
              {g.unlocked ? (
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] text-emerald-300">Ativo</span>
              ) : (
                <Button type="button" size="sm" disabled={busy || !ready} onClick={() => onAssemble(g.id)}>
                  Montar
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TomesPane({
  data,
  onBind,
  onAwaken,
  busy,
}: {
  data: MagicScreenData;
  onBind(id: string): void;
  onAwaken(): void;
  busy: boolean;
}) {
  return (
    <div className="space-y-2.5">
      <ul className="space-y-2">
        {data.tomes.map((t) => (
          <li key={t.id} className="rounded-lg border border-indigo-500/30 bg-black/30 p-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-indigo-200">{t.name}</div>
                <div className="text-[11px] text-muted-foreground">
                  {t.unlocked ? 'Tomo encadernado' : `Requer ${t.requiredGrimoires.length} grimórios da área`}
                </div>
              </div>
              {t.unlocked ? (
                <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[11px] text-indigo-200">Encadernado</span>
              ) : (
                <Button type="button" size="sm" disabled={busy || !t.canBind} onClick={() => onBind(t.id)}>
                  Encadernar
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="rounded-lg border border-amber-400/45 bg-amber-950/30 p-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1 font-semibold text-amber-200">
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Magias Supremas</span>
            </div>
            <div className="text-[11px] text-amber-100/75">
              {data.supreme.unlocked ? 'Todas as Magias Supremas despertas' : 'Requer todos os 3 Tomos do mundo'}
            </div>
          </div>
          {data.supreme.unlocked ? (
            <span className="rounded bg-amber-500/25 px-2 py-0.5 text-[11px] text-amber-200">Desperto</span>
          ) : (
            <Button type="button" size="sm" disabled={busy || !data.supreme.canAwaken} onClick={onAwaken}>
              Despertar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

const TABS: ReadonlyArray<{ id: MagicTab; label: string; icon: typeof Flame }> = [
  { id: 'cast', label: 'Magias', icon: Flame },
  { id: 'grimoires', label: 'Grimórios', icon: BookOpen },
  { id: 'tomes', label: 'Tomos', icon: Sparkles },
];

function MagicBody({
  tab,
  data,
  mitigationId,
  onMitigation,
  busy,
  onCast,
  onAssemble,
  onBind,
  onAwaken,
}: {
  tab: MagicTab;
  data: MagicScreenData | null;
  mitigationId: string;
  onMitigation(id: string): void;
  busy: boolean;
  onCast(spellId: string): void;
  onAssemble(id: string): void;
  onBind(id: string): void;
  onAwaken(): void;
}) {
  if (!data) return <p className="text-xs text-muted-foreground">Carregando grimórios…</p>;
  if (tab === 'cast') return <CastPane data={data} mitigationId={mitigationId} onMitigation={onMitigation} busy={busy} onCast={onCast} />;
  if (tab === 'grimoires') return <GrimoiresPane data={data} busy={busy} onAssemble={onAssemble} />;
  return <TomesPane data={data} busy={busy} onBind={onBind} onAwaken={onAwaken} />;
}

function MagicTabs({ tab, onTab }: { tab: MagicTab; onTab(t: MagicTab): void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/30 p-1">
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onTab(id)}
          className={`flex items-center justify-center gap-1 rounded py-1 text-xs transition ${tab === id ? 'bg-amber-500/20 font-semibold text-amber-200' : 'text-muted-foreground hover:text-amber-100'}`}
        >
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}

export function MagicScreen({ load, assembleGrimoire, bindTome, awakenSupreme, castSpell }: MagicScreenProps) {
  const [tab, setTab] = useState<MagicTab>('cast');
  const [data, setData] = useState<MagicScreenData | null>(null);
  const [mitigationId, setMitigationId] = useState('');
  const [lastCast, setLastCast] = useState<MagicCastResult | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const res = await load();
    if (res) setData(res);
  }, [load]);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); await refresh(); } finally { setBusy(false); }
  };

  return (
    <section aria-label="Sistema de Magias" className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-sm font-bold tracking-wide text-amber-200">Grimório & Magias</h2>
        {data ? <span className="text-xs tabular-nums text-red-300">{`Vida ${data.health.current}/${data.health.max}`}</span> : null}
      </div>
      <MagicTabs tab={tab} onTab={setTab} />
      {lastCast ? (
        <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 text-xs text-amber-100">
          {`Treino: poder ${lastCast.power}, -${lastCast.healthDrained} Vida${lastCast.skillGain > 0 ? `, +${(lastCast.skillGain / 10).toFixed(1)} Skill` : ''}.`}
        </div>
      ) : null}
      {data ? <DrainBanner drains={data.drains} /> : null}
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        <MagicBody tab={tab} data={data} mitigationId={mitigationId} onMitigation={setMitigationId} busy={busy} onCast={(spellId) => void run(async () => setLastCast(await castSpell(spellId, mitigationId || undefined)))} onAssemble={(id) => void run(() => assembleGrimoire(id))} onBind={(id) => void run(() => bindTome(id))} onAwaken={() => void run(() => awakenSupreme())} />
      </div>
    </section>
  );
}
