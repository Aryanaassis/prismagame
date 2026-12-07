import { Player, Item, InventoryItem, Skill, Enemy, Recipe, Quest, Faction, PlayerFactionStatus, StrongholdClaim, NPC, BuildingTemplate } from './types';

export const mockItems: Item[] = [
  // T0 - Cosmetic/Base
  { id: 'player-avatar', name: 'Aethelred Avatar', description: 'Pixel art portrait of the player character, Aethelred.', imageUrl: 'https://picsum.photos/seed/avatar1/100/100', aiHint: 'pixel character', type: 'cosmetic' },
  
  // T1 Resources & Items
  { id: 'wood', name: 'Wood', description: 'A log of wood from a felled tree.', imageUrl: 'https://picsum.photos/seed/item10/64/64', aiHint: 'pixel wood', type: 'resource', value: 1 },
  { id: 'stone', name: 'Stone', description: 'A common piece of stone.', imageUrl: 'https://picsum.photos/seed/item9/64/64', aiHint: 'pixel rock', type: 'resource', value: 2 },
  { id: 'bone-shards', name: 'Bone Shards', description: 'Sharp fragments of bone from a defeated creature.', imageUrl: 'https://picsum.photos/seed/item14/64/64', aiHint: 'pixel bone', type: 'resource', value: 3 },
  { id: 'torn-cloth', name: 'Torn Cloth', description: 'A scrap of rough, torn cloth.', imageUrl: 'https://picsum.photos/seed/item15/64/64', aiHint: 'pixel cloth', type: 'resource', value: 2 },
  { id: 'berries', name: 'Berries', description: 'A handful of wild berries.', imageUrl: 'https://picsum.photos/seed/item11/64/64', aiHint: 'pixel berries', type: 'consumable', value: 3, effects: { heal: 5 } },
  { id: 'wheat', name: 'Wheat', description: 'Fresh wheat stalks gathered from fields.', imageUrl: 'https://picsum.photos/seed/item31/64/64', aiHint: 'wheat', type: 'resource', value: 3 },
  { id: 'carrot', name: 'Carrot', description: 'A fresh orange carrot from the forest.', imageUrl: 'https://picsum.photos/seed/item74/64/64', aiHint: 'carrot', type: 'consumable', value: 4, effects: { heal: 8 } },
  { id: 'potato', name: 'Potato', description: 'A hearty potato from mountain soil.', imageUrl: 'https://picsum.photos/seed/item75/64/64', aiHint: 'potato', type: 'resource', value: 5 },
  { id: 'tomato', name: 'Tomato', description: 'A juicy red tomato from swampy areas.', imageUrl: 'https://picsum.photos/seed/item76/64/64', aiHint: 'tomato', type: 'consumable', value: 6, effects: { heal: 10 } },
  { id: 'pepper', name: 'Pepper', description: 'A spicy desert pepper with fiery flavor.', imageUrl: 'https://picsum.photos/seed/item77/64/64', aiHint: 'pepper', type: 'resource', value: 8 },
  { id: 'blue-mushroom', name: 'Blue Mushroom', description: 'A rare blue mushroom from tundra regions.', imageUrl: 'https://picsum.photos/seed/item78/64/64', aiHint: 'blue mushroom', type: 'consumable', value: 15, effects: { heal: 20 } },
  { id: 'bread', name: 'Bread', description: 'Simple baked bread; restores some health.', imageUrl: 'https://picsum.photos/seed/item32/64/64', aiHint: 'bread', type: 'consumable', value: 8, effects: { heal: 12 } },
  { id: 'raw-meat', name: 'Raw Meat', description: 'Uncooked meat from wild animals.', imageUrl: 'https://picsum.photos/seed/item33/64/64', aiHint: 'raw meat', type: 'resource', value: 5 },
  { id: 'cooked-meat', name: 'Cooked Meat', description: 'Properly cooked meat; restores more health.', imageUrl: 'https://picsum.photos/seed/item34/64/64', aiHint: 'cooked meat', type: 'consumable', value: 12, effects: { heal: 18 } },
  { id: 'stone-axe', name: 'Stone Axe', description: 'A crude axe for chopping weak trees.', imageUrl: 'https://picsum.photos/seed/item16/64/64', aiHint: 'pixel axe', type: 'weapon', slot: 'mainHand', stats: { attack: 2 }, value: 15 },
  { id: 'stone-pickaxe', name: 'Stone Pickaxe', description: 'A crude pickaxe for mining soft rock.', imageUrl: 'https://picsum.photos/seed/item17/64/64', aiHint: 'pixel pickaxe', type: 'weapon', slot: 'mainHand', stats: { attack: 1 }, value: 15 },
  { id: 'cloth-armor', name: 'Cloth Armor', description: 'Simple armor made from scraps of cloth.', imageUrl: 'https://picsum.photos/seed/item18/64/64', aiHint: 'pixel tunic', type: 'armor', slot: 'body', stats: { defense: 2 }, value: 20 },
  { id: 'stone-sword', name: 'Stone Sword', description: 'A crude but effective sword made of stone.', imageUrl: 'https://picsum.photos/seed/item13/64/64', aiHint: 'pixel stone sword', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 3 }, value: 20 },
  { id: 'wooden-sword', name: 'Wooden Sword', description: 'A simple wooden practice sword.', imageUrl: 'https://picsum.photos/seed/item30/64/64', aiHint: 'wooden sword', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 1 }, value: 10 },
  { id: 'wooden-club', name: 'Wooden Club', description: 'A sturdy wooden club used as a basic weapon.', imageUrl: 'https://picsum.photos/seed/item35/64/64', aiHint: 'wood club', type: 'weapon', slot: 'mainHand', damageType: 'blunt', stats: { attack: 2 }, value: 12 },
  
  // T2 Resources & Items
  { id: 'wolf-pelt', name: 'Wolf Pelt', description: 'The thick and coarse fur of a wolf.', imageUrl: 'https://picsum.photos/seed/item19/64/64', aiHint: 'animal hide', type: 'resource', value: 15 },
  { id: 'wolf-fang', name: 'Wolf Fang', description: 'A sharp canine tooth from a wolf.', imageUrl: 'https://picsum.photos/seed/item20/64/64', aiHint: 'animal tooth', type: 'resource', value: 10 },
  { id: 'honey', name: 'Honey', description: 'Sweet honey harvested from giant bees.', imageUrl: 'https://picsum.photos/seed/item45/64/64', aiHint: 'honey', type: 'consumable', value: 10, effects: { heal: 10 } },
  { id: 'bee-stinger', name: 'Bee Stinger', description: 'A sharp stinger from a giant bee.', imageUrl: 'https://picsum.photos/seed/item46/64/64', aiHint: 'stinger', type: 'resource', value: 8 },
  { id: 'silk-armor', name: 'Silk Armor', description: 'Light, agile armor crafted from spider silk.', imageUrl: 'https://picsum.photos/seed/item47/64/64', aiHint: 'silk armor', type: 'armor', slot: 'body', stats: { defense: 6 }, value: 140, requirements: { level: 7 } },
  { id: 'owlbear-feather', name: 'Owlbear Feather', description: 'A large feather from an owlbear.', imageUrl: 'https://picsum.photos/seed/item48/64/64', aiHint: 'feather', type: 'resource', value: 18 },
  { id: 'owlbear-claw', name: 'Owlbear Claw', description: 'A deadly claw from an owlbear.', imageUrl: 'https://picsum.photos/seed/item49/64/64', aiHint: 'claw', type: 'resource', value: 22 },
  { id: 'owlbear-battle-axe', name: 'Owlbear Battle Axe', description: 'A brutal battle axe reinforced with owlbear claw.', imageUrl: 'https://picsum.photos/seed/item50/64/64', aiHint: 'battle axe', type: 'weapon', slot: 'mainHand', stats: { attack: 14 }, value: 260, requirements: { level: 12 } },
  { id: 'stinger-dart', name: 'Bee Stinger Dart', description: 'A light throwing dart tipped with a bee stinger.', imageUrl: 'https://picsum.photos/seed/item71/64/64', aiHint: 'dart', type: 'weapon', slot: 'mainHand', damageType: 'piercing', stats: { attack: 3 }, value: 35, requirements: { level: 4 } },
  { id: 'spider-silk', name: 'Spider Silk', description: 'Fine, strong silk produced by giant spiders.', imageUrl: 'https://picsum.photos/seed/item36/64/64', aiHint: 'spider silk', type: 'resource', value: 25 },
  { id: 'boar-hide', name: 'Boar Hide', description: 'A tough hide from wild boars.', imageUrl: 'https://picsum.photos/seed/item37/64/64', aiHint: 'boar hide', type: 'resource', value: 12 },
  { id: 'rustic-leather-armor', name: 'Rustic Leather Armor', description: 'Rugged armor crafted from boar hides.', imageUrl: 'https://picsum.photos/seed/item38/64/64', aiHint: 'rustic leather armor', type: 'armor', slot: 'body', stats: { defense: 4 }, value: 80, requirements: { level: 4 } },
  { id: 'leather-armor', name: 'Leather Armor', description: 'Armor crafted from sturdy wolf pelts.', imageUrl: 'https://picsum.photos/seed/item21/64/64', aiHint: 'leather armor', type: 'armor', slot: 'body', stats: { defense: 5 }, value: 100, requirements: { level: 5 } },
  { id: 'wolf-fang-daggers', name: 'Wolf Fang Daggers', description: 'Dual daggers made from sharpened wolf fangs.', imageUrl: 'https://picsum.photos/seed/item39/64/64', aiHint: 'daggers', type: 'weapon', slot: 'mainHand', damageType: 'piercing', stats: { attack: 6 }, value: 120, requirements: { level: 6 } },
  
  // T3 Resources & Items
  { id: 'iron-ore', name: 'Iron Ore', description: 'A chunk of rock containing iron.', imageUrl: 'https://picsum.photos/seed/item22/64/64', aiHint: 'iron ore', type: 'resource', value: 20 },
  { id: 'charcoal', name: 'Charcoal', description: 'Charred wood used as basic fuel for smelting.', imageUrl: 'https://picsum.photos/seed/item40/64/64', aiHint: 'charcoal', type: 'resource', value: 6 },
  { id: 'coal', name: 'Coal', description: 'Higher-quality coal suitable for advanced forging.', imageUrl: 'https://picsum.photos/seed/item41/64/64', aiHint: 'coal', type: 'resource', value: 20 },
  { id: 'iron-ingot', name: 'Iron Ingot', description: 'A bar of refined iron, ready for forging.', imageUrl: 'https://picsum.photos/seed/item23/64/64', aiHint: 'metal bar', type: 'resource', value: 50 },
  { id: 'iron-sword', name: 'Iron Sword', description: 'A basic but reliable iron sword.', imageUrl: 'https://picsum.photos/seed/item1/64/64', aiHint: 'pixel sword', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 10 }, value: 150, requirements: { level: 10 } },
  { id: 'iron-axe', name: 'Iron Axe', description: 'A sturdy iron axe for woodcutting and combat.', imageUrl: 'https://picsum.photos/seed/item42/64/64', aiHint: 'iron axe', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 9 }, value: 140, requirements: { level: 10 } },
  { id: 'iron-pickaxe', name: 'Iron Pickaxe', description: 'An iron pickaxe capable of mining tougher rock.', imageUrl: 'https://picsum.photos/seed/item43/64/64', aiHint: 'iron pickaxe', type: 'weapon', slot: 'mainHand', damageType: 'blunt', stats: { attack: 7 }, value: 150, requirements: { level: 10 } },
  { id: 'iron-armor', name: 'Iron Armor', description: 'Solid plate armor forged from iron.', imageUrl: 'https://picsum.photos/seed/item24/64/64', aiHint: 'plate armor', type: 'armor', slot: 'body', stats: { defense: 12 }, value: 300, requirements: { level: 12 } },

  // T4 Resources & Items
  { id: 'golem-fragment', name: 'Golem Fragment', description: 'An inert, heavy piece of a rock golem.', imageUrl: 'https://picsum.photos/seed/item25/64/64', aiHint: 'magic rock', type: 'resource', value: 80 },
  { id: 'basilisk-hide', name: 'Basilisk Hide', description: 'Tough hide resistant to toxins.', imageUrl: 'https://picsum.photos/seed/item51/64/64', aiHint: 'basilisk hide', type: 'resource', value: 60 },
  { id: 'venom-gland', name: 'Venom Gland', description: 'A gland containing potent venom.', imageUrl: 'https://picsum.photos/seed/item52/64/64', aiHint: 'venom gland', type: 'resource', value: 40 },
  { id: 'anti-venom-boots', name: 'Anti-venom Boots', description: 'Boots made of basilisk hide, resistant to poison.', imageUrl: 'https://picsum.photos/seed/item53/64/64', aiHint: 'boots', type: 'armor', slot: 'feet', stats: { defense: 3 }, value: 180, requirements: { level: 18 } },

  // Biome-specific additions
  { id: 'cactus-fiber', name: 'Cactus Fiber', description: 'Strong fibers harvested from desert cacti.', imageUrl: 'https://picsum.photos/seed/item26/64/64', aiHint: 'desert fiber', type: 'resource', value: 8 },
  { id: 'sandstone', name: 'Sandstone', description: 'Layered, fine-grained desert sandstone.', imageUrl: 'https://picsum.photos/seed/item27/64/64', aiHint: 'sandstone', type: 'resource', value: 6 },
  { id: 'kelp', name: 'Kelp', description: 'A ribbon of kelp from shallow waters.', imageUrl: 'https://picsum.photos/seed/item28/64/64', aiHint: 'seaweed', type: 'resource', value: 5 },
  { id: 'fish', name: 'Fish', description: 'A small river fish; restores a little health.', imageUrl: 'https://picsum.photos/seed/item29/64/64', aiHint: 'fish', type: 'consumable', value: 4, effects: { heal: 6 } },
  { id: 'raw-obsidian', name: 'Raw Obsidian', description: 'Volcanic glass collected from cooled lava flows.', imageUrl: 'https://picsum.photos/seed/item54/64/64', aiHint: 'obsidian', type: 'resource', value: 120 },
  { id: 'obsidian-sword', name: 'Obsidian Sword', description: 'A sharp but brittle obsidian blade.', imageUrl: 'https://picsum.photos/seed/item55/64/64', aiHint: 'obsidian sword', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 24 }, value: 600, requirements: { level: 30 } },
  { id: 'obsidian-axe', name: 'Obsidian Axe', description: 'An axe with an obsidian edge; high damage, low durability.', imageUrl: 'https://picsum.photos/seed/item56/64/64', aiHint: 'obsidian axe', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 22 }, value: 560, requirements: { level: 30 } },
  { id: 'chitin-plate', name: 'Chitin Plate', description: 'Hardened chitin obtained from desert creatures.', imageUrl: 'https://picsum.photos/seed/item57/64/64', aiHint: 'chitin plate', type: 'resource', value: 90 },
  { id: 'chitin-armor', name: 'Chitin Armor', description: 'Armor crafted from chitin plates; strong physical defense.', imageUrl: 'https://picsum.photos/seed/item58/64/64', aiHint: 'chitin armor', type: 'armor', slot: 'body', stats: { defense: 16 }, value: 650, requirements: { level: 32 } },
  { id: 'steel-ingot', name: 'Steel Ingot', description: 'A bar of strong, refined steel.', imageUrl: 'https://picsum.photos/seed/item26/64/64', aiHint: 'shiny metal bar', type: 'resource', value: 150 },
  { id: 'steel-pickaxe', name: 'Steel Pickaxe', description: 'A powerful pickaxe capable of mining hard materials.', imageUrl: 'https://picsum.photos/seed/item27/64/64', aiHint: 'steel pickaxe', type: 'weapon', slot: 'mainHand', damageType: 'blunt', stats: { attack: 8 }, value: 400, requirements: { level: 20 } },
  { id: 'steel-sword', name: 'Steel Sword', description: 'A well-balanced and sharp steel sword.', imageUrl: 'https://picsum.photos/seed/item28/64/64', aiHint: 'steel sword', type: 'weapon', slot: 'mainHand', damageType: 'slashing', stats: { attack: 20 }, value: 500, requirements: { level: 20 } },
  { id: 'steel-armor', name: 'Steel Armor', description: 'Heavy armor providing excellent protection.', imageUrl: 'https://picsum.photos/seed/item44/64/64', aiHint: 'steel armor', type: 'armor', slot: 'body', stats: { defense: 20 }, value: 700, requirements: { level: 20 } },
  { id: 'froststeel-ore', name: 'Froststeel Ore', description: 'A rare frozen ore found in glacial regions.', imageUrl: 'https://picsum.photos/seed/item59/64/64', aiHint: 'icy ore', type: 'resource', value: 220 },
  { id: 'frost-wolf-pelt', name: 'Frost Wolf Pelt', description: 'Thick pelt of a frost wolf.', imageUrl: 'https://picsum.photos/seed/item60/64/64', aiHint: 'frost pelt', type: 'resource', value: 110 },
  { id: 'frozen-heart', name: 'Frozen Heart', description: 'A magical core radiating cold energy.', imageUrl: 'https://picsum.photos/seed/item61/64/64', aiHint: 'frozen heart', type: 'resource', value: 180 },
  { id: 'froststeel-ingot', name: 'Froststeel Ingot', description: 'Refined ingot imbued with cold resilience.', imageUrl: 'https://picsum.photos/seed/item62/64/64', aiHint: 'froststeel bar', type: 'resource', value: 300 },
  { id: 'froststeel-sword', name: 'Froststeel Sword', description: 'A sword forged from froststeel; excels in cold climates.', imageUrl: 'https://picsum.photos/seed/item63/64/64', aiHint: 'frost sword', type: 'weapon', slot: 'mainHand', stats: { attack: 28 }, value: 900, requirements: { level: 40 } },
  { id: 'froststeel-armor', name: 'Froststeel Armor', description: 'Armor offering exceptional cold resistance.', imageUrl: 'https://picsum.photos/seed/item64/64/64', aiHint: 'frost armor', type: 'armor', slot: 'body', stats: { defense: 26 }, value: 1000, requirements: { level: 40 } },
  { id: 'frost-wolf-hide-armor', name: 'Frost Wolf Hide Armor', description: 'Warm armor crafted from frost wolf pelts.', imageUrl: 'https://picsum.photos/seed/item72/64/64', aiHint: 'wolf hide armor', type: 'armor', slot: 'body', stats: { defense: 22 }, value: 850, requirements: { level: 40 } },
  { id: 'anti-venom-potion', name: 'Anti-venom Potion', description: 'Neutralizes poison effects; restores minor health.', imageUrl: 'https://picsum.photos/seed/item73/64/64', aiHint: 'anti venom', type: 'consumable', value: 60, effects: { heal: 8, curePoison: true, poisonResistMs: 3 * 60 * 1000 } },

  // T7+ placeholders
  { id: 'mithril-ingot', name: 'Mithril Ingot', description: 'A light yet incredibly strong metal.', imageUrl: 'https://picsum.photos/seed/item65/64/64', aiHint: 'mithril bar', type: 'resource', value: 600 },
  { id: 'adamantine-ingot', name: 'Adamantine Ingot', description: 'A super-dense, near-unbreakable metal.', imageUrl: 'https://picsum.photos/seed/item66/64/64', aiHint: 'adamantine bar', type: 'resource', value: 800 },
  { id: 'ethereal-essence', name: 'Ethereal Essence', description: 'Condensed essence from mythical sources.', imageUrl: 'https://picsum.photos/seed/item67/64/64', aiHint: 'ethereal essence', type: 'resource', value: 500 },
  { id: 'legendary-fragment', name: 'Legendary Fragment', description: 'A fragment of ancient power.', imageUrl: 'https://picsum.photos/seed/item68/64/64', aiHint: 'legendary fragment', type: 'resource', value: 700 },
  { id: 'mithril-sword', name: 'Mithril Sword', description: 'A fast, razor-sharp mithril blade.', imageUrl: 'https://picsum.photos/seed/item69/64/64', aiHint: 'mithril sword', type: 'weapon', slot: 'mainHand', stats: { attack: 36 }, value: 1500, requirements: { level: 55 } },
  { id: 'adamantine-armor', name: 'Adamantine Armor', description: 'Near-impenetrable plate forged from adamantine.', imageUrl: 'https://picsum.photos/seed/item70/64/64', aiHint: 'adamantine armor', type: 'armor', slot: 'body', stats: { defense: 38 }, value: 1800, requirements: { level: 60 } },

  // Generic/Other
  { id: 'healing-potion', name: 'Healing Potion', description: 'A potion that restores a small amount of health.', imageUrl: 'https://picsum.photos/seed/item7/64/64', aiHint: 'pixel potion', type: 'consumable', value: 15, effects: { heal: 25 } },
  { id: 'mana-potion', name: 'Mana Potion', description: 'A potion that restores a small amount of mana.', imageUrl: 'https://picsum.photos/seed/item8/64/64', aiHint: 'pixel potion blue', type: 'consumable', value: 20 },
  { id: 'slime-gel', name: 'Slime Gel', description: 'A sticky, gelatinous substance.', imageUrl: 'https://picsum.photos/seed/item12/64/64', aiHint: 'green goo', type: 'resource', value: 5 },
  { id: 'wooden-shield', name: 'Wooden Shield', description: 'A simple shield made of wood.', imageUrl: 'https://picsum.photos/seed/item2/64/64', aiHint: 'pixel shield', type: 'shield', slot: 'offHand', stats: { defense: 5 }, value: 40 },
  { id: 'leather-helmet', name: 'Leather Helmet', description: 'A helmet made of hardened leather.', imageUrl: 'https://picsum.photos/seed/item3/64/64', aiHint: 'pixel helmet', type: 'armor', slot: 'head', stats: { defense: 2 }, value: 30 },
  { id: 'chainmail-armor', name: 'Chainmail Armor', description: 'Armor made of interlocking metal rings.', imageUrl: 'https://picsum.photos/seed/item4/64/64', aiHint: 'pixel armor', type: 'armor', slot: 'body', stats: { defense: 8 }, value: 200, requirements: { level: 8 } },
  { id: 'leather-boots', name: 'Leather Boots', description: 'Sturdy boots for long journeys.', imageUrl: 'https://picsum.photos/seed/item5/64/64', aiHint: 'pixel boots', type: 'armor', slot: 'feet', stats: { defense: 1 }, value: 25 },
  { id: 'boots-of-haste', name: 'Botas da Celeridade', description: 'Aumenta sua velocidade em 500% (multiplicador x6).', imageUrl: 'https://picsum.photos/seed/boots-haste/64/64', aiHint: 'speed boots', type: 'armor', slot: 'feet', effects: { speedMultiplier: 6 }, value: 800, adminOnly: true },
  { id: 'gold-ring', name: 'Gold Ring', description: 'A simple gold ring.', imageUrl: 'https://picsum.photos/seed/item6/64/64', aiHint: 'pixel ring', type: 'accessory', slot: 'ring1', value: 100 },

  // Construction Kits (MVP)
  { id: 'kit-smelter-t1', name: 'Kit: Smelter T1', description: 'Kit de construção para erguer uma Fundição (T1).', imageUrl: 'https://picsum.photos/seed/kit-smelter/64/64', aiHint: 'construction kit', type: 'consumable', value: 120, effects: { buildTemplateId: 'smelter-t1', buildTimeMs: 20_000 } },
  { id: 'kit-forge-t1', name: 'Kit: Forge T1', description: 'Kit de construção para erguer uma Forja (T1).', imageUrl: 'https://picsum.photos/seed/kit-forge/64/64', aiHint: 'construction kit', type: 'consumable', value: 140, effects: { buildTemplateId: 'forge-t1', buildTimeMs: 25_000 } },
  { id: 'kit-camp-t1', name: 'Kit: Camp T1', description: 'Kit de construção para erguer um Acampamento (T1).', imageUrl: 'https://picsum.photos/seed/kit-camp/64/64', aiHint: 'construction kit', type: 'consumable', value: 80, effects: { buildTemplateId: 'camp-t1', buildTimeMs: 15_000 } },
  // Estradas (Fundação)
  { id: 'kit-road-foundation', name: 'Kit: Fundação de Estrada', description: 'Kit para preparar fundação de um segmento de estrada.', imageUrl: 'https://picsum.photos/seed/kit-road/64/64', aiHint: 'road construction kit', type: 'consumable', value: 40, effects: { buildTemplateId: 'road-foundation', buildTimeMs: 5_000 } },
  // Estradas (Segmento)
  { id: 'kit-road-segment', name: 'Kit: Segmento de Estrada', description: 'Kit para construir um segmento de estrada (borda→centro).', imageUrl: 'https://picsum.photos/seed/kit-road-seg/64/64', aiHint: 'road segment kit', type: 'consumable', value: 25, effects: { buildTemplateId: 'road-segment', buildTimeMs: 8_000 } },
  // Estradas (Teste - Criador Instantâneo)
  { id: 'road-creator-instant', name: 'Criador Instantâneo de Estradas', description: 'Cria segmentos de estrada instantaneamente em uma linha para testes.', imageUrl: 'https://picsum.photos/seed/road-instant/64/64', aiHint: 'road segment instant creator', type: 'consumable', value: 0, adminOnly: true, effects: { buildTemplateId: 'road-segment', buildTimeMs: 0 } },
  // Admin-only consumable scrolls (for testing recipe learning)
  { id: 'scroll-iron-ingot', name: 'Pergaminho: Receita de Lingote de Ferro', description: 'Consumível que ensina a receita de Lingote de Ferro ao usar.', imageUrl: 'https://picsum.photos/seed/scroll-iron/64/64', aiHint: 'scroll', type: 'consumable', value: 50, adminOnly: true, effects: { learnRecipeId: 'iron-ingot' } },
  
  // Itens de Alquimia - Ingredientes
  { id: 'water', name: 'Água', description: 'Água pura para preparações alquímicas.', imageUrl: 'https://picsum.photos/seed/water/64/64', aiHint: 'water', type: 'resource', value: 1 },
  { id: 'purified-water', name: 'Água Purificada', description: 'Água destilada para poções avançadas.', imageUrl: 'https://picsum.photos/seed/purified-water/64/64', aiHint: 'purified water', type: 'resource', value: 5 },
  { id: 'alchemical-salt', name: 'Sal Alquímico', description: 'Sal purificado para processos de fusão.', imageUrl: 'https://picsum.photos/seed/alchemical-salt/64/64', aiHint: 'salt', type: 'resource', value: 15 },
  { id: 'crystal-dust', name: 'Pó de Cristal', description: 'Pó de cristal mágico para poções de agilidade.', imageUrl: 'https://picsum.photos/seed/crystal-dust/64/64', aiHint: 'crystal dust', type: 'resource', value: 20 },
  { id: 'magical-ether', name: 'Éter Mágico', description: 'Éter puro para poções de invisibilidade.', imageUrl: 'https://picsum.photos/seed/magical-ether/64/64', aiHint: 'magical ether', type: 'resource', value: 50 },

  // Itens de Alquimia - Poções
  { id: 'healing-potion-basic', name: 'Poção de Cura Básica', description: 'Uma poção que restora uma quantidade moderada de saúde.', imageUrl: 'https://picsum.photos/seed/healing-potion-basic/64/64', aiHint: 'red potion', type: 'consumable', value: 25, effects: { heal: 35 } },
  { id: 'mana-potion-basic', name: 'Poção de Mana Básica', description: 'Uma poção que restora uma quantidade moderada de mana.', imageUrl: 'https://picsum.photos/seed/mana-potion-basic/64/64', aiHint: 'blue potion', type: 'consumable', value: 30, effects: { restoreMana: 25 } },
  { id: 'strength-potion', name: 'Poção de Força', description: 'Uma poção que aumenta temporariamente a força.', imageUrl: 'https://picsum.photos/seed/strength-potion/64/64', aiHint: 'strength potion', type: 'consumable', value: 40 },
  { id: 'speed-potion', name: 'Poção de Velocidade', description: 'Uma poção que aumenta temporariamente a velocidade.', imageUrl: 'https://picsum.photos/seed/speed-potion/64/64', aiHint: 'speed potion', type: 'consumable', value: 45, effects: { speedMultiplier: 1.3 } },
  { id: 'defense-potion', name: 'Poção de Defesa', description: 'Uma poção que aumenta temporariamente a defesa.', imageUrl: 'https://picsum.photos/seed/defense-potion/64/64', aiHint: 'defense potion', type: 'consumable', value: 35 },
];

