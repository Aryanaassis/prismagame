import { actionProgress, errorMessage, formatCoord, formatKg, formatSkill, locationText, regrowText, skillLabel, tileActions } from '../view-model';
import type { Catalog, CharacterState, Tile } from '../protocol';

const CATALOG: Catalog = {
  items: [
    { id: 'primitive-axe', name: 'Machado Primitivo', type: 'TOOL', weightGrams: 2000, toolTag: 'axe' },
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'fruit', name: 'Frutas', type: 'RESOURCE', weightGrams: 200, toolTag: null },
  ],
  resources: [
    { id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' },
    { id: 'fruit', itemId: 'fruit', requiredSkillId: 'foraging', requiredToolTag: null },
  ],
  biomes: [
    { id: 'FOREST', name: 'Floresta', traversal: 'LAND', moveCost: 1.3 },
    { id: 'WATER', name: 'Mar', traversal: 'WATER', moveCost: 1 },
  ],
  objects: [
    { id: 'TREE', name: 'Árvore', blocks: true },
    { id: 'BUSH', name: 'Arbusto', blocks: false },
    { id: 'ENTRANCE', name: 'Entrada de caverna', blocks: false, linksLevels: true },
  ],
  moveTimeMs: 3000,
  climbTimeMs: 2142,
};

const HERO: CharacterState = {
  id: 'c',
  name: 'Ana',
  position: { q: 0, r: 0 },
  isOnline: true,
  skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
  inventory: { 'primitive-axe': 1 },
  inventoryWeightCurrent: 2000,
  inventoryWeightMax: 30000,
  activeJob: null,
};

const tile = (q: number, r: number, resources: Record<string, number> = {}): Tile => ({ coord: { q, r }, terrain: 'FOREST', resources });

describe('formatação', () => {
  it('skill e peso', () => {
    expect(formatSkill(100)).toBe('10,0');
    expect(formatSkill(1234)).toBe('123,4');
    expect(formatKg(2500)).toMatch(/^2,5 kg$/);
  });
  it('mensagens de erro conhecidas e genérica', () => {
    expect(errorMessage('BUSY')).toBe('Seu personagem já está ocupado.');
    expect(errorMessage('QUALQUER')).toBe('Algo deu errado. Tente novamente.');
    expect(errorMessage('REQUIRES_VESSEL')).toBe('Para entrar na água é preciso um barco seu: construa um na margem e ande até ele.');
  });
});

describe('tileActions (menu contextual)', () => {
  it('no próprio hexágono: coletar recursos com estoque, com motivo quando indisponível', () => {
    expect(tileActions(tile(0, 0, { wood: 5, fruit: 3, stone: 0 }), HERO, CATALOG)).toEqual([
      { kind: 'gather', resourceId: 'wood', label: 'Coletar Madeira', target: 'Madeira', enabled: true },
      { kind: 'gather', resourceId: 'fruit', label: 'Coletar Frutas', target: 'Frutas', enabled: false, hint: 'Você não tem a habilidade necessária.' },
    ]);
  });

  it('sem a ferramenta exigida', () => {
    const semMachado = { ...HERO, inventory: {} };
    expect(tileActions(tile(0, 0, { wood: 5 }), semMachado, CATALOG)[0]).toMatchObject({ enabled: false, hint: 'Você não tem a ferramenta necessária.' });
  });

  it('itens desconhecidos no inventário não contam como ferramenta', () => {
    const estranho = { ...HERO, inventory: { 'item-sumido': 1 } };
    expect(tileActions(tile(0, 0, { wood: 5 }), estranho, CATALOG)[0]).toMatchObject({ enabled: false, hint: 'Você não tem a ferramenta necessária.' });
  });

  it('recurso fora do catálogo usa o id como nome', () => {
    expect(tileActions(tile(0, 0, { gem: 1 }), HERO, CATALOG)).toEqual([{ kind: 'gather', resourceId: 'gem', label: 'Coletar gem', target: 'gem', enabled: true }]);
  });

  it('andar: até 40 m, com a distância; mais longe, nada; ocupado em outra ação: desabilitado (spec 009)', () => {
    expect(tileActions(tile(1, 0), HERO, CATALOG)).toEqual([{ kind: 'move', label: 'Ir para cá · 1 m', target: 'Para cá', time: '1 m', enabled: true }]);
    expect(tileActions(tile(12, -5), HERO, CATALOG)).toEqual([{ kind: 'move', label: 'Ir para cá · 12 m', target: 'Para cá', time: '12 m', enabled: true }]);
    expect(tileActions(tile(41, 0), HERO, CATALOG)).toEqual([]);
    const busy = { ...HERO, activeJob: { jobId: 'j', type: 'CRAFT', resourceId: null, target: { q: 0, r: 0 }, completesAt: 9 } };
    expect(tileActions(tile(5, 0), busy, CATALOG)[0]).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
    // coletando, andar interrompe a coleta (estudo 38)
    const gathering = { ...HERO, activeJob: { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: { q: 0, r: 0 }, completesAt: 9 } };
    expect(tileActions(tile(5, 0), gathering, CATALOG)[0]).toMatchObject({ enabled: true });
    expect(tileActions(tile(0, 0, { wood: 1 }), busy, CATALOG)[0]).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
  });

  it('andando, dá para mudar de destino; coletar espera a caminhada acabar (spec 009 FR-006)', () => {
    const walking = { ...HERO, activeJob: { jobId: 'j', type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, completesAt: 9 } };
    expect(tileActions(tile(5, 0), walking, CATALOG)[0]).toMatchObject({ kind: 'move', enabled: true });
    expect(tileActions(tile(0, 0, { wood: 1 }), walking, CATALOG)[0]).toMatchObject({ kind: 'gather', enabled: false });
  });
});

