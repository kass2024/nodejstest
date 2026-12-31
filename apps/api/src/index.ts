import { createApp } from './app.js';
import { env } from './config/env.js';
import { getDb } from './db/index.js';
import { bootstrap } from './db/bootstrap.js';
import { runSync } from './integrations/mis/mis-sync.service.js';

getDb();
bootstrap().catch((err) => console.error('[bootstrap]', err instanceof Error ? err.message : err));
const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`PARROT AI API listening on http://localhost:${env.port}`);
});

if (env.misSyncEnabled) {
  const intervalMs = env.misSyncIntervalMinutes * 60_000;
  const timer = setInterval(() => {
    runSync('incremental').catch((err) => console.error('[mis-sync]', err instanceof Error ? err.message : err));
  }, intervalMs);
  timer.unref?.();
}

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
