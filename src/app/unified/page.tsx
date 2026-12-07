'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { Home } from 'lucide-react';
import AppHeader from '@/components/layout/AppHeader';

export default function UnifiedInterfacePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />

      <main className="container mx-auto p-4 md:p-8 space-y-8">
        <Card>
          <CardHeader>
            <CardTitle>Princípios e Padrões</CardTitle>
            <CardDescription>Base visual e técnica para toda a aplicação.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Tabs defaultValue="linguagem">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="linguagem">Linguagem</TabsTrigger>
                <TabsTrigger value="grafico">Gráfico</TabsTrigger>
                <TabsTrigger value="tecnico">Técnico</TabsTrigger>
              </TabsList>
              <TabsContent value="linguagem" className="space-y-2">
                <p className="text-sm text-muted-foreground">Unidade de linguagem, i18n e microcopy consistente.</p>
                <ul className="list-disc list-inside text-sm">
                  <li>Padrão pt-BR com fallback en-US.</li>
                  <li>Tom acolhedor e objetivo; rótulos com ação direta.</li>
                </ul>
              </TabsContent>
              <TabsContent value="grafico" className="space-y-2">
                <p className="text-sm text-muted-foreground">Tokens, tipografia, espaçamento e ícones.</p>
                <ul className="list-disc list-inside text-sm">
                  <li>Tipografia e escala de ícones uniformes.</li>
                  <li>Paleta com alto contraste e estados claros.</li>
                </ul>
              </TabsContent>
              <TabsContent value="tecnico" className="space-y-2">
                <p className="text-sm text-muted-foreground">Arquitetura com App Router, acessibilidade e performance.</p>
                <ul className="list-disc list-inside text-sm">
                  <li>Classes utilitárias para elementos do jogo; menos inline style.</li>
                  <li>Checklist de acessibilidade e testes.</li>
                </ul>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Playground Responsivo</CardTitle>
            <CardDescription>Verifique espaçamentos, tipografia e componentes em várias larguras.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 border rounded-md bg-muted/30">
                <h3 className="text-lg font-semibold mb-2">CTA Primário</h3>
                <div className="flex gap-2">
                  <Button>Tornar-se Herói</Button>
                  <Button variant="outline">Aprender Mais</Button>
                </div>
              </div>
              <div className="p-4 border rounded-md bg-muted/30">
                <h3 className="text-lg font-semibold mb-2">Navegação</h3>
                <div className="flex gap-2">
                  <Button variant="ghost">Mapa</Button>
                  <Button variant="ghost">Inventário</Button>
                  <Button variant="ghost">Facção</Button>
                </div>
              </div>
              <div className="p-4 border rounded-md bg-muted/30">
                <h3 className="text-lg font-semibold mb-2">Estados</h3>
                <div className="flex gap-2">
                  <Button disabled>Carregando</Button>
                  <Button variant="destructive">Perigo</Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Separator />

        <div className="text-sm text-muted-foreground">
          Consulte os documentos em <code>docs/study/ui-harmonization-study.md</code> e <code>docs/study/ui-harmonization-proposals.md</code> para detalhes.
        </div>
      </main>
    </div>
  );
}