export const mockMerchantInventory: InventoryItem[] = [
    { id: 'healing-potion', quantity: 20 },
    { id: 'mana-potion', quantity: 15 },
    { id: 'wooden-shield', quantity: 2 },
    { id: 'leather-helmet', quantity: 3 },
    { id: 'stone-pickaxe', quantity: 5 },
];

export const mockEnemies: Enemy[] = [
  {
    id: 'goblin',
    name: 'Goblin',
    hp: 25,
    attack: 5,
    defense: 2,
    weaknesses: ['fire', 'piercing'],
    resistances: ['poison'],
    rewards: {
      exp: 10,
      gold: 5,
      loot: [{ id: 'torn-cloth', quantity: 1 }],
    },
  },
  {
    id: 'wolf',
    name: 'Wolf',
    hp: 40,
    attack: 8,
    defense: 4,
    weaknesses: ['lightning'],
    resistances: ['cold'],
    rewards: {
      exp: 25,
      gold: 10,
      loot: [{ id: 'wolf-pelt', quantity: 1 }],
    },
  },
  {
    id: 'rock-golem',
    name: 'Rock Golem',
    hp: 100,
    attack: 12,
    defense: 15,
    weaknesses: ['water', 'magic'],
    resistances: ['piercing', 'slashing'],
    rewards: {
      exp: 100,
      gold: 50,
      loot: [{ id: 'golem-fragment', quantity: 1 }],
    },
  },
  {
    id: 'dune-scorpion',
    name: 'Dune Scorpion',
    hp: 45,
    attack: 9,
    defense: 3,
    weaknesses: ['blunt'],
    resistances: ['poison'],
    rewards: {
      exp: 30,
      gold: 12,
      loot: [{ id: 'cactus-fiber', quantity: 1 }],
    },
  },
  {
    id: 'piranha',
    name: 'Piranha',
    hp: 20,
    attack: 6,
    defense: 1,
    weaknesses: ['lightning', 'piercing'],
    resistances: ['fire'],
    rewards: {
      exp: 12,
      gold: 4,
      loot: [{ id: 'fish', quantity: 1 }],
    },
  },
  {
    id: 'water-serpent',
    name: 'Water Serpent',
    hp: 80,
    attack: 14,
    defense: 6,
    weaknesses: ['lightning', 'piercing'],
    resistances: ['fire'],
    rewards: {
      exp: 80,
      gold: 40,
      loot: [{ id: 'kelp', quantity: 2 }],
    },
  },
  // Tier 2–6 and biome-specific additions
  {
    id: 'giant-bee',
    name: 'Giant Bee',
    hp: 35,
    attack: 6,
    defense: 3,
    weaknesses: ['fire'],
    resistances: ['poison'],
    rewards: {
      exp: 22,
      gold: 12,
      loot: [
        { id: 'honey', quantity: 1 },
        { id: 'bee-stinger', quantity: 1 },
      ],
    },
  },
  {
    id: 'giant-spider',
    name: 'Giant Spider',
    hp: 50,
    attack: 10,
    defense: 4,
    rewards: {
      exp: 40,
      gold: 20,
      loot: [{ id: 'spider-silk', quantity: 2 }],
    },
  },
  {
    id: 'boar',
    name: 'Boar',
    hp: 45,
    attack: 9,
    defense: 5,
    weaknesses: ['piercing'],
    resistances: ['blunt'],
    rewards: {
      exp: 35,
      gold: 15,
      loot: [{ id: 'boar-hide', quantity: 1 }],
    },
  },
  {
    id: 'owlbear',
    name: 'Owlbear',
    hp: 120,
    attack: 18,
    defense: 12,
    rewards: {
      exp: 120,
      gold: 80,
      loot: [
        { id: 'owlbear-feather', quantity: 1 },
        { id: 'owlbear-claw', quantity: 1 },
      ],
    },
  },
  {
    id: 'basilisk',
    name: 'Basilisk',
    hp: 140,
    attack: 20,
    defense: 14,
    weaknesses: ['fire'],
    resistances: ['poison'],
    rewards: {
      exp: 150,
      gold: 100,
      loot: [
        { id: 'basilisk-hide', quantity: 1 },
        { id: 'venom-gland', quantity: 1 },
      ],
    },
  },
  {
    id: 'obsidian-elemental',
    name: 'Obsidian Elemental',
    hp: 160,
    attack: 22,
    defense: 16,
    weaknesses: ['water'],
    resistances: ['fire'],
    rewards: {
      exp: 160,
      gold: 120,
      loot: [{ id: 'raw-obsidian', quantity: 1 }],
    },
  },
  {
    id: 'desert-beetle',
    name: 'Desert Beetle',
    hp: 60,
    attack: 12,
    defense: 6,
    weaknesses: ['fire'],
    resistances: ['piercing'],
    rewards: {
      exp: 50,
      gold: 25,
      loot: [{ id: 'chitin-plate', quantity: 1 }],
    },
  },
  {
    id: 'frost-wolf',
    name: 'Frost Wolf',
    hp: 90,
    attack: 16,
    defense: 10,
    weaknesses: ['fire'],
    resistances: ['cold'],
    rewards: {
      exp: 90,
      gold: 50,
      loot: [{ id: 'frost-wolf-pelt', quantity: 1 }],
    },
  },
  {
    id: 'glacial-golem',
    name: 'Glacial Golem',
    hp: 200,
    attack: 24,
    defense: 20,
    weaknesses: ['fire'],
    resistances: ['cold', 'piercing'],
    rewards: {
      exp: 200,
      gold: 150,
      loot: [
        { id: 'froststeel-ore', quantity: 1 },
        { id: 'frozen-heart', quantity: 1 },
      ],
    },
  },
];

