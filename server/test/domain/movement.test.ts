import { validateMoveStart } from '../../src/domain/movement';

const idle = { position: { q: 0, r: 0 }, busyJobId: null };

describe('movimento (Cap. II Art. 3; spec 001 FR-012)', () => {
  it('vizinho existente: aceita com a duração do conteúdo', () => {
    expect(validateMoveStart({ character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: false, moveTimeMs: 3000 })).toEqual({ ok: true, durationMs: 3000 });
  });

  it.each([
    ['ocupado', { character: { ...idle, busyJobId: 'j' }, target: { q: 1, r: 0 }, targetExists: true }, 'BUSY'],
    ['mesmo hexágono', { character: idle, target: { q: 0, r: 0 }, targetExists: true }, 'NOT_ADJACENT'],
    ['a dois passos', { character: idle, target: { q: 2, r: 0 }, targetExists: true }, 'NOT_ADJACENT'],
    ['fora do mapa', { character: idle, target: { q: 0, r: 1 }, targetExists: false }, 'NO_SUCH_TILE'],
    ['água sem embarcação (spec 002 FR-007; DEC-22)', { character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: true }, 'REQUIRES_VESSEL'],
    ['ocupado vence a água', { character: { ...idle, busyJobId: 'j' }, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: true }, 'BUSY'],
  ])('%s', (_n, input, reason) => {
    expect(validateMoveStart({ targetRequiresVessel: false, ...input, moveTimeMs: 3000 })).toEqual({ ok: false, reason });
  });
});
