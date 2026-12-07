import { canonicalJson, chainHash, firstBrokenLink, GENESIS_HASH, type ChainedRecord } from '../../src/domain/audit-chain';

function chain(entries: unknown[]): ChainedRecord[] {
  const out: ChainedRecord[] = [];
  let previousHash = GENESIS_HASH;
  for (const entry of entries) {
    const hash = chainHash(previousHash, entry);
    out.push({ entry, previousHash, hash });
    previousHash = hash;
  }
  return out;
}

describe('cadeia de hash da auditoria (WORM)', () => {
  it('JSON canônico independe da ordem das chaves e ignora undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: null } })).toBe('{"a":{"c":null,"d":[1,{"x":1,"y":2}]},"b":1}');
    expect(canonicalJson({ a: undefined, b: 'x' })).toBe('{"b":"x"}');
    expect(canonicalJson(undefined)).toBe('null');
    expect(chainHash(GENESIS_HASH, { a: 1, b: 2 })).toBe(chainHash(GENESIS_HASH, { b: 2, a: 1 }));
    expect(chainHash(GENESIS_HASH, {})).toMatch(/^[0-9a-f]{64}$/);
  });

  it('cadeia íntegra verifica; vazia também', () => {
    expect(firstBrokenLink(chain([{ n: 1 }, { n: 2 }, { n: 3 }]))).toBeNull();
    expect(firstBrokenLink([])).toBeNull();
  });

  it('detecta adulteração de conteúdo, remoção e reordenação', () => {
    const c = chain([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(firstBrokenLink([c[0]!, { ...c[1]!, entry: { n: 999 } }, c[2]!])).toBe(1);
    expect(firstBrokenLink([c[0]!, c[2]!])).toBe(1);
    expect(firstBrokenLink([c[1]!, c[0]!, c[2]!])).toBe(0);
  });
});
