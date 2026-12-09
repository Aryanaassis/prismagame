import { login, registerAccount, type AccountDeps } from '../../src/application/accounts';
import { eraseAccount, exportAccount, type PrivacyDeps } from '../../src/application/privacy';
import { MemoryIdentityUnitOfWork } from '../../src/adapters/memory/memory-identity';
import { scryptHasher } from '../../src/adapters/crypto/scrypt-hasher';
import { sessionTokens } from '../../src/adapters/crypto/session-tokens';
import { buildWorld, characterSeed, sequentialIds } from '../support/world';

const PASSWORD = 'cavalo correto bateria grampo';

async function setup() {
  const ana = characterSeed('c-ana', { playerId: 'p-1', inventory: { 'primitive-axe': 1, 'primitive-axe#MASTERWORK': 1 } });
  const world = buildWorld({ characters: [ana, characterSeed('c-bob', { playerId: 'p-outro' })] });
  const identity = new MemoryIdentityUnitOfWork();
  const accounts: AccountDeps = {
    identity,
    hasher: scryptHasher({ cost: 2 ** 10, blockSize: 8, parallelization: 1 }),
    tokens: sessionTokens,
    clock: world.clock,
    ids: sequentialIds('p'),
  };
  await registerAccount(accounts, { email: 'ana@exemplo.com', password: PASSWORD });
  const deps: PrivacyDeps = { accounts, game: world.uow, queries: world.uow.queries() };
  return { world, accounts, deps };
}

describe('portabilidade (LGPD art. 18, V)', () => {
  it('exporta a conta e os personagens do titular, sem senha nem dados de terceiros', async () => {
    const { deps } = await setup();
    const result = await exportAccount(deps, 'p-1');
    if (!result.ok) throw new Error(result.reason);
    expect(result.data.account).toEqual({ id: 'p-1', email: 'ana@exemplo.com', role: 'player', status: 'active' });
    expect(result.data.characters.map((c) => c.id)).toEqual(['c-ana']);
    expect(result.data.characters[0]).toHaveProperty('inventory');
    // spec 005 FR-007: a portabilidade leva as pilhas com a qualidade
    expect(result.data.characters[0]?.stacks).toEqual([
      { itemId: 'primitive-axe', quality: 'COMMON', quantity: 1 },
      { itemId: 'primitive-axe', quality: 'MASTERWORK', quantity: 1 },
    ]);
    expect(JSON.stringify(result.data)).not.toMatch(/scrypt|c-bob|p-outro/);
  });

  it('conta inexistente ou eliminada não exporta', async () => {
    const { deps } = await setup();
    expect(await exportAccount(deps, 'p-nada')).toEqual({ ok: false, reason: 'NOT_FOUND' });
    await eraseAccount(deps, 'p-1', PASSWORD);
    expect(await exportAccount(deps, 'p-1')).toEqual({ ok: false, reason: 'NOT_FOUND' });
  });
});

describe('eliminação (LGPD art. 18, VI)', () => {
  it('exige a senha; senha errada não apaga nada', async () => {
    const { deps, world } = await setup();
    expect(await eraseAccount(deps, 'p-1', 'senha errada qualquer')).toEqual({ ok: false, reason: 'INVALID_CREDENTIALS' });
    expect(await world.uow.run((s) => s.lockCharacter('c-ana'))).not.toBeNull();
  });

  it('apaga personagens, anonimiza a conta, derruba sessões e impede novo login; terceiros intactos', async () => {
    const { deps, world, accounts } = await setup();
    const session = await login(accounts, { email: 'ana@exemplo.com', password: PASSWORD });
    if (!session.ok) throw new Error('login');
    expect(await eraseAccount(deps, 'p-1', PASSWORD)).toEqual({ ok: true, charactersDeleted: 1 });
    expect(await world.uow.run((s) => s.lockCharacter('c-ana'))).toBeNull();
    expect(await world.uow.run((s) => s.lockCharacter('c-bob'))).not.toBeNull();
    // nada do inventário (de nenhuma qualidade) sobra do titular; o de terceiros fica
    expect(world.uow.snapshot().inventories['c-ana']).toBeUndefined();
    expect(world.uow.snapshot().inventories['c-bob']).toEqual({ 'primitive-axe': 1 });
    expect(await accounts.identity.run((s) => s.findActiveSession(sessionTokens.hash(session.token), world.clock.now()))).toBeNull();
    expect(await login(accounts, { email: 'ana@exemplo.com', password: PASSWORD })).toEqual({ ok: false, reason: 'INVALID_CREDENTIALS' });
    // Repetir é seguro e não vaza estado: a conta já não autentica.
    expect(await eraseAccount(deps, 'p-1', PASSWORD)).toEqual({ ok: false, reason: 'INVALID_CREDENTIALS' });
    // O e-mail fica livre para um novo cadastro.
    expect((await registerAccount(accounts, { email: 'ana@exemplo.com', password: PASSWORD })).ok).toBe(true);
  });
});
