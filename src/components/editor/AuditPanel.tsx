'use client';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { describeAudit } from '@/lib/game-client/editor';
import type { AuditState } from '@/hooks/useEditor';

/** Trilha de auditoria (FR-013): integridade da cadeia SHA-256 e as últimas edições. */
export function AuditPanel({ audit, onRefresh }: { audit: AuditState; onRefresh(): Promise<void> }) {
  useEffect(() => {
    void onRefresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const status =
    audit.intact === null ? 'Verificando…' : audit.intact ? 'Cadeia íntegra' : `Cadeia ADULTERADA a partir do registro #${audit.firstBrokenId}`;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex items-center justify-between">
        <p role="status" className={audit.intact === false ? 'font-semibold text-destructive' : 'text-sm'}>
          {status}
        </p>
        <Button size="sm" variant="outline" onClick={() => void onRefresh()}>
          Atualizar
        </Button>
      </div>
      {audit.entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma edição registrada ainda.</p>
      ) : (
        // Lista de tamanho não limitado: rola na própria área (DEC-55).
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto text-sm">
          {audit.entries.map((e) => (
            <li key={e.id} className="font-mono">
              {describeAudit(e)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
