import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createSoprapServer } from './app.ts';
import { SqliteSoprapRepository } from './sqliteRepo.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbFile =
  process.env.SOPRAP_DB_PATH || path.resolve(__dirname, '..', 'data', 'soprap.sqlite');
const port = Number(process.env.PORT || 3001);

const repo = new SqliteSoprapRepository(dbFile);
const server = createSoprapServer(repo);

server.listen(port, '127.0.0.1', () => {
  console.log(`[SOPRAP API] Servidor REST + SQLite ativo em http://127.0.0.1:${port}`);
  console.log(`[SOPRAP API] Banco de dados relacional: ${dbFile}`);
});

function gracefulShutdown() {
  server.close(() => {
    repo.close();
    process.exit(0);
  });
}

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
