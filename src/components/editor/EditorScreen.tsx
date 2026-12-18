'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { EditorSession } from '@/hooks/useEditor';
import { EDITOR_MAX_RADIUS, regionCells, type RegionCell } from '@/lib/game-client/editor';
import type { Axial } from '@/lib/game-client/protocol';
import { AuditPanel } from './AuditPanel';
import { ItemsPanel } from './ItemsPanel';
import { RecipesPanel } from './RecipesPanel';
import { CreaturesPanel } from './CreaturesPanel';
import { QuestsPanel } from './QuestsPanel';
import { DialogsPanel } from './DialogsPanel';
import { GuardianPanel } from './GuardianPanel';
import { RegionMap } from './RegionMap';
import { TileForm } from './TileForm';

function LoginForm({ onSubmit }: { onSubmit(email: string, password: string): Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit(email, password);
  };
  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle>Editor do mundo</CardTitle>
        <CardDescription>Entre com uma conta de administrador.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-1">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="password">Senha</Label>
            <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full">
            Entrar
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** Navegação da região: centro e raio (até 20, o mesmo teto do servidor). */
function RegionControls({ view, onGo }: { view: { center: Axial; radius: number }; onGo(center: Axial, radius: number): void }) {
  const [q, setQ] = useState(String(view.center.q));
  const [r, setR] = useState(String(view.center.r));
  const [radius, setRadius] = useState(String(view.radius));
  const go = (e: FormEvent) => {
    e.preventDefault();
    const n = (s: string) => Number.parseInt(s, 10);
    if ([n(q), n(r), n(radius)].some(Number.isNaN)) return;
    onGo({ q: n(q), r: n(r) }, Math.min(EDITOR_MAX_RADIUS, Math.max(0, n(radius))));
  };
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={go} aria-label="Navegar pela região">
      {(
        [
          ['q', q, setQ],
          ['r', r, setR],
          ['raio', radius, setRadius],
        ] as const
      ).map(([label, value, set]) => (
        <div key={label} className="space-y-1">
          <Label htmlFor={`nav-${label}`}>{label}</Label>
          <Input id={`nav-${label}`} className="w-20" inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} />
        </div>
      ))}
      <Button type="submit" variant="outline">
        Ir
      </Button>
    </form>
  );
}

function MapTab({ editor }: { editor: EditorSession }) {
  const [selected, setSelected] = useState<Axial | null>(null);
  const { region, catalog } = editor;
  if (!region || !catalog) return <p className="text-muted-foreground">Carregando a região…</p>;
  const cells = regionCells(region.center, region.radius, region.tiles);
  const current: RegionCell | null = selected ? (cells.find((c) => c.coord.q === selected.q && c.coord.r === selected.r) ?? null) : null;
  return (
    // Tela única (DEC-55): no desktop, mapa e formulário lado a lado; no celular, o formulário toma o lugar do mapa.
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div data-testid="editor-map-column" className={`${current ? 'hidden' : 'flex'} min-h-0 flex-col gap-2 lg:flex`}>
        <RegionControls view={editor.view} onGo={(center, radius) => void editor.loadRegion(center, radius)} />
        <section className="min-h-0 flex-1 rounded-lg border bg-background p-1" aria-label="Mapa da região">
          <RegionMap cells={cells} center={region.center} selected={selected} onSelect={(cell) => setSelected(cell.coord)} />
        </section>
      </div>
      <aside data-testid="editor-form-column" className={`${current ? '' : 'hidden '}min-h-0 space-y-2 overflow-y-auto lg:block`}>
        {current ? (
          <Button type="button" variant="link" className="h-auto p-0 lg:hidden" onClick={() => setSelected(null)}>
            Voltar ao mapa
          </Button>
        ) : null}
        {current ? (
          <TileForm
            cell={current}
            catalog={catalog}
            onSave={(draft) => editor.saveTile(current.coord, draft)}
            onDelete={() => editor.deleteTile(current.coord)}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Clique num hexágono para editar, ou numa casa tracejada para criar.</p>
        )}
      </aside>
    </div>
  );
}

function Messages({ editor }: { editor: EditorSession }) {
  if (!editor.error && !editor.notice) return null;
  return (
    <div
      role={editor.error ? 'alert' : 'status'}
      className={`mb-2 flex shrink-0 items-center justify-between rounded-md border px-4 py-2 text-sm ${editor.error ? 'border-destructive bg-destructive/10' : 'border-emerald-600 bg-emerald-600/10'}`}
    >
      <span>{editor.error ?? editor.notice}</span>
      <Button variant="ghost" size="sm" onClick={editor.dismiss}>
        Fechar
      </Button>
    </div>
  );
}

