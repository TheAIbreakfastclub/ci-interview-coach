import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const browser = process.argv[3] === '--browser' && process.argv.length === 4;
if (process.argv[2] !== '--private' || (!browser && process.argv.length !== 3)) {
  throw new Error('Explicit --private mode is required.');
}
const scratch = join(workspace, '.j1b');
mkdirSync(scratch, { recursive: true });
if (realpathSync(scratch) !== scratch) throw new Error('Simulator scratch path must be project-local');
const outDir = mkdtempSync(join(scratch, 'simulator-run-'));
const env = { ...process.env, TEMP: outDir, TMP: outDir, NODE_DISABLE_COMPILE_CACHE: '1' };

try {
  const compile = spawnSync(process.execPath, [
    join(workspace, 'node_modules', 'typescript', 'bin', 'tsc'),
    '-p', 'tsconfig.simulator.json', '--outDir', outDir,
  ], { cwd: workspace, stdio: 'inherit', env });
  if (compile.error) throw compile.error;
  process.exitCode = compile.status ?? 1;
  if (process.exitCode === 0) {
    const entry = join(outDir, 'scripts', browser ? 'browser-mvp.js' : 'simulator.js');
    const run = spawn(process.execPath, [entry, '--private', ...(browser ? ['--browser'] : [])],
      { cwd: workspace, stdio: 'inherit', env });
    const forward = () => { if (!run.killed) run.kill(); };
    process.on('SIGINT', forward);
    process.on('SIGTERM', forward);
    try {
      const [code] = await once(run, 'exit');
      process.exitCode = typeof code === 'number' ? code : 130;
    } finally {
      process.off('SIGINT', forward);
      process.off('SIGTERM', forward);
    }
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
