import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { once } from 'node:events';
import { test } from 'node:test';
import { createPrivateMvp } from '../scripts/private-server.js';
import { LocalSpeech } from '../src/ui/local-speech.js';
import { createLjspeech } from '../scripts/browser/ljspeech.js';

test('local LJSpeech adapter uses each reply and discards cancelled playback', async () => {
  const inputs: bigint[][] = [];
  const synthesize = createLjspeech({
    audio: { sample_rate: 22050 },
    inference: { noise_scale: 0.667, length_scale: 1, noise_w: 0.333 },
    phoneme_id_map: { '^': [1], '$': [2], '_': [0], h: [3], i: [4] },
  }, async text => text, async ids => {
    inputs.push([...ids]);
    return Float32Array.of(0.25);
  });
  const signal = new AbortController().signal;
  assert.equal((await synthesize('hi', signal)).sampleRate, 22050);
  await synthesize('ih', signal);
  assert.deepEqual(inputs, [[1n, 3n, 0n, 4n, 0n, 2n], [1n, 4n, 0n, 3n, 0n, 2n]]);
  await assert.rejects(synthesize('x', signal), /Unsupported LJSpeech phoneme/);

  const states: string[] = [];
  let playbackSignal: AbortSignal | undefined;
  const speech = new LocalSpeech({
    secure: true, microphoneApi: false,
    localPlayback: async (text, active, onPlaying) => {
      playbackSignal = active;
      await synthesize(text, active);
      onPlaying();
    },
  });
  assert.equal(speech.canPlay, true);
  assert.equal(speech.speak('hi', 'receptionist', state => states.push(state)), true);
  await Promise.resolve();
  speech.cancelOutput();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(playbackSignal?.aborted, true);
  assert.equal(states.length, 0);
  speech.speak('ih', 'manager', state => states.push(state));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(states, ['playing', 'ended']);
  assert.equal(speech.playbackActive, false);
});
import type { LocalRecognition } from '../src/ui/local-speech.js';

const corpusPath = 'private-sources/corpus.v1.json';
const casesPath = 'private-sources/casepacks.v1.json';
function local(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as unknown;
}

