import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadPrivateCasePacks } from '../src/domain/casepack/validate.js';
import { loadTeacherCorpus } from '../src/domain/corpus/validate.js';
import { ProviderRegistry } from '../src/providers/registry.js';
import { TextSimulator } from '../src/session/text-simulator.js';

type Asset = { type: string; body: string | Buffer };
type Synthesizer = (text: string, signal: AbortSignal) => Promise<Buffer>;
type Session = { simulator: TextSimulator; touched: number; reply?: string; playback?: AbortController };
const idleMs = 20 * 60_000;
const speakerCheck = 'This is your speaker check.';

class ClientError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function bodyOf(request: IncomingMessage): Promise<Record<string, unknown>> {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new ClientError(415, 'Use JSON.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += bytes.length;
    if (size > 16_384) throw new ClientError(413, 'Input too large.');
    chunks.push(bytes);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new ClientError(400, 'Invalid JSON.');
  }
}

function text(value: unknown, length: number, allowEmpty = false): string {
  if (typeof value !== 'string' || value.length > length || (!allowEmpty && !value.trim())) {
    throw new ClientError(400, 'Invalid input.');
  }
  return value;
}

function stop(session: Session) {
  session.playback?.abort();
  const state = session.simulator.snapshot().state;
  if (state !== 'ABORTED' && state !== 'COMPLETED') session.simulator.cancel();
}

function freezeResource<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeResource(child);
    Object.freeze(value);
  }
  return value;
}

export function createPrivateMvp(
  corpusInput: unknown, packsInput: unknown, assets: ReadonlyMap<string, Asset>, synthesize?: Synthesizer,
) {
  const corpus = loadTeacherCorpus(corpusInput);
  const casePacks = loadPrivateCasePacks(packsInput, corpus);
  const dataset = { source: 'private' as const, casePacks: freezeResource(casePacks), corpus: freezeResource(corpus) };
  const registry = new ProviderRegistry();
  const voicePolicy = assets.has('/voice/worker.js') ? " 'wasm-unsafe-eval'" : '';
  const workerPolicy = voicePolicy ? "; worker-src 'self'" : '';
  const sessions = new Map<string, Session>();
  const server = createServer((request, response) => {
    void handle(request, response).catch((error: unknown) => {
      if (response.destroyed || response.headersSent) return;
      json(response, error instanceof ClientError ? error.status : 400,
        { error: error instanceof ClientError ? error.message : 'The request could not be completed.' });
    });
  });
  const sweep = setInterval(expire, 60_000);
  sweep.unref();
  server.once('close', () => {
    clearInterval(sweep);
    for (const session of sessions.values()) stop(session);
    sessions.clear();
  });

  function expire() {
    const now = Date.now();
    for (const [key, session] of sessions) {
      if (now - session.touched > idleMs) { stop(session); sessions.delete(key); }
    }
  }

  function json(response: ServerResponse, status: number, value: unknown) {
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value));
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'microphone=(self), on-device-speech-recognition=(self)');
    response.setHeader('Content-Security-Policy',
      `default-src 'none'; script-src 'self'${voicePolicy}; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'${workerPolicy}`);
    const address = server.address();
    const host = address && typeof address !== 'string' ? `127.0.0.1:${address.port}` : '';
    if (!host || request.headers.host !== host) throw new ClientError(403, 'Use the exact local URL.');
    const path = request.url ?? '';
    if (request.method === 'GET') {
      const asset = assets.get(path);
      if (!asset) throw new ClientError(404, 'Not found.');
      response.writeHead(200, { 'Content-Type': asset.type }).end(asset.body);
      return;
    }
    if (request.method !== 'POST' || request.headers.origin !== `http://${host}`) {
      throw new ClientError(403, 'Only same-origin requests are accepted.');
    }
    if (!(path === '/api/speak' && synthesize) &&
      !['/api/start', '/api/begin', '/api/turn', '/api/resolve', '/api/end', '/api/reflect', '/api/discard'].includes(path)) {
      throw new ClientError(404, 'Not found.');
    }
    const body = await bodyOf(request);
    expire();
    if (path === '/api/start') {
      if (sessions.size >= 24) throw new ClientError(429, 'Local session limit reached.');
      const { scenario, ordinal } = body;
      if ((scenario !== 'S1' && scenario !== 'S2') || typeof ordinal !== 'number' || !Number.isInteger(ordinal)) {
        throw new ClientError(400, 'Choose a scenario and a case.');
      }
      const pack = casePacks.packs.filter(item => item.scenario === scenario)[ordinal - 1];
      if (!pack) throw new ClientError(400, 'Unknown case.');
      const simulator = new TextSimulator(dataset, registry.resolve('deterministic'));
      const snapshot = simulator.start(pack.id, text(body.seed, 256, true) || 'practice');
      const key = randomBytes(24).toString('base64url');
      sessions.set(key, { simulator, touched: Date.now() });
      json(response, 200, { key, snapshot });
      return;
    }
    const key = request.headers['x-session'];
    const session = typeof key === 'string' ? sessions.get(key) : undefined;
    if (path === '/api/speak' && synthesize) {
      const utterance = text(body.text, 1000);
      if (utterance.includes('\0') || (utterance !== speakerCheck && utterance !== session?.reply)) {
        throw new ClientError(403, 'Only the current local reply can be played.');
      }
      const playback = new AbortController();
      const cancel = () => playback.abort();
      session?.playback?.abort();
      if (session) session.playback = playback;
      response.once('close', cancel);
      try {
        const wav = await synthesize(utterance, playback.signal);
        playback.signal.throwIfAborted();
        if (!response.destroyed) {
          response.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': wav.length }).end(wav);
        }
      } catch {
        if (!response.destroyed) throw new ClientError(503, 'Local synthesis could not complete.');
      } finally {
        response.off('close', cancel);
        if (session?.playback === playback) delete session.playback;
      }
      return;
    }
    if (!session || typeof key !== 'string') throw new ClientError(404, 'Local session expired or was closed.');
    session.touched = Date.now();
    const { simulator } = session;
    switch (path) {
      case '/api/begin': {
        if (simulator.snapshot().state !== 'BRIEFING') throw new ClientError(409, 'The call has already started.');
        simulator.begin();
        const reply = { role: 'receptionist', text: 'Hello, reception speaking. How can I help you?' };
        session.reply = reply.text;
        json(response, 200, {
          snapshot: simulator.snapshot(),
          reply,
        });
        return;
      }
      case '/api/turn':
        session.playback?.abort();
        json(response, 200, { reading: await simulator.submit(text(body.text, 3000)) });
        return;
      case '/api/resolve': {
        const { choice } = body;
        if (choice !== 'confirm' && choice !== 'decline' && choice !== 'confirm-interview-response') {
          throw new ClientError(400, 'Invalid confirmation.');
        }
        const reply = await simulator.resolve(text(body.turnId, 80), choice);
        session.playback?.abort();
        if (reply) session.reply = reply.text;
        json(response, 200, { reply, snapshot: simulator.snapshot() });
        return;
      }
      case '/api/end':
        session.playback?.abort();
        simulator.finishCall();
        json(response, 200, { snapshot: simulator.snapshot() });
        return;
      case '/api/reflect':
        json(response, 200, { summary: simulator.reflect(text(body.note, 3000, true)) });
        return;
      case '/api/discard':
        stop(session);
        sessions.delete(key);
        json(response, 200, {});
    }
  }
  return server;
}
