import { JOURNAL_MAX, appendEvent, journalEntry, jobLabel } from '../journal';
import type { Catalog, GameEvent } from '../protocol';

const catalog = {
  items: [
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' },
  ],
  recipes: [{ id: 'stone-axe', name: 'Machado de Pedra', skillId: 'crafting', outputItemId: 'stone-axe' }],
  resources: [{ id: 'wood-node', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }],
  biomes: [],
  moveTimeMs: 3000,
} as unknown as Catalog;

const event = (over: Partial<GameEvent>): GameEvent => ({
  eventId: 1,
  type: 'ACTION_COMPLETED',
  characterId: 'c1',
  jobId: 'j1',
  occurredAt: 5_000,
  payload: {},
  ...over,
});

describe('diário e notificações (spec 004 FR-011)', () => {
  it('coleta concluída: "+3 Madeira" e a subida da skill (em décimos, como formatSkill), com notificação', () => {
    // achado ao vivo: o diário mostrava "woodcutting +1" (id cru, valor armazenado em décimos)
    const e = journalEntry(event({ payload: { resourceId: 'wood-node', itemId: 'wood', quantity: 3, skillGain: 1 } }), catalog);
    expect(e).toEqual({ id: 1, at: 5_000, tone: 'success', text: '+3 Madeira · Lenhador +0,1', notify: true });
  });

  it('coleta sem ganho de skill não fala da skill; item fora do catálogo usa o id', () => {
    expect(journalEntry(event({ payload: { resourceId: 'x', itemId: 'ore', quantity: 2, skillGain: 0 } }), catalog)?.text).toBe('+2 ore');
  });

  it('coleta que não rendeu nada', () => {
    expect(journalEntry(event({ payload: { resourceId: 'wood-node', itemId: 'wood', quantity: 0, skillGain: 0 } }), catalog)).toMatchObject({
      tone: 'info',
      text: 'A coleta de Madeira não rendeu nada',
      notify: true,
    });
  });

  it('viagem concluída', () => {
    expect(journalEntry(event({ payload: { to: { q: 1, r: -2 } } }), catalog)).toMatchObject({ tone: 'success', text: 'Chegou a Q 1, R −2', notify: true });
  });

  it('início de ação vai só para o diário, sem notificação', () => {
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { resourceId: 'wood-node', completesAt: 9_000 } }), catalog)).toMatchObject({
      tone: 'info',
      text: 'Começou: coletar Madeira',
      notify: false,
    });
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { to: { q: 0, r: 3 }, completesAt: 9_000 } }), catalog)?.text).toBe('Começou: viagem para Q 0, R 3');
  });

  it('cancelamento explica o motivo', () => {
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'TARGET_GONE' } }), catalog)).toMatchObject({
      tone: 'warning',
      text: 'Ação cancelada: o alvo não existe mais',
      notify: true,
    });
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'OFFLINE' } }), catalog)?.text).toBe('Ação cancelada: o personagem saiu do jogo');
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: {} }), catalog)?.text).toBe('Ação cancelada');
  });

  describe('criação (spec 005 FR-011)', () => {
    const crafted = (over: Record<string, unknown>) => event({ payload: { recipeId: 'stone-axe', itemId: 'stone-axe', success: true, quality: 'EXCELLENT', quantity: 1, skillGain: 1, ...over } });

    it('sucesso: "+1 Machado de Pedra (Excelente)" e a subida de Artesania', () => {
      expect(journalEntry(crafted({}), catalog)).toMatchObject({ tone: 'success', text: '+1 Machado de Pedra (Excelente) · Artesania +0,1', notify: true });
      expect(journalEntry(crafted({ quality: 'COMMON', skillGain: 0 }), catalog)?.text).toBe('+1 Machado de Pedra (Comum)');
    });

    it('falha: avisa e ainda conta a skill (DEC-56 Q5)', () => {
      expect(journalEntry(crafted({ success: false, quality: null, quantity: 0 }), catalog)).toMatchObject({
        tone: 'warning',
        text: 'A criação de Machado de Pedra falhou · Artesania +0,1',
        notify: true,
      });
    });

    it('início e cancelamento com devolução dos insumos', () => {
      expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { recipeId: 'stone-axe', itemId: 'stone-axe', completesAt: 9 } }), catalog)?.text).toBe('Começou: criar Machado de Pedra');
      const refunded = [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }];
      expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'OFFLINE', refunded } }), catalog)?.text).toBe('Ação cancelada: o personagem saiu do jogo · insumos devolvidos');
      expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'WORLD_REGENERATED' } }), catalog)?.text).toBe('Ação cancelada: o mundo foi regenerado');
    });

    it('sem catálogo, usa os ids', () => {
      expect(journalEntry(crafted({ skillGain: 0 }), null)?.text).toBe('+1 stone-axe (Excelente)');
    });
  });

  it('payload que não se reconhece não vira entrada', () => {
    expect(journalEntry(event({ payload: { algo: 1 } }), catalog)).toBeNull();
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: {} }), catalog)).toBeNull();
  });

  it('sem catálogo ainda, usa os ids', () => {
    expect(journalEntry(event({ payload: { itemId: 'wood', quantity: 1, skillGain: 0 } }), null)?.text).toBe('+1 wood');
  });

  it('appendEvent: mais novo primeiro, sem repetir eventId, no máximo JOURNAL_MAX (Q3: 50)', () => {
    let list: GameEvent[] = [];
    for (let i = 1; i <= JOURNAL_MAX + 5; i += 1) list = appendEvent(list, event({ eventId: i }));
    expect(list).toHaveLength(JOURNAL_MAX);
    expect(list[0]?.eventId).toBe(JOURNAL_MAX + 5);
    expect(appendEvent(list, event({ eventId: JOURNAL_MAX + 5 }))).toBe(list);
  });

  it('jobLabel: rótulo da ação ativa', () => {
    expect(jobLabel({ jobId: 'j', type: 'GATHER', resourceId: 'wood-node', target: { q: 0, r: 0 }, completesAt: 1 }, catalog)).toBe('Coletando Madeira');
    expect(jobLabel({ jobId: 'j', type: 'GATHER', resourceId: null, target: { q: 0, r: 0 }, completesAt: 1 }, null)).toBe('Coletando');
    expect(jobLabel({ jobId: 'j', type: 'MOVE', resourceId: null, target: { q: -1, r: 2 }, completesAt: 1 }, catalog)).toBe('Viajando para Q −1, R 2');
    expect(jobLabel({ jobId: 'j', type: 'CRAFT', resourceId: null, recipeId: 'stone-axe', target: { q: 0, r: 0 }, completesAt: 1 }, catalog)).toBe('Criando Machado de Pedra');
    expect(jobLabel({ jobId: 'j', type: 'CRAFT', resourceId: null, recipeId: 'nova', target: { q: 0, r: 0 }, completesAt: 1 }, catalog)).toBe('Criando nova');
  });
});

