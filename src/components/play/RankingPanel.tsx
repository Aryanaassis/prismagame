'use client';
/** Ranking de clãs e de personagens, e a página pública do clã (spec 022 FR-007): uma lista por vez, 20 por página. */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { joinedText } from '@/lib/game-client/clan-view';
import type { CharacterRankingData, ClanPublicData, ClanRankingData, RankingPage } from '@/lib/game-client/protocol';

export interface RankingPanelProps {
  loadClans(page: number): Promise<RankingPage<ClanRankingData> | null>;
  loadCharacters(page: number): Promise<RankingPage<CharacterRankingData> | null>;
  loadClan(clanId: string): Promise<ClanPublicData | null>;
}

const PAGE_SIZE = 20;
const points = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'ponto' : 'pontos'}`;
const members = (n: number) => `${n} ${n === 1 ? 'membro' : 'membros'}`;

/** A página atual de um ranking; a resposta atrasada de outra página não troca a atual. */
function useRankingPage<T>(load: (page: number) => Promise<RankingPage<T> | null>) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<RankingPage<T> | null>(null);
  useEffect(() => {
    let live = true;
    void load(page).then((d) => { if (live) setData(d ?? { entries: [], total: 0 }); });
    return () => { live = false; };
  }, [load, page]);
  return { page, setPage, data };
}

export function RankingPanel({ loadClans, loadCharacters, loadClan }: RankingPanelProps) {
  const [kind, setKind] = useState<'clans' | 'characters'>('clans');
  const [clan, setClan] = useState<ClanRankingData | null>(null);
  if (clan) return <PublicClan entry={clan} load={loadClan} onBack={() => setClan(null)} />;
  return (
    <section aria-label="Ranking" className="flex min-h-0 flex-1 flex-col gap-2">
      <div role="tablist" aria-label="Tipo de ranking" className="flex gap-1">
        <Button type="button" size="sm" role="tab" aria-selected={kind === 'clans'} variant={kind === 'clans' ? 'default' : 'outline'} onClick={() => setKind('clans')}>Clãs</Button>
        <Button type="button" size="sm" role="tab" aria-selected={kind === 'characters'} variant={kind === 'characters' ? 'default' : 'outline'} onClick={() => setKind('characters')}>Personagens</Button>
      </div>
      {kind === 'clans' ? <ClanList load={loadClans} onPick={setClan} /> : <CharacterList load={loadCharacters} />}
    </section>
  );
}

function ClanList({ load, onPick }: { load: RankingPanelProps['loadClans']; onPick(clan: ClanRankingData): void }) {
  const { page, setPage, data } = useRankingPage(load);
  if (!data) return <p className="text-xs text-muted-foreground">Carregando…</p>;
  if (data.total === 0) return <p className="text-xs text-muted-foreground">Nenhum clã no ranking ainda. Ele é refeito a cada 10 minutos.</p>;
  return (
    <>
      <ol aria-label="Ranking de clãs" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {data.entries.map((c) => (
          <li key={c.clanId}>
            <button type="button" aria-label={`Ver clã ${c.name}`} onClick={() => onPick(c)} className="flex w-full items-baseline gap-2 rounded border px-2 py-1 text-left text-sm hover:border-accent/60 hover:bg-accent/10">
              <span className="w-8 shrink-0 text-accent">{`${c.rank}º`}</span>
              <span className="flex-1 truncate">{`[${c.tag}] ${c.name}`}</span>
              <span className="text-xs text-muted-foreground">{`${members(c.memberCount)} · ${points(c.points)}`}</span>
            </button>
          </li>
        ))}
      </ol>
      <Pager page={page} total={data.total} onPage={setPage} />
    </>
  );
}

function CharacterList({ load }: { load: RankingPanelProps['loadCharacters'] }) {
  const { page, setPage, data } = useRankingPage(load);
  if (!data) return <p className="text-xs text-muted-foreground">Carregando…</p>;
  if (data.total === 0) return <p className="text-xs text-muted-foreground">Ninguém no ranking ainda. Ele é refeito a cada 10 minutos.</p>;
  return (
    <>
      <ol aria-label="Ranking de personagens" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {data.entries.map((c) => (
          <li key={c.characterId} className="flex items-baseline gap-2 rounded border px-2 py-1 text-sm">
            <span className="w-8 shrink-0 text-accent">{`${c.rank}º`}</span>
            <span className="flex-1 truncate">{c.clanTag ? `[${c.clanTag}] ${c.name}` : c.name}</span>
            <span className="text-xs text-muted-foreground">{points(c.points)}</span>
          </li>
        ))}
      </ol>
      <Pager page={page} total={data.total} onPage={setPage} />
    </>
  );
}

function Pager({ page, total, onPage }: { page: number; total: number; onPage(page: number): void }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>Anterior</Button>
      <span>{`Página ${page + 1} de ${pages}`}</span>
      <Button type="button" size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Próxima</Button>
    </div>
  );
}

/** Página pública (spec 022, Escopo 3): o que qualquer um vê; a posição e os pontos vêm da linha do ranking. */
function PublicClan({ entry, load, onBack }: { entry: ClanRankingData; load: RankingPanelProps['loadClan']; onBack(): void }) {
  const [clan, setClan] = useState<ClanPublicData | null>(null);
  useEffect(() => {
    let live = true;
    void load(entry.clanId).then((c) => { if (live) setClan(c); });
    return () => { live = false; };
  }, [entry.clanId, load]);
  return (
    <section aria-label={`Página do clã ${entry.name}`} className="min-h-0 flex-1 space-y-2 overflow-y-auto text-sm">
      <Button type="button" size="sm" variant="ghost" onClick={onBack}>← Ranking</Button>
      <h2 className="font-headline text-lg font-bold tracking-wide"><span className="text-accent">{`[${entry.tag}]`}</span> {entry.name}</h2>
      <p className="text-xs text-muted-foreground">{`${entry.rank}º lugar · ${points(entry.points)}`}</p>
      {clan ? (
        <>
          <p className="whitespace-pre-wrap">{clan.description || 'Sem descrição.'}</p>
          <p className="text-xs text-muted-foreground">{`Líder: ${clan.leader} · ${members(clan.memberCount)} · fundado em ${joinedText(clan.createdAt)}`}</p>
          <p className="text-xs">{clan.recruiting ? 'Aberto a candidaturas (aba Clã).' : 'Não está recrutando.'}</p>
        </>
      ) : null}
    </section>
  );
}
