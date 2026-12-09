import { actionProgress, errorMessage, formatCoord, formatKg, formatSkill, locationText, skillLabel, tileActions } from '../view-model';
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
  ],
  moveTimeMs: 3000,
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
    expect(errorMessage('REQUIRES_VESSEL')).toBe('É preciso uma embarcação para entrar na água.');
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

  it('vizinho: mover; longe: nada; ocupado: tudo desabilitado', () => {
    expect(tileActions(tile(1, 0), HERO, CATALOG)).toEqual([{ kind: 'move', label: 'Mover para cá · 3,9 s', target: 'Para cá', time: '3,9 s', enabled: true }]);
    expect(tileActions(tile(2, 0), HERO, CATALOG)).toEqual([]);
    const busy = { ...HERO, activeJob: { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: { q: 0, r: 0 }, completesAt: 9 } };
    expect(tileActions(tile(1, 0), busy, CATALOG)[0]).toMatchObject({ enabled: false });
    expect(tileActions(tile(0, 0, { wood: 1 }), busy, CATALOG)[0]).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
  });
});

describe('tileActions — movimento por bioma (spec 003)', () => {
  it('estimativa = moveTimeMs × custo do destino; terreno fora do catálogo usa custo 1, como o servidor', () => {
    expect(tileActions({ ...tile(1, 0), terrain: 'DESCONHECIDO' }, HERO, CATALOG)[0]).toMatchObject({ label: 'Mover para cá · 3,0 s', enabled: true });
  });

  it('água: desabilitado com o motivo, sem estimativa (spec 002 FR-007)', () => {
    expect(tileActions({ ...tile(1, 0), terrain: 'WATER' }, HERO, CATALOG)).toEqual([
      { kind: 'move', label: 'Mover para cá', target: 'Para cá', enabled: false, hint: 'É preciso uma embarcação para entrar na água.' },
    ]);
  });
});

describe('tileActions — objetos do mundo de 1 m (spec 008)', () => {
  const withObject = (q: number, r: number, object: string, resources: Record<string, number>): Tile => ({ ...tile(q, r, resources), object });

  it('vizinho com árvore: coleta ao lado (alcance de 1 m) e "Mover" bloqueado com o motivo', () => {
    expect(tileActions(withObject(1, 0, 'TREE', { wood: 5 }), HERO, CATALOG)).toEqual([
      { kind: 'gather', resourceId: 'wood', label: 'Coletar Madeira', target: 'Madeira', enabled: true },
      { kind: 'move', label: 'Mover para cá', target: 'Para cá', enabled: false, hint: 'Há algo sólido no caminho.' },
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
