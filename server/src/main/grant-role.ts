/**
 * CLI operacional: define o papel de uma conta. Uso (no servidor, com DATABASE_URL):
 *   node dist/main/grant-role.js <email> <player|admin>
 * Deliberadamente fora da API HTTP: promover a admin exige acesso ao ambiente do servidor.
 */
import { Pool } from 'pg';
import { PgIdentityUnitOfWork } from '../adapters/postgres/pg-identity-store';
import { pgDatabase } from '../adapters/postgres/sql';
import { grantRole } from '../application/accounts';

async function main(): Promise<void> {
  const [email, role] = process.argv.slice(2);
  if (!email || (role !== 'admin' && role !== 'player') || !process.env.DATABASE_URL) {
    console.error('uso: DATABASE_URL=… node dist/main/grant-role.js <email> <player|admin>');
    process.exit(64); // EX_USAGE
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const outcome = await grantRole({ identity: new PgIdentityUnitOfWork(pgDatabase(pool)) }, email, role);
    console.log(outcome === 'OK' ? `papel de ${email}: ${role}` : `conta não encontrada: ${email}`);
    process.exitCode = outcome === 'OK' ? 0 : 1;
  } finally {
    await pool.end();
  }
}

void main();
