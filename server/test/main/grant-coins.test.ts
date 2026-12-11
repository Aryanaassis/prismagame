/** CLI grant-coins (DEC-88): recusa sem --confirm; credita pelo livro-razão e audita. */
import { grantDevCoins } from '../../src/application/dev-coins';
import { parseGrantCoinsArgs } from '../../src/main/grant-coins';
import { buildWorld, characterSeed } from '../support/world';

describe('grant-coins (DEC-88)', () => {
  it('parseGrantCoinsArgs recusa sem --confirm, sem --operator ou com quantidade inválida', () => {
    expect(parseGrantCoinsArgs(['--operator', 'op', 'Ana', '100'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', 'Ana', '100'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', '--confirm', 'Ana', '100'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', 'op', 'Ana', '0'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', 'op', 'Ana', '-50'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', 'op', 'Ana', '1.5'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', 'op', 'Ana', 'abc'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', 'op', 'Ana'])).toBeNull();
    expect(parseGrantCoinsArgs(['--confirm', '--operator', 'op', 'Ana', '250'])).toEqual({ operator: 'op', characterName: 'Ana', amount: 250 });
  });

  it('grantDevCoins credita pelo livro-razão (DEV_GRANT), fecha o saldo e registra na trilha', async () => {
    const w = buildWorld({
      characters: [characterSeed('c1', { coins: 15 })],
      tiles: [{ coord: { q: 0, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} }],
    });
    expect(await grantDevCoins(w.deps, { characterName: 'c1', amount: 0, operator: 'op' })).toEqual({ ok: false, reason: 'INVALID_AMOUNT' });
    expect(await grantDevCoins(w.deps, { characterName: 'c1', amount: 1_000_001, operator: 'op' })).toEqual({ ok: false, reason: 'INVALID_AMOUNT' });
    expect(await grantDevCoins(w.deps, { characterName: 'c1', amount: 100, operator: '   ' })).toEqual({ ok: false, reason: 'INVALID_OPERATOR' });
    expect(await grantDevCoins(w.deps, { characterName: 'ninguem', amount: 100, operator: 'op' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });

    const ok = await grantDevCoins(w.deps, { characterName: 'C1', amount: 200, operator: 'dev' });
    expect(ok).toEqual({ ok: true, characterId: 'c1', coins: 215 });
    const snap = w.uow.snapshot();
    expect(snap.characters.c1!.coins).toBe(215);
    expect(snap.ledger).toMatchObject([{ characterId: 'c1', delta: 200, source: 'dev:dev', sink: 'character', reason: 'DEV_GRANT' }]);
    const sum = snap.ledger.filter((e) => e.characterId === 'c1').reduce((acc, e) => acc + e.delta, 0);
    expect(15 + sum).toBe(snap.characters.c1!.coins);
    expect(snap.audit.at(-1)).toMatchObject({ action: 'DEV_GRANT', target: 'c1', before: { coins: 15 }, after: { coins: 215, amount: 200, operator: 'dev' } });
  });
});