describe('caminhada no diário (spec 009 FR-007, FR-012)', () => {
  const event = (eventId: number, type: GameEvent['type'], payload: GameEvent['payload']): GameEvent => ({ eventId, type, characterId: 'c', jobId: 'j', occurredAt: eventId, payload });

  it('os passos não entram no diário nem notificam; partida e chegada, sim', () => {
    const step = event(2, 'ACTION_PROGRESS', { at: { q: 1, r: 0, level: 0 }, to: { q: 3, r: 0, level: 0 } });
    expect(journalEntry(step, null)).toBeNull();
    const list = appendEvent([], event(1, 'ACTION_STARTED', { to: { q: 3, r: 0, level: 0 } }));
    expect(appendEvent(list, step)).toBe(list);
    expect(journalEntry(event(3, 'ACTION_COMPLETED', { to: { q: 3, r: 0, level: 0 } }), null)?.text).toBe('Chegou a Q 3, R 0');
  });

  it('caminhada interrompida por algo sólido', () => {
    expect(journalEntry(event(4, 'ACTION_CANCELLED', { reason: 'PATH_BLOCKED' }), null)?.text).toBe('Ação cancelada: algo sólido surgiu no caminho');
  });

  it('rótulo da ação: o destino, não o passo; na caverna, avisa', () => {
    const job = { jobId: 'j', type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, completesAt: 9 };
    expect(jobLabel({ ...job, destination: { q: 3, r: -2, level: 0 } }, null)).toBe('Viajando para Q 3, R −2');
    expect(jobLabel({ ...job, destination: { q: 3, r: -2, level: -1 } }, null)).toBe('Viajando para Q 3, R −2 (caverna)');
    expect(jobLabel(job, null)).toBe('Viajando para Q 1, R 0');
  });
});

