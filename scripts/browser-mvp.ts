import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrivateMvp } from './private-server.js';

function localData(name: string): unknown {
  const path = resolve('private-sources', name);
  if (realpathSync(path) !== path) throw new Error('Private data must use the authorized local path');
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}

if (process.argv.length !== 4 || process.argv[2] !== '--private' || process.argv[3] !== '--browser') {
  throw new Error('Use the explicit private browser launcher.');
}
const server = createPrivateMvp(localData('corpus.v1.json'), localData('casepacks.v1.json'), new Map([
  ['/', { type: 'text/html; charset=utf-8', body: readFileSync('scripts/browser/index.html', 'utf8') }],
  ['/mvp.css', { type: 'text/css; charset=utf-8', body: readFileSync('scripts/browser/mvp.css', 'utf8') }],
  ['/mvp.js', { type: 'text/javascript; charset=utf-8', body: readFileSync(new URL('../src/ui/private-mvp.js', import.meta.url), 'utf8') }],
  ['/local-speech.js', { type: 'text/javascript; charset=utf-8', body: readFileSync(new URL('../src/ui/local-speech.js', import.meta.url), 'utf8') }],
]));
server.on('error', () => { console.error('Unable to listen on 127.0.0.1:4175.'); process.exitCode = 1; });
server.listen(4175, '127.0.0.1', () => console.log('Private MVP: http://127.0.0.1:4175/'));
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());