// Shared enemy tier mapping (by enemy id)
export const ENEMY_TIERS: Record<string, number> = {
  'goblin': 2,
  'boar': 2,
  'piranha': 2,
  'wolf': 3,
  'giant-bee': 3,
  'desert-beetle': 3,
  'giant-spider': 4,
  'frost-wolf': 4,
  'rock-golem': 5,
  'owlbear': 5,
  'water-serpent': 5,
  'dune-scorpion': 5,
  'basilisk': 6,
  'glacial-golem': 6,
  'obsidian-elemental': 6,
};

// Shared hunt tables per biome (ids and percent chances)
export const HUNT_TABLES: Record<'forest' | 'plains' | 'mountain' | 'water' | 'desert' | 'swamp' | 'tundra' | 'savanna' | 'jungle' | 'coast' | 'glacier' | 'volcanic', { id: string; chance: number }[]> = {
  forest: [
    { id: 'goblin', chance: 45 },
    { id: 'wolf', chance: 22 },
    { id: 'boar', chance: 15 },
    { id: 'giant-bee', chance: 10 },
    { id: 'giant-spider', chance: 6 },
    { id: 'owlbear', chance: 2 },
  ],
  plains: [
    { id: 'goblin', chance: 40 },
    { id: 'wolf', chance: 35 },
    { id: 'boar', chance: 25 },
  ],
  mountain: [
    { id: 'goblin', chance: 48 },
    { id: 'frost-wolf', chance: 25 },
    { id: 'rock-golem', chance: 17 },
    { id: 'basilisk', chance: 6 },
    { id: 'glacial-golem', chance: 4 },
  ],
  water: [
    { id: 'piranha', chance: 85 },
    { id: 'water-serpent', chance: 15 },
  ],
  desert: [
    { id: 'dune-scorpion', chance: 60 },
    { id: 'desert-beetle', chance: 30 },
    { id: 'obsidian-elemental', chance: 10 },
  ],
  swamp: [
    { id: 'giant-spider', chance: 50 },
    { id: 'goblin', chance: 30 },
    { id: 'boar', chance: 20 },
  ],
  tundra: [
    { id: 'frost-wolf', chance: 55 },
    { id: 'goblin', chance: 25 },
    { id: 'rock-golem', chance: 10 },
    { id: 'glacial-golem', chance: 5 },
    { id: 'basilisk', chance: 5 },
  ],
  savanna: [
    { id: 'wolf', chance: 40 },
    { id: 'boar', chance: 35 },
    { id: 'goblin', chance: 25 },
  ],
  jungle: [
    { id: 'giant-spider', chance: 40 },
    { id: 'giant-bee', chance: 30 },
    { id: 'goblin', chance: 20 },
    { id: 'owlbear', chance: 10 },
  ],
  coast: [
    { id: 'piranha', chance: 50 },
    { id: 'water-serpent', chance: 10 },
    { id: 'goblin', chance: 20 },
    { id: 'boar', chance: 20 },
  ],
  glacier: [
    { id: 'frost-wolf', chance: 50 },
    { id: 'glacial-golem', chance: 15 },
    { id: 'rock-golem', chance: 15 },
    { id: 'goblin', chance: 20 },
  ],
  volcanic: [
    { id: 'dune-scorpion', chance: 35 },
    { id: 'obsidian-elemental', chance: 25 },
    { id: 'desert-beetle', chance: 20 },
    { id: 'rock-golem', chance: 10 },
    { id: 'goblin', chance: 10 },
  ],
};

