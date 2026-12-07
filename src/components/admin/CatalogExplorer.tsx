'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { GAME_CATALOG, getEnemy, getRecipe, getItem, getBiomeEnemies, getBiomeCropResources } from '@/lib/game-catalog';
import { ListTree, Package, Hammer, Swords, Map, Leaf } from 'lucide-react';

const CatalogExplorer: React.FC<{ onNavigate?: (payload: { target: 'items' | 'creatures' | 'recipes' | 'biomes'; selectId?: string }) => void }> = ({ onNavigate }) => {
  const [query, setQuery] = React.useState('');

  const items = React.useMemo(() => Object.values(GAME_CATALOG.itemsById), []);
  const recipes = React.useMemo(() => Object.values(GAME_CATALOG.recipesById), []);
  const enemies = React.useMemo(() => Object.values(GAME_CATALOG.enemiesById), []);
  const biomes = GAME_CATALOG.biomes;

  const filteredItems = React.useMemo(() => {
    if (!query) return items.slice(0, 12);
    const q = query.toLowerCase();
    return items.filter(i => i.id.toLowerCase().includes(q) || i.name.toLowerCase().includes(q)).slice(0, 24);
  }, [items, query]);

  const filteredRecipes = React.useMemo(() => {
    if (!query) return recipes.slice(0, 12);
    const q = query.toLowerCase();
    return recipes.filter(r => r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)).slice(0, 24);
  }, [recipes, query]);

  const filteredEnemies = React.useMemo(() => {
    if (!query) return enemies.slice(0, 12);
    const q = query.toLowerCase();
    return enemies.filter(e => e.id.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)).slice(0, 24);
  }, [enemies, query]);

  const stats = React.useMemo(() => {
    return {
      items: items.length,
      recipes: recipes.length,
      enemies: enemies.length,
      biomes: biomes.length,
      cropResources: GAME_CATALOG.cropResources.length,
    };
  }, [items.length, recipes.length, enemies.length, biomes.length]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ListTree className="w-5 h-5" />
          <h2 className="text-2xl font-headline">Catálogo Mestre do Jogo</h2>
        </div>
        <div className="text-sm text-muted-foreground">
          v{GAME_CATALOG.version}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2"><Package className="w-4 h-4"/>Itens</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{stats.items}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2"><Hammer className="w-4 h-4"/>Receitas</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{stats.recipes}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2"><Swords className="w-4 h-4"/>Inimigos</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{stats.enemies}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2"><Map className="w-4 h-4"/>Biomas</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{stats.biomes}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2"><Leaf className="w-4 h-4"/>Plantações</CardTitle>
          </CardHeader>
          <CardContent className="text-3xl font-bold">{stats.cropResources}</CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card>
        <CardHeader>
          <CardTitle>Busca Global</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <Input
              placeholder="Busque por id ou nome (itens, receitas, inimigos)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Items */}
            <div>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><Package className="w-4 h-4"/>Itens</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Tipo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredItems.map(item => (
                    <TableRow key={item.id} className="cursor-pointer hover:bg-muted" onClick={() => onNavigate?.({ target: 'items', selectId: item.id })}>
                      <TableCell className="font-mono text-xs">{item.id}</TableCell>
                      <TableCell>{item.name}</TableCell>
                      <TableCell><Badge variant="outline">{item.type}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Recipes */}
            <div>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><Hammer className="w-4 h-4"/>Receitas</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Saída</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecipes.map(recipe => (
                    <TableRow key={recipe.id} className="cursor-pointer hover:bg-muted" onClick={() => onNavigate?.({ target: 'items', selectId: recipe.output.id })}>
                      <TableCell className="font-mono text-xs">{recipe.id}</TableCell>
                      <TableCell>{recipe.name}</TableCell>
                      <TableCell className="font-mono text-xs">{recipe.output.id}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Enemies */}
            <div>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><Swords className="w-4 h-4"/>Inimigos</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Tier</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEnemies.map(enemy => (
                    <TableRow key={enemy.id} className="cursor-pointer hover:bg-muted" onClick={() => onNavigate?.({ target: 'creatures', selectId: enemy.id })}>
                      <TableCell className="font-mono text-xs">{enemy.id}</TableCell>
                      <TableCell>{enemy.name}</TableCell>
                      <TableCell><Badge variant="secondary">{GAME_CATALOG.enemyTiers[enemy.id] ?? '-'}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Biomes */}
      <Card>
        <CardHeader>
          <CardTitle>Biomas e Relações</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {biomes.map(b => (
              <Card key={b.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2"><Map className="w-4 h-4"/>{b.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div>
                    <div className="text-xs text-muted-foreground">Inimigos ({b.enemies.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {b.enemies.slice(0, 12).map(eid => (
                        <Badge key={eid} variant="outline" className="font-mono text-[10px] cursor-pointer hover:ring-1" onClick={() => onNavigate?.({ target: 'creatures', selectId: eid })}>{eid}</Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Plantações ({b.cropResources.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {b.cropResources.slice(0, 12).map(cid => (
                        <Badge key={cid} variant="outline" className="font-mono text-[10px] cursor-pointer hover:ring-1" onClick={() => onNavigate?.({ target: 'items', selectId: cid })}>{cid}</Badge>
                      ))}
                    </div>
                  </div>
                  {/* Herbs */}
                  <div>
                    <div className="text-xs text-muted-foreground">Ervas ({b.herbs.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {b.herbs.slice(0, 12).map(hid => (
                        <Badge key={hid} variant="outline" className="font-mono text-[10px]">{hid}</Badge>
                      ))}
                    </div>
                  </div>
                  {/* Gatherables */}
                  <div>
                    <div className="text-xs text-muted-foreground">Coletáveis ({b.gatherables.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {b.gatherables.slice(0, 12).map(gid => (
                        <Badge key={gid} variant="outline" className="font-mono text-[10px] cursor-pointer hover:ring-1" onClick={() => onNavigate?.({ target: 'items', selectId: gid })}>{gid}</Badge>
                      ))}
                    </div>
                  </div>
                  {/* NPCs */}
                  <div>
                    <div className="text-xs text-muted-foreground">NPCs ({b.npcs.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {b.npcs.slice(0, 12).map(nid => (
                        <Badge key={nid} variant="outline" className="font-mono text-[10px]">{nid}</Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CatalogExplorer;