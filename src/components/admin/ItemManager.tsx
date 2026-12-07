
'use client';

import { useState, useEffect } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Item } from '@/lib/types';
import { ItemIcon } from '@/components/game/item-icons';
import { Pencil } from 'lucide-react';

const ItemForm = ({ item, onSave, onCancel }: { item: Partial<Item>, onSave: (data: Item) => void, onCancel: () => void }) => {
    const [formData, setFormData] = useState<Partial<Item>>(item);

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
        onSave(formData as Item);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <Label htmlFor="id">ID</Label>
                    <Input id="id" name="id" value={formData.id || ''} onChange={handleChange} required disabled={!!item.id} />
                </div>
                <div>
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" name="name" value={formData.name || ''} onChange={handleChange} required />
                </div>
                <div>
                    <Label htmlFor="value">Value (Gold)</Label>
                    <Input id="value" name="value" type="number" value={formData.value || 0} onChange={handleChange} />
                </div>
                 <div>
                    <Label htmlFor="imageUrl">Image URL</Label>
                    <Input id="imageUrl" name="imageUrl" value={formData.imageUrl || ''} onChange={handleChange} />
                </div>
            </div>
            <h3 className="font-bold">Stats</h3>
            <div className="grid grid-cols-2 gap-4 border p-4 rounded-md">
                 <div>
                    <Label htmlFor="stats.attack">Attack</Label>
                    <Input id="stats.attack" name="stats.attack" type="number" value={formData.stats?.attack || 0} onChange={handleChange} />
                </div>
                 <div>
                    <Label htmlFor="stats.defense">Defense</Label>
                    <Input id="stats.defense" name="stats.defense" type="number" value={formData.stats?.defense || 0} onChange={handleChange} />
                </div>
            </div>

            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
                <Button type="submit">Save</Button>
            </div>
        </form>
    );
};

export default function ItemManager({ editId, onBackToCatalog }: { editId?: string, onBackToCatalog?: () => void }) {
    const { items, updateItem } = usePlayer();
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<Partial<Item> | null>(null);

    useEffect(() => {
        if (!editId) return;
        const target = items.find(i => i.id === editId);
        if (target) {
            setEditingItem(target);
            setIsDialogOpen(true);
        }
    }, [editId, items]);

    const handleSave = (itemData: Item) => {
        updateItem(itemData);
        setIsDialogOpen(false);
        setEditingItem(null);
    };
    
    const handleEdit = (item: Item) => {
        setEditingItem(item);
        setIsDialogOpen(true);
    }

    return (
        <div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{editingItem?.id ? 'Edit Item' : 'Add Item'}</DialogTitle>
                    </DialogHeader>
                    {editingItem && <ItemForm item={editingItem} onSave={handleSave} onCancel={() => setIsDialogOpen(false)} />}
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => { setIsDialogOpen(false); onBackToCatalog?.(); }}>Voltar ao Catálogo</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Image</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Value</TableHead>
                        <TableHead>Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {items.map((item) => (
                        <TableRow key={item.id}>
                            <TableCell>
                                <span aria-label={item.name} className="inline-flex items-center justify-center w-8 h-8 bg-muted rounded text-foreground">
                                    <ItemIcon item={item} size={20} />
                                </span>
                            </TableCell>
                            <TableCell>{item.name} <span className="text-muted-foreground text-xs">({item.id})</span></TableCell>
                            <TableCell className="capitalize">{item.type}</TableCell>
                            <TableCell>{item.value || 0}</TableCell>
                            <TableCell>
                                <Button variant="ghost" size="icon" onClick={() => handleEdit(item)}>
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
