/** Adulteração da trilha é DETECTADA (memória: mutação direta; PostgreSQL: mesmo com o trigger desligado por um DBA). */
import { MemoryUnitOfWork } from '../../src/adapters/memory/memory-unit-of-work';
import { PgAdminUnitOfWork } from '../../src/adapters/postgres/pg-admin-store';
import { freshDatabase } from '../support/pg-world';
import { buildWorld } from '../support/world';

jest.setTimeout(60_000);

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const entry = (target: string) => ({ actorPlayerId: ADMIN, action: 'TILE_UPSERT' as const, target, before: null, after: { terrain: 'X' }, occurredAt: 1_000 });

it('memória: alterar um registro antigo quebra a cadeia a partir dele', async () => {
  const uow: MemoryUnitOfWork = buildWorld().uow;
  await uow.runAdmin(async (s) => {
    for (const t of ['a', 'b', 'c']) await s.appendAudit(entry(t));
  });
  expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBeNull();
  // Mutação "por fora", como faria um atacante com acesso ao estado.
  (uow as unknown as { state: { audit: Array<{ target: string }> } }).state.audit[1]!.target = 'adulterado';
  expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBe(2);
});

it('PostgreSQL: DBA que desliga o trigger e altera um registro é detectado', async () => {
  const { db, close } = await freshDatabase();
  try {
    await db.transaction((tx) => tx.query(`INSERT INTO players (id, email, hashed_password) VALUES ($1, 'adm@test', 'x')`, [ADMIN]));
    const uow = new PgAdminUnitOfWork(db);
    await uow.runAdmin(async (s) => {
      for (const t of ['a', 'b', 'c']) await s.appendAudit(entry(t));
    });
    expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBeNull();
    await db.transaction(async (tx) => {
      await tx.query('ALTER TABLE admin_audit DISABLE TRIGGER admin_audit_no_update_delete');
      await tx.query(`UPDATE admin_audit SET after_state = '{"terrain":"Y"}' WHERE target = 'b'`);
    });
    const ids = await uow.runAdmin((s) => s.listAudit(3));
    expect(await uow.runAdmin((s) => s.verifyAuditChain())).toBe(ids.find((r) => r.target === 'b')!.id);
  } finally {
    await close();
  }
});
