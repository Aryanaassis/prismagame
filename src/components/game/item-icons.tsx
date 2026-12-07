// src/components/game/item-icons.tsx
'use client';

import React from 'react';
import { Axe, Pickaxe, Hand, Trees, Mountain, Waves, Leaf, Shield, Shirt, Swords, Bot, Gem, Package, Zap, Activity } from 'lucide-react';
import { Item } from '@/lib/types';

const renderIcon = (Comp: any, size: number) => (Comp ? <Comp size={size} /> : null);

export function getItemIconById(id: string, size: number) {
  switch (id) {
    case 'wood': return renderIcon(Axe, size);
    case 'stone': return renderIcon(Pickaxe, size);
    case 'berries': return renderIcon(Hand, size);
    case 'iron-ore': return renderIcon(Pickaxe, size);
    case 'cactus-fiber': return renderIcon(Leaf, size);
    case 'sandstone': return renderIcon(Mountain, size);
    case 'kelp': return renderIcon(Waves, size);
    case 'fish': return renderIcon(Waves, size);
    // Ícones para itens de alquimia
    case 'healing-potion-basic': return renderIcon(Bot, size);
    case 'mana-potion-basic': return renderIcon(Bot, size);
    case 'strength-potion': return renderIcon(Activity, size);
    case 'speed-potion': return renderIcon(Zap, size);
    case 'defense-potion': return renderIcon(Shield, size);
    case 'anti-venom-potion': return renderIcon(Bot, size);
    case 'healing-potion': return renderIcon(Bot, size);
    case 'mana-potion': return renderIcon(Bot, size);
    default:
      return null;
  }
}

export function getItemIconByType(type: Item['type'], size: number) {
  switch (type) {
    case 'resource': return renderIcon(Package, size);
    case 'consumable': return renderIcon(Bot, size);
    case 'weapon': return renderIcon(Swords, size);
    case 'armor': return renderIcon(Shirt, size);
    case 'shield': return renderIcon(Shield, size);
    case 'accessory': return renderIcon(Gem, size);
    default: return renderIcon(Trees, size);
  }
}

export function ItemIcon({ item, size = 28 }: { item: Item; size?: number }) {
  const byId = getItemIconById(item.id, size);
  if (byId) return byId;
  return getItemIconByType(item.type, size);
}