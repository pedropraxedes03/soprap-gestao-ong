import { spawn } from 'node:child_process';
import process from 'node:process';

const isWin = process.platform === 'win32';

const apiProc = spawn(
  process.execPath,
  ['--experimental-strip-types', 'server/index.ts'],
  { stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT || '3001' } }
);

const viteProc = spawn(
  isWin ? 'npx.cmd' : 'npx',
  ['vite'],
  { stdio: 'inherit', shell: isWin }
);

function shutdown() {
  apiProc.kill();
  viteProc.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
