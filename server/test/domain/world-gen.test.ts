import { DEFAULT_CLIMATE } from '../../src/domain/world-climate';
import { hexDistance } from '../../src/domain/hex';
import {
  type BiomeRule,
  classify,
  GENERATOR_VERSION,
  generateWorld,
  validateRules,
  worldIdentity,
  type WorldGenParams,
} from '../../src/domain/world-gen';

const params = (over: Partial<WorldGenParams> = {}): WorldGenParams => ({
  seed: 1338,
  radius: 5,
  elevation: { octaves: 4, frequency: 0.08, persistence: 0.5, lacunarity: 2, islandPower: 1.8 },
  moistureFrequency: 0.1,
  temperatureFrequency: 0.07,
  weirdnessFrequency: 0.2,
  riverFrequency: 0.06,
  rules: [{ biome: 'LOW', when: { elevation: [0, 0.5] } }, { biome: 'HIGH' }],
  ...over,
});

describe('classificação por regras (spec 002 FR-005)', () => {
  const fields = { elevation: 0.2, moisture: 0.9, temperature: 0.5, weirdness: 0.1, river: 0.5 };

  it('a primeira regra que casa vence', () => {
    const rules: BiomeRule[] = [{ biome: 'A', when: { moisture: [0.8, 1] } }, { biome: 'B', when: { elevation: [0, 0.3] } }, { biome: 'C' }];
    expect(classify(fields, rules)).toBe('A');
  });

  it('todas as condições de uma regra precisam casar', () => {
    const rules: BiomeRule[] = [{ biome: 'A', when: { moisture: [0.8, 1], elevation: [0.5, 1] } }, { biome: 'C' }];
    expect(classify(fields, rules)).toBe('C');
  });

  it('intervalo é [min, max), exceto max = 1, que é inclusivo', () => {
    const rules: BiomeRule[] = [{ biome: 'A', when: { elevation: [0, 0.2] } }, { biome: 'B', when: { elevation: [0.2, 1] } }, { biome: 'C' }];
    expect(classify({ ...fields, elevation: 0.2 }, rules)).toBe('B');
    expect(classify({ ...fields, elevation: 1 }, rules)).toBe('B');
  });

  it('sem regra que case é erro de programação (a validação exige regra padrão)', () => {
    expect(() => classify(fields, [{ biome: 'A', when: { elevation: [0.5, 1] } }])).toThrow(/nenhuma regra/);
  });
});

describe('validação das regras (FR-006)', () => {
  const biomes = ['WATER', 'PLAINS', 'HILLS'];
  const ok: BiomeRule[] = [{ biome: 'WATER', when: { elevation: [0, 0.3] } }, { biome: 'HILLS', when: { elevation: [0.8, 1] } }, { biome: 'PLAINS' }];

  it('aceita um conjunto coerente', () => {
    expect(validateRules(ok, biomes)).toEqual([]);
  });

  it('acusa bioma inexistente e bioma sem regra', () => {
    const errors = validateRules([{ biome: 'LAVA', when: { elevation: [0, 0.3] } }, { biome: 'PLAINS' }], biomes);
    expect(errors).toEqual(expect.arrayContaining([expect.stringMatching(/LAVA/), expect.stringMatching(/WATER/), expect.stringMatching(/HILLS/)]));
  });

  it('exige exatamente uma regra padrão, a última', () => {
    expect(validateRules(ok.slice(0, 2), ['WATER', 'HILLS'])).toEqual([expect.stringMatching(/padrão/)]);
    expect(validateRules([{ biome: 'PLAINS' }, ...ok], biomes)).toEqual(expect.arrayContaining([expect.stringMatching(/padrão/)]));
  });

  it('acusa intervalo vazio, invertido, fora de [0, 1] e campo desconhecido', () => {
    const errors = validateRules(
      [
        { biome: 'WATER', when: { elevation: [0.5, 0.5] } },
        { biome: 'HILLS', when: { moisture: [-0.1, 0.4] } },
        { biome: 'HILLS', when: { altitude: [0, 1] } as never },
        { biome: 'PLAINS' },
      ],
      biomes,
    );
    expect(errors).toHaveLength(3);
  });

  it('acusa regra inalcançável (coberta por uma anterior)', () => {
    const errors = validateRules(
      [{ biome: 'WATER', when: { elevation: [0, 0.5] } }, { biome: 'HILLS', when: { elevation: [0.1, 0.4], moisture: [0, 0.5] } }, { biome: 'PLAINS' }],
      biomes,
    );
    expect(errors).toEqual([expect.stringMatching(/inalcançável.*HILLS/)]);
  });

  it('acusa lista vazia', () => {
    expect(validateRules([], [])).toEqual([expect.stringMatching(/ao menos uma regra/)]);
  });
});

