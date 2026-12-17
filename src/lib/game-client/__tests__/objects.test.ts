import { readFileSync } from 'fs';
import { join } from 'path';
import { COMMODITY_ART, commodityDots } from '../commodity-art';
import { OBJECT_NAMES, objectName } from '../objects';

const ROOT = join(__dirname, '..', '..', '..', '..');
const content = JSON.parse(readFileSync(join(ROOT, 'server', 'content', 'alpha.json'), 'utf8')) as { objects: { id: string; name: string; stock?: Record<string, number>; depletedInto?: string }[]; resources: { id: string; itemId: string }[]; economy: { commodities: { id: string }[] } };

describe('objetos no cliente (spec 008 FR-010)', () => {
  it('espelham ids e nomes do conteúdo do servidor', () => {
    expect(OBJECT_NAMES).toEqual(Object.fromEntries(content.objects.map((o) => [o.id, o.name])));
  });

  it('spec 059: cada fonte de commodity e o que sobra dela têm desenho próprio, e a sobra não se confunde com a fonte', () => {
    const products = new Set(content.economy.commodities.map((c) => c.id));
    const sources = content.objects.filter((o) => content.resources.some((r) => products.has(r.itemId) && o.stock?.[r.id]));
    expect(sources.length).toBe(10);
    const drawings = sources.flatMap((o) => [o.id, o.depletedInto!]).map((id) => [id, COMMODITY_ART[id]] as const);
    expect(drawings.filter(([, art]) => !art).map(([id]) => id)).toEqual([]);
    for (const o of sources) expect(commodityDots(COMMODITY_ART[o.depletedInto!]!)).not.toEqual(commodityDots(COMMODITY_ART[o.id]!));
    expect(new Set(sources.map((o) => JSON.stringify(commodityDots(COMMODITY_ART[o.id]!)))).size).toBe(10);
  });

  it('objeto desconhecido mostra o próprio id', () => {
    expect(objectName('TOTEM')).toBe('TOTEM');
    expect(objectName('TREE')).toBe('Árvore');
  });
});