describe('tileActions — destino que o próprio hexágono impede', () => {
  it('água: desabilitado com o motivo (spec 002 FR-007)', () => {
    expect(tileActions({ ...tile(3, 0), terrain: 'WATER' }, HERO, CATALOG)).toEqual([
      { kind: 'move', label: 'Ir para cá · 3 m', target: 'Para cá', time: '3 m', enabled: false, hint: 'Para entrar na água é preciso um barco seu: construa um na margem e ande até ele.' },
    ]);
  });
});

describe('tileActions — caverna (spec 009 FR-009, FR-010)', () => {
  const entrance = (q: number, r: number): Tile => ({ ...tile(q, r), object: 'ENTRANCE' });

  it('na entrada: descer, com o tempo do conteúdo; de longe, anda até ela e desce', () => {
    expect(tileActions(entrance(0, 0), HERO, CATALOG)).toEqual([
      { kind: 'move', label: 'Descer à caverna · 2,1 s', target: 'Caverna', time: '2,1 s', level: -1, enabled: true },
    ]);
    expect(tileActions(entrance(4, 0), HERO, CATALOG).map((a) => a.label)).toEqual(['Ir para cá · 4 m', 'Descer à caverna · 4 m']);
  });

  it('na caverna: subir pela entrada e minerar ao lado (spec 010 FR-001)', () => {
    const below = { ...HERO, level: -1 as const };
    expect(tileActions(entrance(0, 0), below, CATALOG)[0]).toMatchObject({ label: 'Subir à superfície · 2,1 s', level: 0, enabled: true });
    expect(tileActions(tile(1, 0, { wood: 3 }), below, CATALOG).map((a) => a.kind)).toEqual(['gather', 'move']);
  });

  it('recusas novas do caminho', () => {
    expect([errorMessage('TOO_FAR'), errorMessage('NO_PATH'), errorMessage('ALREADY_THERE')]).toEqual([
      'Longe demais: no subsolo, escolha um destino a até 40 m.',
      'Não há caminho até lá.',
      'Você já está aqui.',
    ]);
  });
});

describe('tileActions — objetos do mundo de 1 m (spec 008)', () => {
  const withObject = (q: number, r: number, object: string, resources: Record<string, number>): Tile => ({ ...tile(q, r, resources), object });

  it('vizinho com árvore: coleta ao lado (alcance de 1 m) e "Ir para cá" bloqueado com o motivo', () => {
    expect(tileActions(withObject(1, 0, 'TREE', { wood: 5 }), HERO, CATALOG)).toEqual([
      { kind: 'gather', resourceId: 'wood', label: 'Coletar Madeira', target: 'Madeira', enabled: true },
      { kind: 'move', label: 'Ir para cá · 1 m', target: 'Para cá', time: '1 m', enabled: false, hint: 'Há algo sólido no caminho.' },
    ]);
  });

  it('vizinho com arbusto: passa, e a coleta aparece antes do passo', () => {
    const actions = tileActions(withObject(1, 0, 'BUSH', { fruit: 3 }), HERO, CATALOG);
    expect(actions.map((a) => [a.kind, a.enabled])).toEqual([['gather', false], ['move', true]]);
  });

  it('objeto fora do catálogo não bloqueia (a mesma regra do servidor)', () => {
    expect(tileActions(withObject(1, 0, 'TOTEM', {}), HERO, CATALOG)[0]).toMatchObject({ kind: 'move', enabled: true });
  });

  it('mensagens novas', () => {
    expect(errorMessage('BLOCKED')).toBe('Há algo sólido no caminho.');
    expect(errorMessage('NOT_AT_LOCATION')).toBe('Você precisa estar neste hexágono ou ao lado dele.');
  });
});

