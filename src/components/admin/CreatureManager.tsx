
'use client';

import { useState, useEffect } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Enemy } from '@/lib/types';
import { Pencil } from 'lucide-react';

const CreatureForm = ({ creature, onSave, onCancel }: { creature: Partial<Enemy>, onSave: (data: Enemy) => void, onCancel: () => void }) => {
    const [formData, setFormData] = useState<Partial<Enemy>>(creature);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type } = e.target;
        
        if (name.includes('.')) {
            const [parent, child] = name.split('.');
            setFormData(prev => ({
                ...prev,
                [parent]: {
                    ...(prev as any)[parent],
                    [child]: type === 'number' ? Number(value) : value
                }
            }));
        } else {
             setFormData(prev => ({ ...prev, [name]: type === 'number' ? Number(value) : value }));
        }
    };
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        // Simple validation
        if (!formData.id || !formData.name) {
            alert('ID and Name are required.');
            return;
        }
        onSave(formData as Enemy);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label htmlFor="id">ID</Label>
                    <Input id="id" name="id" value={formData.id || ''} onChange={handleChange} required disabled={!!creature.id} />
                </div>
                <div>
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" name="name" value={formData.name || ''} onChange={handleChange} required />
                </div>
                <div>
                    <Label htmlFor="hp">HP</Label>
                    <Input id="hp" name="hp" type="number" value={formData.hp || 0} onChange={handleChange} />
                </div>
                <div>
                    <Label htmlFor="attack">Attack</Label>
                    <Input id="attack" name="attack" type="number" value={formData.attack || 0} onChange={handleChange} />
                </div>
                <div>
                    <Label htmlFor="defense">Defense</Label>
                    <Input id="defense" name="defense" type="number" value={formData.defense || 0} onChange={handleChange} />
                </div>
            </div>
            <h3 className="font-bold">Rewards</h3>
            <div className="grid grid-cols-2 gap-4 border p-4 rounded-md">
                 <div>
                    <Label htmlFor="rewards.exp">EXP</Label>
                    <Input id="rewards.exp" name="rewards.exp" type="number" value={formData.rewards?.exp || 0} onChange={handleChange} />
                </div>
                 <div>
                    <Label htmlFor="rewards.gold">Gold</Label>
                    <Input id="rewards.gold" name="rewards.gold" type="number" value={formData.rewards?.gold || 0} onChange={handleChange} />
                </div>
            </div>

            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
                <Button type="submit">Save</Button>
            </div>
        </form>
    );
};

export default function CreatureManager({ editId, onBackToCatalog }: { editId?: string, onBackToCatalog?: () => void }) {
    const { enemies, updateEnemy } = usePlayer();
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingCreature, setEditingCreature] = useState<Partial<Enemy> | null>(null);

    useEffect(() => {
        if (!editId) return;
        const target = enemies.find(e => e.id === editId);
        if (target) {
            setEditingCreature(target);
            setIsDialogOpen(true);
        }
    }, [editId, enemies]);

    const handleSave = (creatureData: Enemy) => {
        updateEnemy(creatureData);
        setIsDialogOpen(false);
        setEditingCreature(null);
    };
    
    const handleEdit = (creature: Enemy) => {
        setEditingCreature(creature);
        setIsDialogOpen(true);
    }

    return (
        <div>
             <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{editingCreature?.id ? 'Edit Creature' : 'Add Creature'}</DialogTitle>
                    </DialogHeader>
                    {editingCreature && <CreatureForm creature={editingCreature} onSave={handleSave} onCancel={() => setIsDialogOpen(false)} />}
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => { setIsDialogOpen(false); onBackToCatalog?.(); }}>Voltar ao Catálogo</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>HP</TableHead>
                        <TableHead>Attack</TableHead>
                        <TableHead>Defense</TableHead>
                        <TableHead>Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {enemies.map((enemy) => (
                        <TableRow key={enemy.id}>
                            <TableCell>{enemy.name} <span className="text-muted-foreground text-xs">({enemy.id})</span></TableCell>
                            <TableCell>{enemy.hp}</TableCell>
                            <TableCell>{enemy.attack}</TableCell>
                            <TableCell>{enemy.defense}</TableCell>
                            <TableCell>
                                <Button variant="ghost" size="icon" onClick={() => handleEdit(enemy)}>
                                    <Pencil className="h-4 w-4" />
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