describe('coleta por objeto no diário (spec 010 FR-008)', () => {
  const withVerbs = { ...catalog, objects: [{ id: 'TREE', name: 'Árvore', blocks: true, verb: 'Cortar' }, { id: 'BUSH', name: 'Arbusto', blocks: false, verb: 'Colher' }, { id: 'ROCK', name: 'Rocha', blocks: true }] } as Catalog;

  it('o verbo do objeto conjugado: começou a cortar, cortou, colheu', () => {
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { resourceId: 'wood-node', objectId: 'TREE', completesAt: 9 } }), withVerbs)?.text).toBe('Começou: cortar Árvore');
    expect(journalEntry(event({ payload: { resourceId: 'wood-node', objectId: 'TREE', itemId: 'wood', quantity: 2 } }), withVerbs)?.text).toBe('Cortou Árvore: +2 Madeira');
    expect(journalEntry(event({ payload: { resourceId: 'wood-node', objectId: 'BUSH', itemId: 'wood', quantity: 1 } }), withVerbs)?.text).toBe('Colheu Arbusto: +1 Madeira');
  });

  it('objeto sem verbo ou sem objeto: o texto de antes', () => {
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { resourceId: 'wood-node', objectId: 'ROCK', completesAt: 9 } }), withVerbs)?.text).toBe('Começou: coletar Madeira');
    expect(journalEntry(event({ payload: { resourceId: 'wood-node', objectId: null, itemId: 'wood', quantity: 1 } }), withVerbs)?.text).toBe('+1 Madeira');
  });
});

describe('construção no diário (spec 011 FR-007)', () => {
  const withStructures = { ...catalog, structures: [{ id: 'wooden-wall', name: 'Parede de madeira', skillId: 'crafting' }] } as unknown as Catalog;
  const at = { q: 1, r: 0, level: 0 };

  it('começou, construiu (com a skill), e o lugar que deixou de servir devolve o material', () => {
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { structureId: 'wooden-wall', at, completesAt: 9 } }), withStructures)?.text).toBe('Começou: construir Parede de madeira');
    expect(journalEntry(event({ payload: { structureId: 'wooden-wall', at, skillGain: 1 } }), withStructures)).toMatchObject({ tone: 'success', text: 'Construiu Parede de madeira · Artesania +0,1' });
    expect(journalEntry(event({ payload: { structureId: 'castelo', at, skillGain: 0 } }), withStructures)?.text).toBe('Construiu castelo');
    // spec 049 FR-002: o desmonte fala de desmontar e do que voltou
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { structureId: 'wooden-wall', dismantle: true, at, completesAt: 9 } }), withStructures)?.text).toBe('Começou: desmontar Parede de madeira');
    const back = [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }];
    expect(journalEntry(event({ payload: { structureId: 'wooden-wall', at, dismantled: 7, refunded: back, skillGain: 0 } }), withStructures)).toMatchObject({ tone: 'success', text: 'Desmontou Parede de madeira: +1 Madeira' });
    expect(journalEntry(event({ payload: { structureId: 'wooden-wall', at, dismantled: 1, refunded: [], skillGain: 0 } }), withStructures)?.text).toBe('Desmontou Parede de madeira');
    const cancelled = event({ type: 'ACTION_CANCELLED', payload: { reason: 'TARGET_BLOCKED', refunded: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }] } });
    expect(journalEntry(cancelled, withStructures)?.text).toBe('Ação cancelada: o lugar deixou de servir · insumos devolvidos');
  });

  it('jobLabel: Construindo', () => {
    const job = { jobId: 'j', type: 'BUILD', resourceId: null, target: { q: 1, r: 0 }, completesAt: 1 };
    expect(jobLabel({ ...job, structureId: 'wooden-wall' }, withStructures)).toBe('Construindo Parede de madeira');
    expect(jobLabel({ ...job, structureId: 'wooden-wall', dismantle: true }, withStructures)).toBe('Desmontando Parede de madeira');
    expect(jobLabel(job, withStructures)).toBe('Construindo');
  });
});