function EditorTabs({ editor }: { editor: EditorSession }) {
  return (
    <Tabs defaultValue="mapa" className="flex min-h-0 flex-1 flex-col">
      <TabsList className="h-auto flex-wrap justify-start">
        <TabsTrigger value="mapa">Editor Cartográfico</TabsTrigger>
        <TabsTrigger value="itens">Editor de Itens</TabsTrigger>
        <TabsTrigger value="receitas">Editor de Receitas</TabsTrigger>
        <TabsTrigger value="criaturas">Editor de Criaturas</TabsTrigger>
        <TabsTrigger value="missoes">Construtor de Missões</TabsTrigger>
        <TabsTrigger value="dialogos">Editor de Diálogo</TabsTrigger>
        <TabsTrigger value="guardiao">Painel do Guardião</TabsTrigger>
        <TabsTrigger value="auditoria">Auditoria</TabsTrigger>
      </TabsList>
      <TabsContent value="mapa" className="min-h-0 flex-1">
        <MapTab editor={editor} />
      </TabsContent>
      <TabsContent value="itens" className="min-h-0 flex-1">
        {editor.catalog ? <ItemsPanel catalog={editor.catalog} onSave={editor.saveItem} /> : null}
      </TabsContent>
      <TabsContent value="receitas" className="min-h-0 flex-1">
        {editor.catalog ? <RecipesPanel catalog={editor.catalog} onSave={editor.saveRecipe} /> : null}
      </TabsContent>
      <TabsContent value="criaturas" className="min-h-0 flex-1">
        {editor.catalog ? <CreaturesPanel catalog={editor.catalog} onSave={editor.saveCreature} /> : null}
      </TabsContent>
      <TabsContent value="missoes" className="min-h-0 flex-1 overflow-y-auto">
        {editor.catalog ? <QuestsPanel catalog={editor.catalog} quests={editor.quests} load={editor.loadQuests} onSave={editor.saveQuest} /> : null}
      </TabsContent>
      <TabsContent value="dialogos" className="min-h-0 flex-1 overflow-y-auto">
        {editor.catalog ? <DialogsPanel catalog={editor.catalog} dialogs={editor.dialogs} quests={editor.quests} load={editor.loadDialogs} loadQuests={editor.loadQuests} onSave={editor.saveDialog} /> : null}
      </TabsContent>
      <TabsContent value="guardiao" className="min-h-0 flex-1 overflow-y-auto">
        <GuardianPanel guardian={editor.guardian} />
      </TabsContent>
      <TabsContent value="auditoria" className="min-h-0 flex-1">
        <AuditPanel audit={editor.audit} onRefresh={editor.loadAudit} />
      </TabsContent>
    </Tabs>
  );
}

function PhaseBody({ editor }: { editor: EditorSession }) {
  switch (editor.phase) {
    case 'loading':
      return <p className="text-center text-muted-foreground">Conectando ao servidor…</p>;
    case 'signedOut':
      return <LoginForm onSubmit={editor.signIn} />;
    case 'forbidden':
      return (
        <div className="mx-auto max-w-md space-y-3 text-center">
          <p>Esta conta não é de administrador.</p>
          <Button variant="outline" onClick={() => void editor.signOut()}>
            Entrar com outra conta
          </Button>
        </div>
      );
    default:
      return <EditorTabs editor={editor} />;
  }
}

export function EditorScreen({ editor }: { editor: EditorSession }) {
  return (
    // Tela única (DEC-55): a página tem a altura da janela e nunca rola; só as listas rolam, cada uma na sua área.
    <main className="fixed inset-0 flex flex-col bg-background p-3">
      <header className="mb-2 flex shrink-0 items-center justify-between">
        <h1 className="text-lg font-semibold">Prismma Eternal — Editor do mundo</h1>
        <div className="flex gap-2">
          <Button asChild variant="link">
            <Link href="/play">Ir para o jogo</Link>
          </Button>
          {editor.phase === 'ready' ? (
            <Button variant="ghost" onClick={() => void editor.signOut()}>
              Sair
            </Button>
          ) : null}
        </div>
      </header>
      <Messages editor={editor} />
      <PhaseBody editor={editor} />
    </main>
  );
}