describe('actionProgress', () => {
  it('fração limitada a [0, 1]', () => {
    expect(actionProgress(0, 100, 50)).toBe(0.5);
    expect(actionProgress(0, 100, -10)).toBe(0);
    expect(actionProgress(0, 100, 500)).toBe(1);
    expect(actionProgress(100, 100, 0)).toBe(1);
  });
});

describe('skillLabel', () => {
  it('traduz os ids das skills e devolve o id quando não conhece', () => {
    expect(skillLabel('woodcutting')).toBe('Lenhador');
    expect(skillLabel('mining')).toBe('Mineração');
    expect(skillLabel('foraging')).toBe('Coleta');
    expect(skillLabel('combat')).toBe('Combate');
    expect(skillLabel('defense')).toBe('Defesa');
    expect(skillLabel('alquimia')).toBe('alquimia');
  });
});

describe('local na barra de status (Cap. III 2.1: "Montanha · Q 3, R −2")', () => {
  const tiles = [{ coord: { q: 3, r: -2 }, terrain: 'MOUNTAIN', resources: {} }];
  it('formatCoord usa o sinal de menos tipográfico', () => {
    expect(formatCoord({ q: 3, r: -2 })).toBe('Q 3, R −2');
    expect(formatCoord({ q: -1, r: 0 })).toBe('Q −1, R 0');
  });
  it('bioma do hex onde o personagem está, mais as coordenadas', () => {
    expect(locationText({ q: 3, r: -2 }, tiles, (t) => (t === 'MOUNTAIN' ? 'Montanha' : t))).toBe('Montanha · Q 3, R −2');
  });
  it('fora do viewport carregado, só as coordenadas', () => {
    expect(locationText({ q: 0, r: 0 }, tiles, (t) => t)).toBe('Q 0, R 0');
  });
});

describe('coleta por objeto (spec 010 FR-005, FR-008)', () => {
  const verbs: Catalog = { ...CATALOG, objects: [{ id: 'TREE', name: 'Árvore', blocks: true, verb: 'Cortar' }, { id: 'BUSH', name: 'Arbusto', blocks: false }] };

  it('o verbo do objeto no nome da ação; sem verbo, "Coletar"', () => {
    expect(tileActions({ ...tile(1, 0, { wood: 5 }), object: 'TREE' }, HERO, verbs)[0]).toEqual({ kind: 'gather', resourceId: 'wood', label: 'Cortar Árvore', target: 'Madeira', verb: 'Cortar', enabled: true });
    expect(tileActions({ ...tile(1, 0, { fruit: 3 }), object: 'BUSH' }, HERO, verbs)[0]).toMatchObject({ label: 'Coletar Frutas' });
  });

  it('objeto com mais de um recurso (Veio, spec 015): cada botão diz o que sai', () => {
    const labels = tileActions({ ...tile(1, 0, { wood: 2, fruit: 1 }), object: 'TREE' }, HERO, verbs).filter((a) => a.kind === 'gather').map((a) => a.label);
    expect(labels).toEqual(['Cortar Árvore: Madeira', 'Cortar Árvore: Frutas']);
  });

  it('rebrota: em horas, em minutos, em instantes; nada sem hora', () => {
    const at = (ms: number): Tile => ({ ...tile(1, 0, {}), object: 'STUMP', regrowsAt: 1_000 + ms });
    expect(regrowText(at(24 * 3_600_000), 1_000)).toBe('Rebrota em ~24 h');
    expect(regrowText(at(72 * 3_600_000), 1_000)).toBe('Rebrota em ~72 h');
    expect(regrowText(at(180 * 24 * 3_600_000), 1_000)).toBe('Rebrota em ~180 dias');
    // spec 016: com estoque, é a renovação parcial
    expect(regrowText({ ...tile(1, 0, { fruit: 1 }), object: 'BUSH', regrowsAt: 1_000 + 2 * 3_600_000 }, 1_000)).toBe('Cresce +1 em ~2 h');
    expect(regrowText(at(90 * 60_000), 1_000)).toBe('Rebrota em ~2 h');
    expect(regrowText(at(30 * 60_000), 1_000)).toBe('Rebrota em ~30 min');
    expect(regrowText(at(20_000), 1_000)).toBe('Rebrota em instantes');
    expect(regrowText(tile(1, 0, {}), 1_000)).toBeNull();
  });
});