test('loopback browser API completes S1 and S2 via text and isolates sessions', {
  skip: (!existsSync(corpusPath) || !existsSync(casesPath)) && process.env.CI_COACH_REQUIRE_PRIVATE_CASEPACKS !== '1',
}, async () => {
  const page = readFileSync('scripts/browser/index.html', 'utf8');
  const server = createPrivateMvp(local(corpusPath), local(casesPath), new Map([
    ['/', { type: 'text/html; charset=utf-8', body: page }],
  ]), async text => Buffer.from(text));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  function request(action: string, value: unknown, key?: string, site = origin) {
    return fetch(origin + '/api/' + action, {
      method: 'POST', headers: {
        Origin: site, 'Content-Type': 'application/json', ...(key ? { 'X-Session': key } : {}),
      }, body: JSON.stringify(value),
    });
  }
  async function post(action: string, value: unknown = {}, key?: string) {
    const response = await request(action, value, key);
    assert.equal(response.status, 200, action);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return await response.json() as Record<string, unknown>;
  }
  async function turn(key: string, text: string) {
    const submitted = await post('turn', { text }, key);
    const reading = submitted.reading as { turnId: string; status: string };
    assert.equal(reading.status, 'candidate', text);
    const result = await post('resolve', { turnId: reading.turnId, choice: 'confirm' }, key);
    return result as { reply: { role: string; text: string }; snapshot: { state: string; role: string | null } };
  }
  try {
    assert.equal(await (await fetch(origin)).text(), page);
    assert.equal((await fetch(origin + '/private-sources/corpus.v1.json')).status, 404);
    assert.equal((await request('start', { scenario: 'S1', ordinal: 1, seed: 'a' }, undefined,
      'https://other.invalid')).status, 403);
    const first = await post('start', { scenario: 'S1', ordinal: 1, seed: 'a' });
    const second = await post('start', { scenario: 'S2', ordinal: 2, seed: 'b' });
    assert.equal(typeof first.key, 'string');
    assert.equal(typeof second.key, 'string');
    const a = first.key as string;
    const b = second.key as string;
    assert.notEqual(a, b);
    assert.doesNotMatch(JSON.stringify(first.snapshot), /960001|tobin|objectionId|variant/i);
    assert.equal((await request('begin', {})).status, 404);
    const opening = await post('begin', {}, a);
    assert.deepEqual(opening.reply, { role: 'receptionist', text: 'Hello, reception speaking. How can I help you?' });
    const greeting = { text: 'Hello, reception speaking. How can I help you?' };
    assert.equal((await request('speak', greeting, b)).status, 403);
    assert.equal((await request('speak', greeting, a, 'https://other.invalid')).status, 403);
    assert.equal((await request('speak', { text: 'x'.repeat(1001) }, a)).status, 400);
    const playback = await request('speak', greeting, a);
    assert.equal(playback.headers.get('content-type'), 'audio/wav');
    assert.equal(playback.headers.get('cache-control'), 'no-store');
    assert.equal(await playback.text(), greeting.text);
    assert.equal((await request('begin', {}, a)).status, 409);
    await post('begin', {}, b);

    await turn(a, 'I am calling about a work placement.');
    const values: string[] = [];
    for (const [label, field] of [['name', 'name'], ['email address', 'email'], ['phone number', 'phone']] as const) {
      const result = await turn(a, `Could I have the ${label}?`);
      assert.equal(result.reply.role, 'receptionist');
      const value = / is (.+)\.$/.exec(result.reply.text)?.[1];
      assert.ok(value);
      values.push(`${field}=${value}`);
    }
    assert.equal((await turn(a, 'Let me check: ' + values.join('; ') + '.')).snapshot.state, 'CLOSING');
    const s1 = await post('reflect', { note: 'I would confirm the details.' }, a);
    assert.equal((s1.summary as { outcome: string }).outcome, 'verified-contact');

    await turn(b, 'I am calling about my placement application.');
    assert.equal((await turn(b, 'Could I speak to the manager?')).snapshot.role, 'manager');
    const manager = (await turn(b, 'Have you received my application?')).reply;
    assert.equal(manager.role, 'manager');
    assert.equal(await (await request('speak', { text: manager.text }, b)).text(), manager.text);
    assert.equal((await request('speak', greeting, b)).status, 403);
    await turn(b, 'What should I do next?');
    assert.equal((await turn(b, 'I will resend my application.')).snapshot.state, 'CLOSING');
    const s2 = await post('reflect', { note: '' }, b);
    assert.equal((s2.summary as { outcome: string }).outcome, 'next-step-agreed');
    await post('discard', {}, a);
    assert.equal((await request('turn', { text: 'hello' }, a)).status, 404);
    await post('discard', {}, b);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

class FakeRecognition implements LocalRecognition {
  static last: FakeRecognition;
  static state = 'available';
  processLocally = false;
  lang = '';
  continuous = true;
  interimResults = true;
  onresult: LocalRecognition['onresult'] = null;
  onerror: LocalRecognition['onerror'] = null;
  onend: LocalRecognition['onend'] = null;
  started = false;
  stopped = false;
  aborted = false;
  constructor() { FakeRecognition.last = this; }
  static async available(options: { langs: string[]; processLocally: true }) {
    assert.deepEqual(options, { langs: ['en-US'], processLocally: true });
    return this.state;
  }
  start() { assert.equal(this.processLocally, true); this.started = true; }
  stop() { this.stopped = true; }
  abort() { this.aborted = true; }
}

test('voice detection fails closed for unsupported, denied and uninstalled on-device configurations', async () => {
  const environment = { secure: true, microphoneApi: true, recognition: FakeRecognition };
  const withoutProbe = class extends FakeRecognition {};
  Object.defineProperty(withoutProbe, 'available', { value: undefined });
  assert.equal(await new LocalSpeech({ ...environment, recognition: withoutProbe }).inputStatus(), 'unsupported');
  assert.equal(await new LocalSpeech({ ...environment, secure: false }).inputStatus(), 'unsupported');
  assert.equal(await new LocalSpeech({ ...environment, microphoneApi: false }).inputStatus(), 'unsupported');
  assert.equal(await new LocalSpeech({
    ...environment, microphonePermission: async () => 'denied',
  }).inputStatus(), 'permission-denied');
  FakeRecognition.state = 'downloadable';
  const unavailable = new LocalSpeech(environment);
  await unavailable.start(() => assert.fail('Unexpected transcript'), status => assert.equal(status, 'pack-unavailable'));
  assert.equal(FakeRecognition.last.started, false);
  FakeRecognition.state = 'available';
});

test('push-to-talk stops capture and rejects stale transcripts and native permission errors', async () => {
  const speech = new LocalSpeech({ secure: true, microphoneApi: true, recognition: FakeRecognition });
  const result: string[] = [];
  const status: string[] = [];
  await speech.start(text => result.push(text), event => status.push(event));
  const active = FakeRecognition.last;
  assert.equal(active.started, true);
  speech.release();
  assert.equal(active.stopped, true);
  active.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Synthetic English.' } }] });
  active.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Synthetic English.' } }] });
  speech.cancelInput();
  assert.equal(active.aborted, true);
  active.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Stale.' } }] });
  assert.deepEqual(result, ['Synthetic English.']);
  await speech.start(text => result.push(text), event => status.push(event));
  FakeRecognition.last.onerror?.({ error: 'not-allowed' });
  assert.equal(status.at(-1), 'permission-denied');
});

test('local capture timeout aborts the recognizer and ignores late transcripts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const speech = new LocalSpeech({
    secure: true, microphoneApi: true, recognition: FakeRecognition,
    captureTimeoutMs: 100, finalizeTimeoutMs: 10,
  });
  const received: string[] = [];
  const statuses: string[] = [];
  await speech.start(text => received.push(text), state => statuses.push(state));
  const held = FakeRecognition.last;
  t.mock.timers.tick(100);
  assert.equal(held.aborted, true);
  assert.deepEqual(statuses, ['listening', 'timeout']);
  held.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'Late.' } }] });

  await speech.start(text => received.push(text), state => statuses.push(state));
  const released = FakeRecognition.last;
  speech.release();
  t.mock.timers.tick(10);
  assert.equal(released.stopped, true);
  assert.equal(released.aborted, true);
  assert.equal(statuses.at(-1), 'timeout');
  assert.deepEqual(received, []);
});

