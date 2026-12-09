import { ARTISAN_BONUS, GATHER_SPEED, QUALITIES, bestToolQuality, isQuality, parseStackKey, qualityRank, stackKey } from '../../src/domain/quality';

describe('qualidade de item (spec 005 FR-005, FR-006, FR-008)', () => {
  it('escala ordenada Comum < Excelente < Obra-Prima (DEC-56, Q2)', () => {
    expect(QUALITIES).toEqual(['COMMON', 'EXCELLENT', 'MASTERWORK']);
    expect(QUALITIES.map(qualityRank)).toEqual([0, 1, 2]);
    expect(isQuality('EXCELLENT')).toBe(true);
    expect(isQuality('LEGENDARY')).toBe(false);
  });

  it('bônus do artesão é o do Manifesto (Cap. IV Adição 2.1): +5 Excelente, +15 Obra-Prima', () => {
    expect(ARTISAN_BONUS).toEqual({ COMMON: 0, EXCELLENT: 5, MASTERWORK: 15 });
  });

  it('fator de coleta cresce com a qualidade (PROVISÓRIO, Q6)', () => {
    expect(GATHER_SPEED).toEqual({ COMMON: 1, EXCELLENT: 1.15, MASTERWORK: 1.3 });
  });

  it('melhor ferramenta da etiqueta; outra etiqueta não conta; sem ferramenta → null', () => {
    const tools = [
      { tag: 'axe', quality: 'COMMON' as const },
      { tag: 'hammer', quality: 'MASTERWORK' as const },
      { tag: 'axe', quality: 'EXCELLENT' as const },
    ];
    expect(bestToolQuality(tools, 'axe')).toBe('EXCELLENT');
    expect(bestToolQuality(tools, 'hammer')).toBe('MASTERWORK');
    expect(bestToolQuality(tools, 'pickaxe')).toBeNull();
  });
});

describe('chave da pilha (spec 005 FR-007)', () => {
  it('Comum é só o id (os dados de antes da Forja não mudam); as outras levam #QUALIDADE', () => {
    expect(stackKey('wood', 'COMMON')).toBe('wood');
    expect(stackKey('stone-axe', 'MASTERWORK')).toBe('stone-axe#MASTERWORK');
    expect(parseStackKey('wood')).toEqual({ itemId: 'wood', quality: 'COMMON' });
    expect(parseStackKey('stone-axe#EXCELLENT')).toEqual({ itemId: 'stone-axe', quality: 'EXCELLENT' });
  });

  it('qualidade desconhecida na chave é erro (nunca vira Comum em silêncio)', () => {
    expect(() => parseStackKey('wood#LENDARIA')).toThrow(/qualidade desconhecida/);
  });
});
