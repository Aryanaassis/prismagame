/** Suíte de contrato da porta IdentityStore: todo adaptador DEVE passar. */
import type { IdentityStore, IdentityUnitOfWork } from '../../src/application/identity-ports';

export type IdentityFactory = () => Promise<IdentityUnitOfWork>;

const P1 = '00000000-0000-4000-8000-0000000000b1';
const S1 = '00000000-0000-4000-8000-0000000000d1';

export function describeIdentityStoreContract(name: string, factory: IdentityFactory): void {
  describe(`contrato IdentityStore — ${name}`, () => {
    let uow: IdentityUnitOfWork;
    const tx = <T>(work: (s: IdentityStore) => Promise<T>) => uow.run(work);
    beforeEach(async () => {
      uow = await factory();
      await tx((s) => s.insertPlayer({ id: P1, email: 'a@b.co', passwordHash: 'h' }));
    });

    it('insere jogador ativo com papel player; e-mail repetido é EMAIL_TAKEN', async () => {
      expect(await tx((s) => s.findPlayerByEmail('a@b.co'))).toEqual({ id: P1, email: 'a@b.co', passwordHash: 'h', status: 'active', role: 'player' });
      expect(await tx((s) => s.insertPlayer({ id: '00000000-0000-4000-8000-0000000000b2', email: 'a@b.co', passwordHash: 'x' }))).toBe('EMAIL_TAKEN');
      expect(await tx((s) => s.findPlayerByEmail('nao@existe.co'))).toBeNull();
    });

    it('sessão é válida até expirar e deixa de valer ao ser revogada', async () => {
      await tx((s) => s.insertSession({ id: S1, playerId: P1, tokenHash: 'th', createdAt: 1_000, expiresAt: 5_000 }));
      expect(await tx((s) => s.findActiveSession('th', 4_999))).toEqual({ sessionId: S1, playerId: P1, role: 'player', expiresAt: 5_000 });
      expect(await tx((s) => s.findActiveSession('th', 5_000))).toBeNull();
      expect(await tx((s) => s.findActiveSession('outro', 1_000))).toBeNull();
      await tx((s) => s.revokeSession('th', 2_000));
      expect(await tx((s) => s.findActiveSession('th', 2_001))).toBeNull();
    });

    it('setRole promove a admin e a sessão passa a refletir o papel', async () => {
      await tx((s) => s.insertSession({ id: S1, playerId: P1, tokenHash: 'th', createdAt: 1_000, expiresAt: 5_000 }));
      expect(await tx((s) => s.setRole('a@b.co', 'admin'))).toBe('OK');
      expect(await tx((s) => s.setRole('nao@existe.co', 'admin'))).toBe('NOT_FOUND');
      expect((await tx((s) => s.findActiveSession('th', 2_000)))?.role).toBe('admin');
    });

    it('findPlayerById devolve o jogador; inexistente é null', async () => {
      expect(await tx((s) => s.findPlayerById(P1))).toMatchObject({ id: P1, email: 'a@b.co', status: 'active', role: 'player' });
      expect(await tx((s) => s.findPlayerById('00000000-0000-4000-8000-0000000000b9'))).toBeNull();
    });

    it('erasePlayer (LGPD): anonimiza o e-mail, inutiliza a senha, revoga sessões; e-mail fica livre; idempotente', async () => {
      await tx((s) => s.insertSession({ id: S1, playerId: P1, tokenHash: 'th', createdAt: 1_000, expiresAt: 9_000 }));
      await tx((s) => s.erasePlayer(P1, 2_000));
      await tx((s) => s.erasePlayer(P1, 2_500));
      expect(await tx((s) => s.findActiveSession('th', 3_000))).toBeNull();
      expect(await tx((s) => s.findPlayerByEmail('a@b.co'))).toBeNull();
      const erased = await tx((s) => s.findPlayerById(P1));
      expect(erased).toMatchObject({ status: 'erased', role: 'player' });
      expect(erased!.email).not.toContain('a@b.co');
      expect(erased!.passwordHash).toBe('!');
      expect(await tx((s) => s.insertPlayer({ id: '00000000-0000-4000-8000-0000000000b2', email: 'a@b.co', passwordHash: 'x' }))).toBe('OK');
    });

    it('banir revoga as sessões e o login deixa de valer; desbanir volta a ativo; derrubar revoga sem banir (spec 083)', async () => {
      await tx((s) => s.insertSession({ id: S1, playerId: P1, tokenHash: 'th', createdAt: 1_000, expiresAt: 9_000 }));
      expect(await tx((s) => s.setBanned(P1, true, 2_000))).toBe('OK');
      expect(await tx((s) => s.findActiveSession('th', 3_000))).toBeNull();
      expect(await tx((s) => s.findPlayerById(P1))).toMatchObject({ status: 'banned' });
      expect(await tx((s) => s.setBanned(P1, false, 4_000))).toBe('OK');
      expect(await tx((s) => s.findPlayerById(P1))).toMatchObject({ status: 'active' });
      expect(await tx((s) => s.setBanned('00000000-0000-4000-8000-0000000000ff', true, 4_000))).toBe('NOT_FOUND');
      await tx((s) => s.insertSession({ id: '00000000-0000-4000-8000-0000000000d2', playerId: P1, tokenHash: 'th2', createdAt: 5_000, expiresAt: 9_000 }));
      await tx((s) => s.endSessions(P1, 6_000));
      expect(await tx((s) => s.findActiveSession('th2', 7_000))).toBeNull();
      expect(await tx((s) => s.findPlayerById(P1))).toMatchObject({ status: 'active' });
      await tx((s) => s.erasePlayer(P1, 8_000));
      expect(await tx((s) => s.setBanned(P1, true, 9_000))).toBe('NOT_FOUND');
    });

    it('recordLogin não falha para jogador existente', async () => {
      await expect(tx((s) => s.recordLogin(P1, 1_000))).resolves.toBeUndefined();
    });
  });
}
