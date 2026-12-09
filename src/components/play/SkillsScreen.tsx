'use client';
import { Lock, LockOpen } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import type { CharacterState } from '@/lib/game-client/protocol';
import { SKILL_TOTAL_CAP, nextPointPercent, skillTotal, visibleSkills } from '@/lib/game-client/skills-view';
import { Ornament } from './Cockpit';
import { formatSkill, skillLabel } from '@/lib/game-client/view-model';

/**
 * Tela de Skills (Manifesto Cap. III 2.3; spec 004 FR-015): total / limite no topo; por skill, valor, barra até o
 * próximo ponto e o cadeado (aberto ou fechado), salvo no servidor a cada toque.
 */
export function SkillsScreen({ character, onToggleLock }: { character: CharacterState; onToggleLock(skillId: string, isLocked: boolean): void }) {
  const total = skillTotal(character.skills);
  const skills = visibleSkills(character.skills);
  return (
    <section aria-label="Skills" className="relative flex min-h-0 flex-1 flex-col gap-2 rounded-md border bg-card p-3">
      <Ornament />
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-headline text-lg font-bold tracking-wide">Skills</h2>
        <p className="text-sm tabular-nums">{`${formatSkill(total)} / ${formatSkill(SKILL_TOTAL_CAP)}`}</p>
      </div>
      <Progress value={(total / SKILL_TOTAL_CAP) * 100} aria-label="Total de pontos de skill" className="h-1.5" />
      {skills.length === 0 ? (
        <p className="text-sm text-muted-foreground">As skills aparecem na primeira coleta.</p>
      ) : (
        // Lista de tamanho não limitado: rolagem permitida pela DEC-55, só dentro desta área.
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto text-sm">
          {skills.map((s) => {
            const label = skillLabel(s.skillId);
            const Icon = s.isLocked ? Lock : LockOpen;
            return (
              <li key={s.skillId} className="flex items-center gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex justify-between gap-2">
                    <span className="truncate">{label}</span>
                    <span className="tabular-nums">{formatSkill(s.value)}</span>
                  </p>
                  <Progress value={nextPointPercent(s.value)} aria-label={`${label} até o próximo ponto`} className="h-1" />
                </div>
                <button
                  type="button"
                  aria-pressed={s.isLocked}
                  aria-label={`Travar ${label}`}
                  onClick={() => onToggleLock(s.skillId, !s.isLocked)}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border ${s.isLocked ? 'border-accent text-accent' : 'text-muted-foreground'}`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