test('playback selects only local English voices and can cancel the playback queue', () => {
  class FakeUtterance { voice: SpeechSynthesisVoice | null = null; lang = ''; }
  let cancelled = 0;
  let spoken: SpeechSynthesisUtterance | undefined;
  const localEnglish = { name: 'Local English', localService: true, lang: 'en-GB' } as SpeechSynthesisVoice;
  const synthesis = {
    getVoices: () => [
      { name: 'Remote English', localService: false, lang: 'en-US' } as SpeechSynthesisVoice,
      { name: 'Local French', localService: true, lang: 'fr-FR' } as SpeechSynthesisVoice,
      localEnglish,
    ],
    speak: (item: SpeechSynthesisUtterance) => { spoken = item; },
    cancel: () => { cancelled++; },
  };
  const speech = new LocalSpeech({
    secure: true, microphoneApi: false, synthesizer: synthesis,
    utterance: FakeUtterance as unknown as typeof SpeechSynthesisUtterance,
  });
  const events: string[] = [];
  assert.equal(speech.speak('Synthetic reply', 'manager', state => events.push(state)), true);
  assert.ok(spoken);
  assert.equal(spoken.voice, localEnglish);
  assert.equal(speech.playbackActive, true);
  const started = spoken.onstart;
  const ended = spoken.onend;
  started?.call(spoken, {} as SpeechSynthesisEvent);
  speech.cancelOutput();
  ended?.call(spoken, {} as SpeechSynthesisEvent);
  assert.equal(speech.playbackActive, false);
  assert.deepEqual(events, ['playing']);
  assert.ok(cancelled >= 2);
  assert.equal(new LocalSpeech({ secure: true, microphoneApi: false }).speak('No voice', 'manager'), false);
});
