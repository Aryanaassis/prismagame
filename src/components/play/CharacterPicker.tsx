'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CharacterSummary } from '@/lib/game-client/protocol';

export interface CharacterPickerProps {
  characters: readonly CharacterSummary[];
  onSelect(id: string): void;
  onCreate(name: string): Promise<void>;
  onSignOut(): void;
}

export function CharacterPicker({ characters, onSelect, onCreate, onSignOut }: CharacterPickerProps) {
  const [name, setName] = useState('');
  const create = async (e: FormEvent) => {
    e.preventDefault();
    await onCreate(name.trim());
  };

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader className="space-y-1.5">
        <CardTitle>Seus personagens</CardTitle>
        <p className="text-xs leading-relaxed text-amber-200/75">
          Há 10 mil anos os selos das cápsulas se fecharam. Hoje, algo os rompeu — você desperta sem memórias em um mundo tomado pela natureza.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {characters.length === 0 ? <p className="text-sm text-muted-foreground">Você ainda não tem personagens.</p> : null}
        <ul className="space-y-2">
          {characters.map((c) => (
            <li key={c.id}>
              <Button variant="secondary" className="w-full justify-between" onClick={() => onSelect(c.id)}>
                <span>{c.name}</span>
                <span className="text-xs text-muted-foreground">
                  ({c.position.q}, {c.position.r})
                </span>
              </Button>
            </li>
          ))}
        </ul>
        <form className="flex items-end gap-2" onSubmit={create}>
          <div className="flex-1 space-y-1">
            <Label htmlFor="char-name">Novo personagem</Label>
            <Input id="char-name" required minLength={3} maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <Button type="submit">Criar</Button>
        </form>
        <Button variant="ghost" className="w-full" onClick={onSignOut}>
          Sair
        </Button>
      </CardContent>
    </Card>
  );
}
