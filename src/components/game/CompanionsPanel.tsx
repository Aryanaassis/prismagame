import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePlayer } from '@/contexts/PlayerContext';
import { Companion } from '@/lib/types';

const CompanionsPanel = () => {
  const { player, handleAddCompanion, handleToggleCompanionStatus, startCompanionPlacement, recallCompanion, placeCompanionAtPlayerTile } = usePlayer();
  const companions = player?.companions || [];
  const slots = player?.companionSlots ?? 0;

  const addAdminCompanion = () => {
    const newCompanion: Companion = {
      id: `porter-${Date.now()}`,
      name: 'Porter',
      status: 'following',
      assignedTo: null,
      effects: { speedMultiplier: 0.9 },
    };
    handleAddCompanion(newCompanion);
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="text-lg font-headline">Companions</CardTitle>
          <div className="flex gap-2">
            <div className="text-sm text-muted-foreground">Slots {companions.length}/{slots}</div>
            <Button variant="outline" size="sm" onClick={addAdminCompanion}>Conceder companheiro admin</Button>
          </div>
        </CardHeader>
        <CardContent>
          {companions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum companheiro. Use o botão para adicionar um teste.</p>
          ) : (
            <div className="grid [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))] gap-3">
              {companions.map(c => (
                <div key={c.id} className="border rounded p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-muted">
                      {c.status === 'following' ? 'Acompanhando' : 'Alocado'}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {c.effects?.speedMultiplier && (
                      <div>Velocidade: x{c.effects.speedMultiplier}</div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {c.status === 'following' && (
                      <>
                        <Button variant="outline" size="sm" onClick={() => placeCompanionAtPlayerTile(c.id)}>
                          Posicionar
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleToggleCompanionStatus(c.id)}>
                          Alocar (auto)
                        </Button>
                      </>
                    )}
                    {c.status === 'assigned' && (
                      <>
                        <Button variant="outline" size="sm" onClick={() => recallCompanion(c.id)}>
                          Recolher
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => startCompanionPlacement(c.id)}>
                          Reposicionar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CompanionsPanel;