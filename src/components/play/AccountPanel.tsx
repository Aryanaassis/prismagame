'use client';
/** Direitos do titular (LGPD art. 18): baixar os próprios dados e excluir a conta, com confirmação explícita. */
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ACCOUNT_EXPORT_URL } from '@/lib/game-client/api';

export function AccountPanel({ onDelete }: { onDelete: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [understood, setUnderstood] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onDelete(password);
  };
  return (
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Minha conta e privacidade</summary>
      <div className="mt-3 space-y-4">
        <a href={ACCOUNT_EXPORT_URL} download className="block underline underline-offset-4">
          Baixar meus dados (JSON)
        </a>
        <form onSubmit={submit} className="space-y-2" aria-label="Excluir conta">
          <p className="text-muted-foreground">Excluir a conta apaga todos os seus personagens. Não pode ser desfeito.</p>
          <Label htmlFor="erase-password">Senha atual</Label>
          <Input id="erase-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
            Entendo que a exclusão é permanente
          </label>
          <Button type="submit" variant="destructive" className="w-full" disabled={!understood || password.length === 0}>
            Excluir conta permanentemente
          </Button>
        </form>
      </div>
    </details>
  );
}