describe('exploração no diário (spec 014 FR-007)', () => {
  const withPortals = { ...catalog, portals: { exploreMs: 5000, kinds: [{ id: 'HIDEOUT', name: 'Esconderijo' }] } } as Catalog;

  it('começou, explorou (com o que trouxe ou nada), e o portal que se foi', () => {
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { portalId: 'P0.0', kind: 'HIDEOUT', completesAt: 9 } }), withPortals)?.text).toBe('Começou: explorar Esconderijo');
    const loot = [{ itemId: 'wood', quantity: 3 }, { itemId: 'silk', quantity: 1 }];
    expect(journalEntry(event({ payload: { portalId: 'P0.0', kind: 'HIDEOUT', loot } }), withPortals)).toMatchObject({ tone: 'success', text: 'Explorou Esconderijo: +3 Madeira, +1 silk' });
    expect(journalEntry(event({ payload: { portalId: 'P0.0', kind: 'RUIN', loot: [] } }), withPortals)).toMatchObject({ tone: 'info', text: 'Explorou RUIN: nada encontrado' });
    expect(journalEntry(event({ payload: { portalId: 'P0.0', kind: 'RUIN' } }), withPortals)?.text).toBe('Explorou RUIN: nada encontrado');
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'NO_PORTAL' } }), withPortals)?.text).toBe('Ação cancelada: o portal se foi');
  });

  it('jobLabel: Explorando', () => {
    const job = { jobId: 'j', type: 'EXPLORE', resourceId: null, target: { q: 1, r: 0 }, completesAt: 1 };
    expect(jobLabel({ ...job, portalKind: 'HIDEOUT' }, withPortals)).toBe('Explorando Esconderijo');
    expect(jobLabel(job, withPortals)).toBe('Explorando');
  });
});

