import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const included = readFileSync('release/private-allowlist.txt', 'utf8').trim().split(/\r?\n/);
assert.equal(new Set(included).size, included.length, 'Duplicate allowlist entry');
const blocked = /(?:^|\/)(?:private-sources|node_modules|\.j1b|coverage|\.env(?:\.[^/]+)?)(?:\/|$)|\.(?:pdf|zip|tgz|onnx|ort|wasm|wav|mp3|pem|pfx|key)$/i;
const secrets = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}|sk-[A-Za-z0-9_-]{30,})/;
for (const path of included) {
  assert.ok(!blocked.test(path) && !path.includes('..'), 'Disallowed path: ' + path);
  assert.ok(lstatSync(path).isFile(), 'Expected a regular file: ' + path);
  const bytes = readFileSync(path);
  assert.ok(!bytes.includes(0), 'Unexpected binary: ' + path);
  assert.ok(!secrets.test(bytes.toString('utf8')), 'Potential secret: ' + path);
}
const indexMode = process.argv.includes('--index');
const gitArgs = indexMode ? ['ls-files', '--stage', '-z'] : ['ls-files', '-z'];
const indexed = execFileSync('git', gitArgs, {encoding: 'utf8'}).split('\0').filter(Boolean);
const tracked = indexMode ? indexed.map(entry => {
  const match = /^100(?:644|755) [a-f0-9]+ 0\t(.+)$/.exec(entry);
  assert.ok(match, 'Index contains a non-regular or unmerged entry');
  return match[1];
}) : indexed;
if (indexMode || tracked.length) assert.deepEqual(tracked.sort(), [...included].sort(), 'Git paths differ from the approved allowlist');
if (indexMode) {
  for (const path of tracked) {
    const staged = execFileSync('git', ['show', ':' + path]);
    assert.ok(!secrets.test(staged.toString('utf8')), 'Potential staged secret: ' + path);
    assert.deepEqual(staged.toString('utf8').replaceAll('\r\n', '\n'), readFileSync(path, 'utf8').replaceAll('\r\n', '\n'), 'Working copy differs from index: ' + path);
  }
}

assert.deepEqual(readdirSync('dist'), ['index.html'], 'Unexpected production artifact');
const site = ['.nojekyll', 'fr.html', 'index.html', 'presence.css'];
assert.deepEqual(readdirSync('public-site').sort(), site, 'Unexpected Pages artifact');
for (const name of ['dist/index.html', ...site.map(file => 'public-site/' + file)]) {
  const content = readFileSync(name, 'utf8');
  assert.doesNotMatch(content, /private-sources|localhost|127\.0\.0\.1|\/api\/|\.j1b|\.onnx|<script\b|(?:href|src)\s*=\s*["'](?:https?:|\/)/i, name);
}
for (const [file, lang] of [['index.html','en'], ['fr.html','fr']]) {
  const html = readFileSync('public-site/' + file, 'utf8');
  assert.match(html, new RegExp('<html lang="' + lang + '">'));
  assert.match(html, /href="#main"/);
  assert.match(html, /Content-Security-Policy/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'Duplicate anchor');
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target), 'Broken anchor: ' + target);
}
assert.match(readFileSync('public-site/presence.css', 'utf8'), /prefers-reduced-motion:\s*reduce/);
console.log('Allowlist, secret patterns, public artifact boundary and landing structure passed.');