describe('gerador de mundo (FR-002/FR-003/FR-004)', () => {
  it('cobre o hexágono de raio R: 3R(R+1)+1 hexes, sem repetição', () => {
    const world = generateWorld(params());
    expect(world).toHaveLength(91);
    expect(new Set(world.map((h) => `${h.coord.q},${h.coord.r}`)).size).toBe(91);
    for (const h of world) expect(hexDistance(h.coord, { q: 0, r: 0 })).toBeLessThanOrEqual(5);
  });

  it('é determinístico e depende da semente', () => {
    expect(generateWorld(params())).toEqual(generateWorld(params()));
    const a = generateWorld(params({ radius: 12 })).map((h) => h.biome);
    const b = generateWorld(params({ radius: 12, seed: 7 })).map((h) => h.biome);
    expect(a).not.toEqual(b);
  });

  it('limiar é fração de área: elevação < 0,5 separa metade dos hexes', () => {
    const world = generateWorld(params());
    // 91 hexes → postos i/90; i/90 < 0,5 ⇔ i < 45
    expect(world.filter((h) => h.biome === 'LOW')).toHaveLength(45);
  });

  it('máscara de ilha: o terreno baixo fica, em média, mais longe do centro', () => {
    const world = generateWorld(params({ radius: 15 }));
    const meanDistance = (biome: string) => {
      const hexes = world.filter((h) => h.biome === biome);
      return hexes.reduce((sum, h) => sum + hexDistance(h.coord, { q: 0, r: 0 }), 0) / hexes.length;
    };
    expect(meanDistance('LOW')).toBeGreaterThan(meanDistance('HIGH') + 2);
  });

  it('o campo de rio também é normalizado por posto: o limiar separa a fração pedida', () => {
    const world = generateWorld(params({ radius: 15, rules: [{ biome: 'RIVER', when: { river: [0, 0.05] } }, { biome: 'LAND' }] }));
    const rivers = world.filter((h) => h.biome === 'RIVER');
    expect(rivers.length).toBe(Math.ceil(0.05 * (world.length - 1)));
  });

  it('peso de latitude: com peso 1 a temperatura só depende da latitude (norte frio, sul quente)', () => {
    const rules: BiomeRule[] = [{ biome: 'COLD', when: { temperature: [0, 0.5] } }, { biome: 'HOT' }];
    // sem o frio da altitude (spec 024), a latitude manda sozinha
    const world = generateWorld(params({ radius: 10, temperatureLatitudeWeight: 1, climate: { ...DEFAULT_CLIMATE, lapseRate: 0 }, rules }));
    for (const h of world) {
      if (h.coord.r < -1) expect(h.biome).toBe('COLD');
      if (h.coord.r > 1) expect(h.biome).toBe('HOT');
    }
  });

  it('peso de latitude fora de [0, 1] é recusado', () => {
    expect(() => generateWorld(params({ temperatureLatitudeWeight: 1.5 }))).toThrow(RangeError);
  });

  it('nível do mar: o clima é ranqueado só entre os hexes de terra (limiar = fração da terra)', () => {
    const rules: BiomeRule[] = [
      { biome: 'SEA', when: { elevation: [0, 0.4] } },
      { biome: 'HOT', when: { temperature: [0.75, 1] } },
      { biome: 'LAND' },
    ];
    const world = generateWorld(params({ radius: 15, seaLevel: 0.4, rules }));
    const land = world.filter((h) => h.biome !== 'SEA');
    const hot = world.filter((h) => h.biome === 'HOT');
    // terra = 721 − 288 = 433 hexes → postos i/432; ≥ 0,75 ⇔ i ≥ 324 → 109 hexes
    expect(land).toHaveLength(433);
    expect(hot).toHaveLength(109);
  });

  it('nível do mar fora de [0, 1) é recusado', () => {
    expect(() => generateWorld(params({ seaLevel: 1 }))).toThrow(RangeError);
    expect(() => generateWorld(params({ seaLevel: -0.1 }))).toThrow(RangeError);
  });

  it('recusa raio inválido e oitavas inválidas', () => {
    expect(() => generateWorld(params({ radius: 0 }))).toThrow(RangeError);
    expect(() => generateWorld(params({ elevation: { ...params().elevation, octaves: 0 } }))).toThrow(RangeError);
  });

  it('expõe a versão do algoritmo (protege mundos persistidos, FR-008)', () => {
    expect(GENERATOR_VERSION).toMatch(/^[a-z0-9-]+$/);
  });
});

describe('identidade do mundo (FR-008)', () => {
  it('worldIdentity independe da ordem das chaves e muda com qualquer parâmetro', () => {
    const a = params();
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as unknown as WorldGenParams;
    expect(worldIdentity(reordered)).toBe(worldIdentity(a));
    expect(worldIdentity(params({ seed: 2 }))).not.toBe(worldIdentity(a));
    expect(worldIdentity(params({ rules: [{ biome: 'ONLY' }] }))).not.toBe(worldIdentity(a));
    expect(worldIdentity(a)).toContain(GENERATOR_VERSION);
  });
});