// Modelos de Construções (MVP)
export const mockBuildingTemplates: BuildingTemplate[] = [
  {
    id: 'smelter-t1',
    name: 'Smelter',
    description: 'Permite fundir minérios básicos em lingotes (T1).',
    allowedBiomes: ['mountain', 'plains', 'forest'],
    cost: [
      { id: 'wood', quantity: 5 },
      { id: 'stone', quantity: 5 },
    ],
    provides: { stationId: 'smelter', tier: 1 },
  },
  {
    id: 'forge-t1',
    name: 'Forge',
    description: 'Oferece uma forja básica para trabalhar metal (T1).',
    allowedBiomes: ['mountain', 'plains'],
    cost: [
      { id: 'wood', quantity: 6 },
      { id: 'stone', quantity: 8 },
    ],
    provides: { stationId: 'forge', tier: 1 },
  },
  {
    id: 'camp-t1',
    name: 'Camp',
    description: 'Um acampamento simples para descansar e cozinhar (T1).',
    allowedBiomes: ['forest', 'plains', 'mountain', 'desert', 'tundra'],
    cost: [
      { id: 'wood', quantity: 8 },
    ],
    provides: { stationId: 'kitchen', tier: 1 },
  },
  // Estradas (MVP)
  {
    id: 'road-foundation',
    name: 'Fundação de Estrada',
    description: 'Preparação do leito para um segmento de estrada.',
    allowedBiomes: ['forest', 'plains', 'mountain', 'desert', 'tundra'],
    cost: [
      { id: 'wood', quantity: 2 },
      { id: 'stone', quantity: 1 },
    ],
    provides: { stationId: 'road', tier: 0 },
  },
  {
    id: 'road-segment',
    name: 'Estrada',
    description: 'Segmento finalizado de estrada para movimentação melhorada.',
    allowedBiomes: ['forest', 'plains', 'mountain', 'desert', 'tundra'],
    cost: [],
    provides: { stationId: 'road', tier: 1 },
  },
];

