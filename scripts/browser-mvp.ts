import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPrivateMvp } from './private-server.js';
import { createWindowsTts } from './windows-tts.js';

function localData(name: string): unknown {
  const path = resolve('private-sources', name);
  if (realpathSync(path) !== path) throw new Error('Private data must use the authorized local path');
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}

if (process.argv.length !== 4 || process.argv[2] !== '--private' || process.argv[3] !== '--browser') {
  throw new Error('Use the explicit private browser launcher.');
}
const assets = new Map<string, { type: string; body: string | Buffer }>([
  ['/', { type: 'text/html; charset=utf-8', body: readFileSync('scripts/browser/index.html', 'utf8') }],
  ['/mvp.css', { type: 'text/css; charset=utf-8', body: readFileSync('scripts/browser/mvp.css', 'utf8') }],
  ['/mvp.js', { type: 'text/javascript; charset=utf-8', body: readFileSync(new URL('../src/ui/private-mvp.js', import.meta.url), 'utf8') }],
  ['/local-speech.js', { type: 'text/javascript; charset=utf-8', body: readFileSync(new URL('../src/ui/local-speech.js', import.meta.url), 'utf8') }],
]);
if (process.env.CI_COACH_PRIVATE_MOONSHINE === '1') {
  const pins: Record<string, string> = {
    'encoder_model_quantized.onnx': 'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a',
    'decoder_model_merged_quantized.onnx': 'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367',
    'tokenizer.json': '7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f',
    'ort.wasm.min.mjs': 'c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234',
    'ort-wasm-simd-threaded.mjs': '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',
    'ort-wasm-simd-threaded.wasm': '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  };
  for (const [name, digest] of Object.entries(pins)) {
    const path = resolve('.j1b', 'moonshine-qualification', name);
    if (realpathSync(path) !== path) throw new Error('Voice artifact must be inside the workspace');
    const body = readFileSync(path);
    if (createHash('sha256').update(body).digest('hex') !== digest) throw new Error('Voice artifact integrity failed: ' + name);
    const type = name.endsWith('.mjs') ? 'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' :
      name.endsWith('.json') ? 'application/json' : 'application/octet-stream';
    assets.set('/voice/' + name, { type, body });
  }
  const page = assets.get('/')!;
  if (typeof page.body !== 'string') throw new Error('Invalid private entry');
  page.body = page.body.replace('id="enable-moonshine" hidden', 'id="enable-moonshine"');
  assets.set('/voice/worker.js', { type: 'text/javascript', body: readFileSync('scripts/browser/moonshine-worker.js','utf8') });
}
const tts = process.env.CI_COACH_PRIVATE_ZIRA === '1' ? createWindowsTts() : undefined;
if (tts) {
  const page = assets.get('/')!;
  if (typeof page.body !== 'string') throw new Error('Invalid private entry');
  page.body = page.body.replace('<body>', '<body data-windows-tts>');
}
const server = createPrivateMvp(localData('corpus.v1.json'), localData('casepacks.v1.json'), assets, tts);
server.on('error', () => { console.error('Unable to listen on 127.0.0.1:4175.'); process.exitCode = 1; });
server.listen(4175, '127.0.0.1', () => console.log('Private MVP: http://127.0.0.1:4175/'));
process.once('SIGINT', () => server.close());
process.once('SIGTERM', () => server.close());