describe('prospecção no diário (spec 015 FR-005)', () => {
  it('começou, achou (com a skill), não achou; rótulo Prospectando', () => {
    const at = { q: 1, r: 0, level: -1 };
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { prospect: true, at, completesAt: 9 } }), catalog)?.text).toBe('Começou: prospectar a rocha');
    expect(journalEntry(event({ payload: { prospect: true, found: true, at, skillGain: 1, skillId: 'mining' } }), catalog)).toMatchObject({ tone: 'success', text: 'Achou um Veio! · Mineração +0,1' });
    expect(journalEntry(event({ payload: { prospect: true, found: false, at, skillGain: 0 } }), catalog)).toMatchObject({ tone: 'info', text: 'Prospectou: nada achado' });
    // spec 017: terraformação
    const tf = { ...catalog, terraforming: [{ id: 'reforest', name: 'Reflorestar', from: ['PLAINS'], to: 'FOREST', inputs: { fruit: 10 }, steps: 1000, timeMs: 600_000, skillId: 'foraging' }] };
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { terraform: 'reforest', at, completesAt: 9 } }), tf)?.text).toBe('Começou: reflorestar');
    expect(journalEntry(event({ payload: { terraform: 'reforest', progress: 42, steps: 1000, done: false, to: 'FOREST', at, skillGain: 0 } }), tf)?.text).toBe('Reflorestar: 42/1000');
    expect(journalEntry(event({ payload: { terraform: 'reforest', progress: 1000, steps: 1000, done: true, to: 'FOREST', at, skillGain: 0 } }), tf)?.text).toMatch(/^O hexágono virou .+!$/);
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'MISSING_INPUTS' } }), tf)?.text).toContain('faltaram materiais');
    // spec 018: masmorra
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { dungeon: 'enter', portalId: 'P0.0', kind: 'RUIN', completesAt: 9 } }), tf)?.text).toBe('Começou: entrar na masmorra');
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { dungeon: 'leave', completesAt: 9 } }), tf)?.text).toBe('Começou: sair da masmorra');
    expect(journalEntry(event({ payload: { dungeon: 'entered', level: -100, expiresAt: 9 } }), tf)).toMatchObject({ tone: 'success', text: expect.stringMatching(/^Entrou na masmorra/) });
    expect(journalEntry(event({ payload: { dungeon: 'left', to: at } }), tf)?.text).toBe('Saiu da masmorra; ela se desfez');
    expect(journalEntry(event({ payload: { dungeon: 'expired', to: at } }), tf)).toMatchObject({ tone: 'warning' });
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'DUNGEON_CLOSED' } }), tf)?.text).toContain('a masmorra se desfez');
    // spec 021: clãs
    expect(journalEntry(event({ type: 'CLAN_CHANGED', payload: { clanId: 'k', change: 'INVITED' } }), tf)).toMatchObject({ tone: 'info', text: 'Clã: novo convite', notify: true });
    expect(journalEntry(event({ type: 'CLAN_CHANGED', payload: { clanId: 'k', change: 'JOINED' } }), tf)).toMatchObject({ text: 'Clã: novo membro', notify: false });
    expect(journalEntry(event({ type: 'CLAN_CHANGED', payload: { clanId: 'k', change: '???' } }), tf)?.text).toBe('Clã: mudança');
    // spec 020: negociação
    const trade = { merchantId: 'orla', itemId: 'stone-axe', quantity: 1, gross: 60, fee: 3 };
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { trade: { ...trade, side: 'buy' }, completesAt: 9 } }), tf)?.text).toBe('Começou: comprar 1 Machado de Pedra');
    expect(journalEntry(event({ type: 'ACTION_STARTED', payload: { trade: { ...trade, side: 'sell' }, completesAt: 9 } }), tf)?.text).toBe('Começou: vender 1 Machado de Pedra');
    expect(journalEntry(event({ payload: { trade: { ...trade, side: 'buy' }, coins: 37 } }), tf)).toMatchObject({ tone: 'success', text: 'Comprou 1 Machado de Pedra: −63 moedas (taxa 3) · saldo 37' });
    expect(journalEntry(event({ payload: { trade: { ...trade, side: 'sell' } } }), tf)?.text).toBe('Vendeu 1 Machado de Pedra: +57 moedas (taxa 3)');
    expect(journalEntry(event({ type: 'ACTION_CANCELLED', payload: { reason: 'OUT_OF_STOCK' } }), tf)?.text).toContain('o mercador esgotou');
    for (const [type, label] of [['TRADE', 'Negociando'], ['TERRAFORM', 'Terraformando'], ['ENTER_DUNGEON', 'Entrando na masmorra'], ['LEAVE_DUNGEON', 'Saindo da masmorra'], ['PROSPECT', 'Prospectando']]) {
      expect(jobLabel({ jobId: 'j', type, resourceId: null, target: at, startedAt: 0, completesAt: 1 } as never, tf)).toBe(label);
    }
    expect(jobLabel({ jobId: 'j', type: 'PROSPECT', resourceId: null, target: { q: 1, r: 0 }, completesAt: 1 }, catalog)).toBe('Prospectando');
  });
});


describe('PvP direto no diário (spec 029 FR-007)', () => {
  it('traduz golpe acertado, erro, derrota com saque e interrupção de ação', () => {
    const hit = event({ type: 'PVP_HIT', characterId: 'c1', payload: { attackerId: 'c1', defenderId: 'c2', hit: true, damage: 21, defeated: false, coinLoot: 0 } });
    expect(journalEntry(hit, catalog)).toMatchObject({ tone: 'success', text: 'PvP: golpe acertou causando 21 de dano', notify: true });
    const miss = event({ type: 'PVP_HIT', characterId: 'c2', payload: { attackerId: 'c1', defenderId: 'c2', hit: false, damage: 0, defeated: false, coinLoot: 0 } });
    expect(journalEntry(miss, catalog)).toMatchObject({ tone: 'info', text: 'PvP: você esquivou de um golpe', notify: true });
    const defeat = event({ type: 'PVP_HIT', characterId: 'c1', payload: { attackerId: 'c1', defenderId: 'c2', hit: true, damage: 21, defeated: true, coinLoot: 7 } });
    expect(journalEntry(defeat, catalog)).toMatchObject({ tone: 'success', text: 'PvP: você derrotou o adversário com 21 de dano (7 moedas)', notify: true });
    const interrupted = event({ type: 'ACTION_CANCELLED', payload: { reason: 'PVP_INTERRUPTED', refunded: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }] } });
    expect(journalEntry(interrupted, catalog)?.text).toContain('interrompido por um ataque PvP');
  });
});