export const mockRecipes: Recipe[] = [
    // Kits de Construção (novos)
    {
      id: 'kit-smelter-t1-recipe',
      name: 'Kit: Smelter T1',
      description: 'Empacotar materiais para erguer uma Fundição (T1).',
      inputs: [
        { id: 'wood', quantity: 10 },
        { id: 'stone', quantity: 10 },
        { id: 'charcoal', quantity: 2 },
      ],
      output: { id: 'kit-smelter-t1', quantity: 1 },
      craftTimeMs: 8000,
    },
    {
      id: 'kit-forge-t1-recipe',
      name: 'Kit: Forge T1',
      description: 'Empacotar materiais para erguer uma Forja (T1).',
      inputs: [
        { id: 'wood', quantity: 8 },
        { id: 'stone', quantity: 8 },
        { id: 'coal', quantity: 2 },
      ],
      output: { id: 'kit-forge-t1', quantity: 1 },
      craftTimeMs: 10000,
    },
    {
      id: 'kit-camp-t1-recipe',
      name: 'Kit: Camp T1',
      description: 'Empacotar materiais para erguer um Acampamento (T1).',
      inputs: [
        { id: 'wood', quantity: 6 },
        { id: 'torn-cloth', quantity: 2 },
      ],
      output: { id: 'kit-camp-t1', quantity: 1 },
      craftTimeMs: 6000,
    },
    {
      id: 'kit-road-foundation-recipe',
      name: 'Kit: Fundação de Estrada',
      description: 'Empacotar materiais para preparar a fundação da estrada.',
      inputs: [
        { id: 'wood', quantity: 3 },
        { id: 'stone', quantity: 2 },
      ],
      output: { id: 'kit-road-foundation', quantity: 1 },
      craftTimeMs: 4000,
    },
    {
      id: 'wooden-club',
      name: 'Wooden Club',
      description: 'Craft a sturdy club from wood.',
      inputs: [
        { id: 'wood', quantity: 2 },
      ],
      output: { id: 'wooden-club', quantity: 1 },
    },
    {
      id: 'stone-axe',
      name: 'Stone Axe',
      description: 'Craft a crude axe for chopping.',
      inputs: [
        { id: 'stone', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'stone-axe', quantity: 1 },
    },
    {
      id: 'stone-sword',
      name: 'Stone Sword',
      description: 'Craft a crude sword from stone and wood.',
      inputs: [
        { id: 'stone', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'stone-sword', quantity: 1 },
    },
    {
      id: 'stone-pickaxe',
      name: 'Stone Pickaxe',
      description: 'Craft a crude pickaxe for mining.',
      inputs: [
        { id: 'stone', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'stone-pickaxe', quantity: 1 },
    },
    {
      id: 'cloth-armor',
      name: 'Cloth Armor',
      description: 'Craft simple armor from cloth scraps.',
      inputs: [
        { id: 'torn-cloth', quantity: 4 },
      ],
      output: { id: 'cloth-armor', quantity: 1 },
    },
    // NOVA: Receita gated por estação (Fundição T1)
    {
      id: 'smelt-iron',
      name: 'Smelt Iron',
      description: 'Smelt iron ore into usable ingots. Requires a Smelter T1.',
      inputs: [
        { id: 'iron-ore', quantity: 2 },
        { id: 'charcoal', quantity: 1 },
      ],
      output: { id: 'iron-ingot', quantity: 1 },
      stationRequired: { id: 'smelter', minTier: 1 },
    },
    {
      id: 'leather-armor',
      name: 'Leather Armor',
      description: 'Craft sturdy armor from wolf pelts.',
      inputs: [
        { id: 'wolf-pelt', quantity: 5 },
        { id: 'torn-cloth', quantity: 2 },
      ],
      output: { id: 'leather-armor', quantity: 1 },
    },
    {
      id: 'rustic-leather-armor',
      name: 'Rustic Leather Armor',
      description: 'Craft rugged armor using boar hides.',
      inputs: [
        { id: 'boar-hide', quantity: 4 },
        { id: 'torn-cloth', quantity: 2 },
      ],
      output: { id: 'rustic-leather-armor', quantity: 1 },
    },
    {
      id: 'wolf-fang-daggers',
      name: 'Wolf Fang Daggers',
      description: 'Craft dual daggers from wolf fangs.',
      inputs: [
        { id: 'wolf-fang', quantity: 2 },
        { id: 'torn-cloth', quantity: 1 },
      ],
      output: { id: 'wolf-fang-daggers', quantity: 1 },
    },
    {
      id: 'bread',
      name: 'Bread',
      description: 'Bake simple bread from wheat.',
      inputs: [
        { id: 'wheat', quantity: 2 },
      ],
      output: { id: 'bread', quantity: 1 },
    },
    {
      id: 'cooked-meat',
      name: 'Cooked Meat',
      description: 'Cook raw meat over a fire.',
      inputs: [
        { id: 'raw-meat', quantity: 1 },
      ],
      output: { id: 'cooked-meat', quantity: 1 },
    },
    {
      id: 'charcoal',
      name: 'Charcoal',
      description: 'Char wood to create charcoal for smelting.',
      inputs: [
        { id: 'wood', quantity: 2 },
      ],
      output: { id: 'charcoal', quantity: 1 },
    },

    {
      id: 'iron-axe',
      name: 'Iron Axe',
      description: 'Forge an iron axe.',
      inputs: [
        { id: 'iron-ingot', quantity: 3 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'iron-axe', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 1 },
      craftTimeMs: 6000,
    },
    {
      id: 'iron-pickaxe',
      name: 'Iron Pickaxe',
      description: 'Forge an iron pickaxe.',
      inputs: [
        { id: 'iron-ingot', quantity: 3 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'iron-pickaxe', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 1 },
      craftTimeMs: 6000,
    },
    {
      id: 'iron-sword',
      name: 'Iron Sword',
      description: 'Forge a reliable sword from iron.',
      inputs: [
        { id: 'iron-ingot', quantity: 3 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'iron-sword', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 1 },
      craftTimeMs: 8000,
    },
    {
      id: 'iron-armor',
      name: 'Iron Armor',
      description: 'Forge solid iron plate armor.',
      inputs: [
        { id: 'iron-ingot', quantity: 8 },
      ],
      output: { id: 'iron-armor', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 1 },
      craftTimeMs: 12000,
    },
    {
      id: 'steel-ingot',
      name: 'Steel Ingot',
      description: 'Refine iron with coal to produce steel.',
      inputs: [
        { id: 'iron-ingot', quantity: 2 },
        { id: 'coal', quantity: 1 },
      ],
      output: { id: 'steel-ingot', quantity: 1 },
      stationRequired: { id: 'smelter', minTier: 2 },
      craftTimeMs: 10000,
    },
    {
      id: 'steel-pickaxe',
      name: 'Steel Pickaxe',
      description: 'Forge a powerful pickaxe infused with elemental energy.',
      inputs: [
        { id: 'steel-ingot', quantity: 3 },
        { id: 'golem-fragment', quantity: 1 },
      ],
      output: { id: 'steel-pickaxe', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 2 },
      craftTimeMs: 9000,
    },
    {
      id: 'steel-sword',
      name: 'Steel Sword',
      description: 'Forge a sharp steel sword, empowered by elemental core.',
      inputs: [
        { id: 'steel-ingot', quantity: 2 },
        { id: 'wood', quantity: 1 },
        { id: 'golem-fragment', quantity: 1 },
      ],
      output: { id: 'steel-sword', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 2 },
      craftTimeMs: 9000,
    },
    {
      id: 'steel-armor',
      name: 'Steel Armor',
      description: 'Forge heavy steel armor.',
      inputs: [
        { id: 'steel-ingot', quantity: 6 },
        { id: 'golem-fragment', quantity: 1 },
      ],
      output: { id: 'steel-armor', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 2 },
      craftTimeMs: 14000,
    },
    {
      id: 'stinger-dart',
      name: 'Bee Stinger Dart',
      description: 'Craft a throwing dart tipped with a bee stinger.',
      inputs: [
        { id: 'bee-stinger', quantity: 1 },
        { id: 'torn-cloth', quantity: 1 },
      ],
      output: { id: 'stinger-dart', quantity: 1 },
    },

    {
      id: 'frost-wolf-hide-armor',
      name: 'Frost Wolf Hide Armor',
      description: 'Craft warm armor from frost wolf pelts.',
      inputs: [
        { id: 'frost-wolf-pelt', quantity: 5 },
        { id: 'torn-cloth', quantity: 2 },
      ],
      output: { id: 'frost-wolf-hide-armor', quantity: 1 },
    },
    // Tier 2 additions
    {
      id: 'silk-armor',
      name: 'Silk Armor',
      description: 'Light, agile armor crafted from spider silk.',
      inputs: [
        { id: 'spider-silk', quantity: 6 },
        { id: 'torn-cloth', quantity: 2 },
      ],
      output: { id: 'silk-armor', quantity: 1 },
    },
    {
      id: 'owlbear-battle-axe',
      name: 'Owlbear Battle Axe',
      description: 'A brutal battle axe reinforced with owlbear claw.',
      inputs: [
        { id: 'iron-ingot', quantity: 3 },
        { id: 'owlbear-claw', quantity: 1 },
        { id: 'wood', quantity: 2 },
      ],
      output: { id: 'owlbear-battle-axe', quantity: 1 },
      stationRequired: { id: 'forge', minTier: 2 },
      craftTimeMs: 10000,
    },
    // Tier 4 additions
    {
      id: 'anti-venom-boots',
      name: 'Anti-venom Boots',
      description: 'Boots made of basilisk hide, resistant to poison.',
      inputs: [
        { id: 'basilisk-hide', quantity: 2 },
      ],
      output: { id: 'anti-venom-boots', quantity: 1 },
    },
    // Tier 5 additions
    {
      id: 'obsidian-sword',
      name: 'Obsidian Sword',
      description: 'A sharp but brittle obsidian blade.',
      inputs: [
        { id: 'raw-obsidian', quantity: 3 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'obsidian-sword', quantity: 1 },
    },
    {
      id: 'obsidian-axe',
      name: 'Obsidian Axe',
      description: 'An axe with an obsidian edge.',
      inputs: [
        { id: 'raw-obsidian', quantity: 2 },
        { id: 'wood', quantity: 2 },
      ],
      output: { id: 'obsidian-axe', quantity: 1 },
    },
    {
      id: 'chitin-armor',
      name: 'Chitin Armor',
      description: 'Armor crafted from chitin plates.',
      inputs: [
        { id: 'chitin-plate', quantity: 8 },
      ],
      output: { id: 'chitin-armor', quantity: 1 },
    },
    // Tier 6 additions
    {
      id: 'froststeel-ingot',
      name: 'Froststeel Ingot',
      description: 'Refined ingot imbued with cold resilience.',
      inputs: [
        { id: 'froststeel-ore', quantity: 2 },
        { id: 'coal', quantity: 1 },
      ],
      output: { id: 'froststeel-ingot', quantity: 1 },
    },
    {
      id: 'froststeel-sword',
      name: 'Froststeel Sword',
      description: 'A sword forged from froststeel.',
      inputs: [
        { id: 'froststeel-ingot', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'froststeel-sword', quantity: 1 },
    },
    {
      id: 'froststeel-armor',
      name: 'Froststeel Armor',
      description: 'Armor offering exceptional cold resistance.',
      inputs: [
        { id: 'froststeel-ingot', quantity: 6 },
        { id: 'frost-wolf-pelt', quantity: 2 },
      ],
      output: { id: 'froststeel-armor', quantity: 1 },
    },
    // T7+ placeholders
    {
      id: 'mithril-ingot',
      name: 'Mithril Ingot',
      description: 'Refine mithril using advanced reagents.',
      inputs: [
        { id: 'steel-ingot', quantity: 2 },
        { id: 'ethereal-essence', quantity: 1 },
        { id: 'legendary-fragment', quantity: 1 },
      ],
      output: { id: 'mithril-ingot', quantity: 1 },
    },
    {
      id: 'adamantine-ingot',
      name: 'Adamantine Ingot',
      description: 'Forge adamantine from rare components.',
      inputs: [
        { id: 'mithril-ingot', quantity: 2 },
        { id: 'ethereal-essence', quantity: 2 },
        { id: 'legendary-fragment', quantity: 1 },
      ],
      output: { id: 'adamantine-ingot', quantity: 1 },
    },
    {
      id: 'mithril-sword',
      name: 'Mithril Sword',
      description: 'A fast, razor-sharp mithril blade.',
      inputs: [
        { id: 'mithril-ingot', quantity: 2 },
        { id: 'wood', quantity: 1 },
      ],
      output: { id: 'mithril-sword', quantity: 1 },
    },
    {
      id: 'adamantine-armor',
      name: 'Adamantine Armor',
      description: 'Near-impenetrable plate forged from adamantine.',
      inputs: [
        { id: 'adamantine-ingot', quantity: 8 },
      ],
      output: { id: 'adamantine-armor', quantity: 1 },
    },
];

// Receitas de Alquimia
export const alchemyRecipes: Recipe[] = [
  {
    id: 'healing-potion-basic-recipe',
    name: 'Poção de Cura Básica',
    description: 'Brew a basic healing potion using common herbs.',
    inputs: [
      { id: 'berries', quantity: 3 },
      { id: 'honey', quantity: 1 },
      { id: 'blue-mushroom', quantity: 1 },
    ],
    output: { id: 'healing-potion-basic', quantity: 1 },
    craftTimeMs: 8000,
    stationRequired: { id: 'kitchen', minTier: 1 },
  },
  {
    id: 'mana-potion-basic-recipe',
    name: 'Poção de Mana Básica',
    description: 'Brew a basic mana potion using magical ingredients.',
    inputs: [
      { id: 'blue-mushroom', quantity: 2 },
      { id: 'honey', quantity: 1 },
      { id: 'kelp', quantity: 1 },
    ],
    output: { id: 'mana-potion-basic', quantity: 1 },
    craftTimeMs: 10000,
    stationRequired: { id: 'kitchen', minTier: 1 },
  },
  {
    id: 'strength-potion-recipe',
    name: 'Poção de Força',
    description: 'Brew a potion that temporarily increases strength.',
    inputs: [
      { id: 'pepper', quantity: 2 },
      { id: 'honey', quantity: 1 },
      { id: 'wolf-fang', quantity: 1 },
    ],
    output: { id: 'strength-potion', quantity: 1 },
    craftTimeMs: 12000,
    stationRequired: { id: 'kitchen', minTier: 2 },
  },
  {
    id: 'speed-potion-recipe',
    name: 'Poção de Velocidade',
    description: 'Brew a potion that temporarily increases movement speed.',
    inputs: [
      { id: 'honey', quantity: 2 },
      { id: 'blue-mushroom', quantity: 1 },
      { id: 'bee-stinger', quantity: 1 },
    ],
    output: { id: 'speed-potion', quantity: 1 },
    craftTimeMs: 15000,
    stationRequired: { id: 'kitchen', minTier: 2 },
  },
  {
    id: 'defense-potion-recipe',
    name: 'Poção de Defesa',
    description: 'Brew a potion that temporarily increases defense.',
    inputs: [
      { id: 'blue-mushroom', quantity: 1 },
      { id: 'honey', quantity: 1 },
      { id: 'boar-hide', quantity: 1 },
    ],
    output: { id: 'defense-potion', quantity: 1 },
    craftTimeMs: 10000,
    stationRequired: { id: 'kitchen', minTier: 1 },
  },
  {
    id: 'anti-venom-potion-recipe',
    name: 'Anti-venom Potion',
    description: 'Brew a potion to neutralize poison; minor healing.',
    inputs: [
      { id: 'venom-gland', quantity: 1 },
      { id: 'honey', quantity: 1 },
    ],
    output: { id: 'anti-venom-potion', quantity: 1 },
    craftTimeMs: 12000,
    stationRequired: { id: 'kitchen', minTier: 2 },
  },
];

// Adicionar receitas que usam plantações
export const cropRecipes: Recipe[] = [
  {
    id: 'vegetable-stew',
    name: 'Vegetable Stew',
    description: 'A hearty stew made from various vegetables.',
    inputs: [
      { id: 'carrot', quantity: 2 },
      { id: 'potato', quantity: 1 },
      { id: 'tomato', quantity: 1 },
    ],
    output: { id: 'vegetable-stew', quantity: 1 },
    craftTimeMs: 5000,
  },
  {
    id: 'spicy-soup',
    name: 'Spicy Soup',
    description: 'A warming soup with desert peppers.',
    inputs: [
      { id: 'pepper', quantity: 2 },
      { id: 'potato', quantity: 1 },
      { id: 'raw-meat', quantity: 1 },
    ],
    output: { id: 'spicy-soup', quantity: 1 },
    craftTimeMs: 6000,
  },
  {
    id: 'mushroom-potion',
    name: 'Mushroom Potion',
    description: 'A potent potion made from rare blue mushrooms.',
    inputs: [
      { id: 'blue-mushroom', quantity: 2 },
      { id: 'honey', quantity: 1 },
    ],
    output: { id: 'mushroom-potion', quantity: 1 },
    craftTimeMs: 8000,
  },
  {
    id: 'carrot-bread',
    name: 'Carrot Bread',
    description: 'Nutritious bread enhanced with carrots.',
    inputs: [
      { id: 'wheat', quantity: 2 },
      { id: 'carrot', quantity: 1 },
    ],
    output: { id: 'carrot-bread', quantity: 1 },
    craftTimeMs: 4000,
  },
];

// Adicionar os novos itens de receitas
export const cropItems: Item[] = [
  { id: 'vegetable-stew', name: 'Vegetable Stew', description: 'A hearty stew that restores significant health.', imageUrl: 'https://picsum.photos/seed/stew/64/64', aiHint: 'stew', type: 'consumable', value: 25, effects: { heal: 35 } },
  { id: 'spicy-soup', name: 'Spicy Soup', description: 'A warming soup that boosts speed temporarily.', imageUrl: 'https://picsum.photos/seed/soup/64/64', aiHint: 'soup', type: 'consumable', value: 30, effects: { heal: 25, speedMultiplier: 1.5 } },
  { id: 'mushroom-potion', name: 'Mushroom Potion', description: 'A magical potion with enhanced healing properties.', imageUrl: 'https://picsum.photos/seed/mushroom-potion/64/64', aiHint: 'potion', type: 'consumable', value: 40, effects: { heal: 50 } },
  { id: 'carrot-bread', name: 'Carrot Bread', description: 'Nutritious bread that provides sustained energy.', imageUrl: 'https://picsum.photos/seed/carrot-bread/64/64', aiHint: 'bread', type: 'consumable', value: 15, effects: { heal: 20 } },
];

// Combinar todas as receitas
export const allRecipes = [...mockRecipes, ...cropRecipes, ...alchemyRecipes];

// Combinar todos os itens
export const allItems = [...mockItems, ...cropItems];

export const mockQuests: Quest[] = [
    {
        id: 'gather-wood',
        title: 'Um Novo Começo',
        description: 'Colete Madeira para começar a fabricar suas primeiras ferramentas.',
        objectives: [
            { id: 'obj1', description: 'Coletar 5 Madeiras', type: 'harvest', targetId: 'wood', quantity: 5 }
        ],
        rewards: { exp: 25, gold: 10 }
    },
    {
        id: 'craft-pickaxe',
        title: 'A Primeira Ferramenta',
        description: 'Fabrique uma Picareta de Pedra para poder minerar.',
        objectives: [
            { id: 'obj1', description: 'Fabricar 1 Picareta de Pedra', type: 'craft', targetId: 'stone-pickaxe', quantity: 1 }
        ],
        rewards: { exp: 50, gold: 20 }
    },
     {
        id: 'clear-goblins',
        title: 'Limpando o Caminho',
        description: 'Derrote os Goblins que bloqueiam a trilha para a floresta.',
        objectives: [
            { id: 'obj1', description: 'Derrotar 3 Goblins', type: 'defeat', targetId: 'goblin', quantity: 3 }
        ],
        rewards: { exp: 50, gold: 30 }
    },
    {
        id: 'hunt-wolves',
        title: 'A Ameaça da Matilha',
        description: 'As florestas densas são território dos lobos. Suas peles são perfeitas para armaduras melhores.',
        objectives: [
            { id: 'obj1', description: 'Derrotar 5 Lobos', type: 'defeat', targetId: 'wolf', quantity: 5 },
        ],
        rewards: { exp: 100, gold: 80 }
    },
    {
        id: 'mine-iron',
        title: 'Rumo às Elevações',
        description: 'Dizem que as montanhas guardam minérios valiosos. Sua picareta de pedra deve ser suficiente para começar.',
        objectives: [
            { id: 'obj1', description: 'Coletar 5 Minérios de Ferro', type: 'harvest', targetId: 'iron-ore', quantity: 5 }
        ],
        rewards: { exp: 120, gold: 50 }
    },
    {
        id: 'forge-ingots',
        title: 'O Calor da Forja',
        description: 'Minério bruto não serve para muito. Você precisará de uma forja para purificá-lo em lingotes.',
        objectives: [
            { id: 'obj1', description: 'Fabricar 3 Lingotes de Ferro', type: 'craft', targetId: 'iron-ingot', quantity: 3 }
        ],
        rewards: { exp: 150, gold: 50 }
    },
    {
        id: 'defeat-golem',
        title: 'O Coração da Montanha',
        description: 'Para forjar o verdadeiro aço, precisamos de um poder elemental. Derrote o Golem de Pedra que guarda as cavernas profundas.',
        objectives: [
            { id: 'obj1', description: 'Derrotar 1 Golem de Pedra', type: 'defeat', targetId: 'rock-golem', quantity: 1 }
        ],
        rewards: { exp: 300, gold: 200 }
    },
];


export const mockNPCs: NPC[] = [
    {
        id: 'npc-1',
        name: 'Old Man Willow',
        description: 'A weathered old man who seems to know everything about the forests.',
        questIds: ['gather-wood', 'hunt-wolves'],
        profession: 'Herbalist',
    },
    {
        id: 'npc-2',
        name: 'Grizelda the Blacksmith',
        description: 'A tough-as-nails blacksmith who can teach you a thing or two about crafting.',
        questIds: ['craft-pickaxe', 'forge-ingots', 'mine-iron', 'defeat-golem'],
        profession: 'Blacksmith',
    },
     {
        id: 'npc-3',
        name: 'Captain Valerius',
        description: 'The stern captain of the local guard, always looking for recruits to deal with local pests.',
        questIds: ['clear-goblins'],
        profession: 'Guard',
    },
    {
        id: 'npc-4',
        name: 'Silas the Wanderer',
        description: 'A traveling merchant with goods from all corners of the world.',
        questIds: [],
        profession: 'Merchant',
    }
];

export const mockFactions: Faction[] = [
  { id: 'faction-1', name: 'The Silver Gryphons', tag: 'GRYPH', leaderId: 'player-2', treasury: 1500, lastMaintenanceCheck: null },
  { id: 'faction-2', name: 'Emerald Enclave', tag: 'ENCLA', leaderId: 'player-3', treasury: 500, lastMaintenanceCheck: null },
];

export const mockPlayerFactions: PlayerFactionStatus[] = [
    { playerId: 'player-2', factionId: 'faction-1', role: 'leader' },
    { playerId: 'player-3', factionId: 'faction-2', role: 'leader' },
    { playerId: 'player-4', factionId: 'faction-1', role: 'member' },
    { playerId: 'player-5', factionId: 'faction-1', role: 'officer' },
];

export const mockStrongholdClaims: StrongholdClaim[] = [];


export const mockPlayer: Player = {
  id: 'player-1',
  name: 'Aethelred',
  level: 1,
  attributePoints: 5,
  hp: { current: 50, max: 50 },
  mp: { current: 20, max: 20 },
  exp: { current: 0, max: 100 },
  stats: {
    strength: 10,
    dexterity: 10,
    intelligence: 10,
    constitution: 10,
    speed: 10,
  },
  gold: 10,
  equipment: {
    mainHand: null,
    offHand: null,
    head: null,
    body: null,
    legs: null,
    feet: null,
    ring1: null,
    ring2: null,
  },
  inventory: [
    { id: 'wood', quantity: 1 },
    { id: 'healing-potion', quantity: 3 },
    { id: 'berries', quantity: 5 },
    // Admin/dev: seed one scroll to test recipe learning
    { id: 'scroll-iron-ingot', quantity: 1 },
  ],
  position: { q: 8, r: 8 },
  worldPosition: { q: 0, r: 0 },
  companions: [],
  companionSlots: 2,
  skills: [
    { id: 'woodcutting', name: 'Woodcutting', value: 1.0, isLocked: false },
    { id: 'mining', name: 'Mining', value: 1.0, isLocked: false },
    { id: 'foraging', name: 'Foraging', value: 1.0, isLocked: false },
    { id: 'hunting', name: 'Hunting', value: 1.0, isLocked: false },
    { id: 'swordsmanship', name: 'Swordsmanship', value: 1.0, isLocked: false },
    { id: 'defense', name: 'Defense', value: 1.0, isLocked: false },
    { id: 'blacksmithing', name: 'Blacksmithing', value: 1.0, isLocked: false },
    { id: 'armorcrafting', name: 'Armorcrafting', value: 1.0, isLocked: false },
    { id: 'leatherworking', name: 'Leatherworking', value: 1.0, isLocked: false },
  ],
  skillPointsCap: 7000,
  factionId: null,
  currentView: { type: 'world' },
  factions: [],
  strongholds: [],
  currentAction: null,
  travel: null,
  ailments: { poisoned: false },
  knownRecipeIds: [
    // Kits essenciais de construção
    'kit-smelter-t1-recipe',
    'kit-forge-t1-recipe',
    'kit-camp-t1-recipe',
    // Ferramentas e itens básicos iniciais
    'wooden-club',
    'stone-axe',
    'stone-sword',
    'stone-pickaxe',
    'cloth-armor',
  ],
};
