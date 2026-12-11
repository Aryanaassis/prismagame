/**
 * Launcher multi-core universal (spec 038 FR-005; DEC-101).
 * Aproveita todos os núcleos da máquina com `WORKERS=auto` (ou N), executa migrações 1 única vez
 * no processo primário, retransmite envelopes IPC entre workers e reinicia workers caídos.
 */
import cluster, { type Worker } from 'cluster';
import { Pool } from 'pg';
import { isIpcEnvelope } from '../adapters/cluster/cluster-bus';
import { loadContent } from '../adapters/postgres/content-loader';
import { migrate } from '../adapters/postgres/migrate';
import { pgDatabase } from '../adapters/postgres/sql';
import { loadConfig, type AppConfig } from './config';
import { startNode } from './index';
import { readContent } from './runtime';

async function prepareDatabase(databaseUrl: string): Promise<void> {
  const pool = new Pool({ connectionString: databaseUrl, max: 2 });
  try {
    const db = pgDatabase(pool);
    await migrate(db);
    await loadContent(db, readContent());
  } finally {
    await pool.end();
  }
}

function broadcastIpc(msg: unknown): void {
  if (!isIpcEnvelope(msg)) return;
  for (const w of Object.values(cluster.workers ?? {})) {
    if (w && w.isConnected()) w.send(msg);
  }
}

async function runPrimary(config: AppConfig): Promise<void> {
  await prepareDatabase(config.databaseUrl);
  let shuttingDown = false;
  const spawn = (): Worker => {
    const w = cluster.fork();
    w.on('message', broadcastIpc);
    return w;
  };
  for (let i = 0; i < config.workers; i++) spawn();
  cluster.on('exit', (_worker, code) => {
    if (shuttingDown) return;
    console.error(`[cluster] worker encerrou (código ${code}); reiniciando em 1 s`);
    setTimeout(spawn, 1_000).unref();
  });
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    for (const w of Object.values(cluster.workers ?? {})) w?.kill('SIGTERM');
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const loaded = loadConfig(process.env);
if (!loaded.ok) {
  for (const error of loaded.errors) console.error(`[config] ${error}`);
  process.exit(78);
}

const boot = cluster.isPrimary ? runPrimary(loaded.config) : startNode(loaded.config, true);
boot.catch((error: unknown) => {
  console.error('[cluster] falha fatal', error);
  process.exit(1);
});
