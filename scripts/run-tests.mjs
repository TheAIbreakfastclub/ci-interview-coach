import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const scratch = join(workspace, '.j1b');
mkdirSync(scratch, { recursive: true });
if (realpathSync(scratch) !== scratch) throw new Error('Test scratch path must be project-local');
const outDir = mkdtempSync(join(scratch, 'test-run-'));

try {
  const compile = spawnSync(process.execPath, [
    join(workspace, 'node_modules', 'typescript', 'bin', 'tsc'),
    '-p', 'tsconfig.test.json', '--outDir', outDir,
  ], { cwd: workspace, stdio: 'inherit' });
  if (compile.error) throw compile.error;
  process.exitCode = compile.status ?? 1;
  if (process.exitCode === 0) {
    const test = spawnSync(process.execPath, [
      '--test', join(outDir, 'tests', '**', '*.test.js'),
    ], { cwd: workspace, stdio: 'inherit' });
    if (test.error) throw test.error;
    process.exitCode = test.status ?? 1;
  }
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
