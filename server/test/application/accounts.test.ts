import { authenticate, grantRole, login, logout, registerAccount, type AccountDeps } from '../../src/application/accounts';
import type { PasswordHasher } from '../../src/application/identity-ports';
import { MemoryIdentityUnitOfWork } from '../../src/adapters/memory/memory-identity';
import { scryptHasher } from '../../src/adapters/crypto/scrypt-hasher';
import { sessionTokens, sha256Hex } from '../../src/adapters/crypto/session-tokens';
import { SESSION_TTL_MS } from '../../src/domain/identity';
import { describeIdentityStoreContract } from '../contract/identity-store.contract';
import { ManualClock, sequentialIds } from '../support/world';

// Custo reduzido só nos testes; produção usa PRODUCTION_SCRYPT (N=2^17).
const FAST_SCRYPT = { cost: 2 ** 10, blockSize: 8, parallelization: 1 };
const PASSWORD = 'cavalo correto bateria grampo';

function deps(hasher: PasswordHasher = scryptHasher(FAST_SCRYPT)): AccountDeps & { identity: MemoryIdentityUnitOfWork; clock: ManualClock } {
  return { identity: new MemoryIdentityUnitOfWork(), hasher, tokens: sessionTokens, clock: new ManualClock(), ids: sequentialIds('id') };
}

describeIdentityStoreContract('memória', async () => new MemoryIdentityUnitOfWork());

describe('registro de conta', () => {
  it('registra com e-mail normalizado e senha nunca em claro', async () => {
    const d = deps();
    expect(await registerAccount(d, { email: ' Ana@Exemplo.COM ', password: PASSWORD })).toEqual({ ok: true, playerId: 'id-1' });
    const player = await d.identity.run((s) => s.findPlayerByEmail('ana@exemplo.com'));
    expect(player?.passwordHash).toMatch(/^scrypt\$/);
    expect(player?.passwordHash).not.toContain(PASSWORD);
  });

  it.each([
    [{ email: 'invalido', password: PASSWORD }, 'INVALID_EMAIL'],
    [{ email: 'a@b.co', password: 'curta' }, 'PASSWORD_TOO_SHORT'],
    [{ email: 'a@b.co', password: 'x'.repeat(200) }, 'PASSWORD_TOO_LONG'],
  ])('rejeita %j', async (input, reason) => {
    expect(await registerAccount(deps(), input)).toEqual({ ok: false, reason });
  });

  it('e-mail já usado (em qualquer caixa) é rejeitado', async () => {
    const d = deps();
    await registerAccount(d, { email: 'a@b.co', password: PASSWORD });
    expect(await registerAccount(d, { email: 'A@B.CO', password: PASSWORD })).toEqual({ ok: false, reason: 'EMAIL_TAKEN' });
  });
});

describe('login, autenticação e logout', () => {
  async function registered() {
    const d = deps();
    await registerAccount(d, { email: 'a@b.co', password: PASSWORD });
    return d;
  }

  it('login correto emite token opaco; só o hash é guardado', async () => {
    const d = await registered();
    const result = await login(d, { email: 'A@b.co', password: PASSWORD });
    if (!result.ok) throw new Error('login falhou');
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.expiresAt).toBe(d.clock.now() + SESSION_TTL_MS);
    expect(d.identity.storedTokenHashes()).toEqual([sha256Hex(result.token)]);
  });

  it('senha errada e e-mail inexistente dão a MESMA resposta genérica', async () => {
    const d = await registered();
    expect(await login(d, { email: 'a@b.co', password: 'senha errada mas longa' })).toEqual({ ok: false, reason: 'INVALID_CREDENTIALS' });
    expect(await login(d, { email: 'ninguem@b.co', password: PASSWORD })).toEqual({ ok: false, reason: 'INVALID_CREDENTIALS' });
  });

  it('e-mail inexistente ainda executa uma verificação de hash (sem atalho de tempo)', async () => {
    const real = scryptHasher(FAST_SCRYPT);
    const verify = jest.fn(real.verify);
    const d = deps({ hash: real.hash, verify });
    await login(d, { email: 'ninguem@b.co', password: PASSWORD });
    await login(d, { email: 'outro@b.co', password: PASSWORD });
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it('conta banida não entra, mesmo com a senha certa', async () => {
    const d = await registered();
    d.identity.setStatus('a@b.co', 'banned');
    expect(await login(d, { email: 'a@b.co', password: PASSWORD })).toEqual({ ok: false, reason: 'INVALID_CREDENTIALS' });
  });

  it('authenticate devolve a sessão até expirar; logout revoga', async () => {
    const d = await registered();
    const result = await login(d, { email: 'a@b.co', password: PASSWORD });
    if (!result.ok) throw new Error('login falhou');
    expect(await authenticate(d, result.token)).toMatchObject({ playerId: 'id-1', role: 'player' });
    expect(await authenticate(d, '')).toBeNull();
    expect(await authenticate(d, 'token-forjado')).toBeNull();

    await logout(d, result.token);
    expect(await authenticate(d, result.token)).toBeNull();
  });

  it('grantRole (CLI) normaliza o e-mail e promove a admin', async () => {
    const d = await registered();
    expect(await grantRole(d, ' A@B.CO ', 'admin')).toBe('OK');
    const result = await login(d, { email: 'a@b.co', password: PASSWORD });
    if (!result.ok) throw new Error('login falhou');
    expect(await authenticate(d, result.token)).toMatchObject({ role: 'admin' });
  });

  it('sessão expira após o TTL', async () => {
    const d = await registered();
    const result = await login(d, { email: 'a@b.co', password: PASSWORD });
    if (!result.ok) throw new Error('login falhou');
    d.clock.advance(SESSION_TTL_MS);
    expect(await authenticate(d, result.token)).toBeNull();
  });
});

describe('scryptHasher', () => {
  const hasher = scryptHasher(FAST_SCRYPT);
  it('salt aleatório: dois hashes da mesma senha diferem e ambos verificam', async () => {
    const [a, b] = await Promise.all([hasher.hash(PASSWORD), hasher.hash(PASSWORD)]);
    expect(a).not.toBe(b);
    expect(await hasher.verify(PASSWORD, a)).toBe(true);
    expect(await hasher.verify(PASSWORD, b)).toBe(true);
  });
  it('rejeita senha errada e formatos inválidos', async () => {
    const encoded = await hasher.hash(PASSWORD);
    expect(await hasher.verify('outra senha qualquer', encoded)).toBe(false);
    expect(await hasher.verify(PASSWORD, 'bcrypt$abc')).toBe(false);
    expect(await hasher.verify(PASSWORD, encoded.replace(/\$[^$]+$/, '$AAAA'))).toBe(false);
  });
});

describe('sessão pelo caminho de leitura (spec 019)', () => {
  it('autenticar não abre transação quando a unidade de trabalho oferece leitura; sem ela, usa a transação', async () => {
    const d = deps();
    await registerAccount(d, { email: 'leitura@example.test', password: 'senha-bem-comprida-1' });
    const session = await login(d, { email: 'leitura@example.test', password: 'senha-bem-comprida-1' });
    if (!session.ok) throw new Error('login falhou');
    const run = jest.spyOn(d.identity, 'run');
    expect((await authenticate(d, session.token))?.playerId).toBeDefined();
    expect(run).not.toHaveBeenCalled();
    const withoutRead = { ...d, identity: { run: d.identity.run.bind(d.identity) } };
    expect((await authenticate(withoutRead, session.token))?.playerId).toBeDefined();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
