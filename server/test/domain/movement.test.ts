import { readFileSync } from 'fs';
import { join } from 'path';
import { type GameContent, movementRules } from '../../src/domain/game-content';
import { validateMoveStart } from '../../src/domain/movement';

const idle = { position: { q: 0, r: 0 }, busyJobId: null };

describe('movimento (Cap. II Art. 3; spec 001 FR-012)', () => {
  it('vizinho existente: aceita com a duração do conteúdo', () => {
    expect(validateMoveStart({ character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: false, targetBlocked: false, targetMoveCost: 1, moveTimeMs: 3000 })).toEqual({ ok: true, durationMs: 3000 });
  });

  it('duração pelo custo do bioma de destino, arredondada ao ms (spec 003 FR-002)', () => {
    const go = (targetMoveCost: number, moveTimeMs = 3000) => validateMoveStart({ character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: false, targetBlocked: false, targetMoveCost, moveTimeMs });
    expect(go(1.6)).toEqual({ ok: true, durationMs: 4800 });
    expect(go(1.3)).toEqual({ ok: true, durationMs: 3900 });
    expect(go(1.5, 1001)).toEqual({ ok: true, durationMs: 1502 });
  });

  it('SC-001: os 30 biomas do conteúdo — terra dura round(3000 × custo); água é recusada', () => {
    const alpha: GameContent = JSON.parse(readFileSync(join(__dirname, '..', '..', 'content', 'alpha.json'), 'utf8'));
    for (const [id, rule] of movementRules(alpha.biomes)) {
      const result = validateMoveStart({ character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: rule.requiresVessel, targetBlocked: false, targetMoveCost: rule.moveCost, moveTimeMs: 3000 });
      expect([id, result]).toEqual([id, rule.requiresVessel ? { ok: false, reason: 'REQUIRES_VESSEL' } : { ok: true, durationMs: Math.round(3000 * rule.moveCost) }]);
    }
  });

  it.each([
    ['ocupado', { character: { ...idle, busyJobId: 'j' }, target: { q: 1, r: 0 }, targetExists: true }, 'BUSY'],
    ['mesmo hexágono', { character: idle, target: { q: 0, r: 0 }, targetExists: true }, 'NOT_ADJACENT'],
    ['a dois passos', { character: idle, target: { q: 2, r: 0 }, targetExists: true }, 'NOT_ADJACENT'],
    ['fora do mapa', { character: idle, target: { q: 0, r: 1 }, targetExists: false }, 'NO_SUCH_TILE'],
    ['água sem embarcação (spec 002 FR-007; DEC-22)', { character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: true }, 'REQUIRES_VESSEL'],
    ['objeto sólido no destino (spec 008 FR-008)', { character: idle, target: { q: 1, r: 0 }, targetExists: true, targetBlocked: true }, 'BLOCKED'],
    ['água vence o objeto sólido', { character: idle, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: true, targetBlocked: true }, 'REQUIRES_VESSEL'],
    ['ocupado vence a água', { character: { ...idle, busyJobId: 'j' }, target: { q: 1, r: 0 }, targetExists: true, targetRequiresVessel: true }, 'BUSY'],
  ])('%s', (_n, input, reason) => {
    expect(validateMoveStart({ targetRequiresVessel: false, targetBlocked: false, targetMoveCost: 1, ...input, moveTimeMs: 3000 })).toEqual({ ok: false, reason });
  });
});
