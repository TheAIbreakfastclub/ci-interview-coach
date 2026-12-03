import { browserSpeech, MoonshineCapture } from './local-speech.js';
import type { CaptureStatus } from './local-speech.js';

type Snapshot = {
  role: 'receptionist' | 'manager' | null;
  state: string;
  briefing: { company: { name: string; sector: string; country: string }; instruction: string } | null;
};
type Reading = { turnId: string; status: string; candidate?: string; field?: string; mayMarkInterviewResponse: boolean };
type Reply = { text: string; role: 'receptionist' | 'manager' };
type Observations = { studentTurns: number; replies: number; objectionsPresented: number;
  interviewQuestionsPresented: number; confirmed: unknown[]; inferred: number; uncertain: number; notObserved: number;
  missedAfterOpportunity: number;
  objectiveOutcomes: { criterion: string; status: 'achieved' | 'missed' | 'not-observed' }[];
  exercise: {
    kind: 'objection-presented' | 'interview-question-presented';
    prompt: string;
    priorAttempt: { text: string } | null;
  } | null;
};
function element<T extends HTMLElement>(id: string): T {
  const match = document.getElementById(id);
  if (!match) throw new Error('Missing interface control');
  return match as T;
}
const windowsTts = document.body.hasAttribute('data-windows-tts');
let audioContext: AudioContext | undefined;
const speech = browserSpeech(windowsTts ? playWindowsReply : undefined);
const moonshine = new MoonshineCapture();
let activeCapture: Pick<typeof speech, 'release'> = speech;
const inputCapability = async (): Promise<CaptureStatus> => moonshine.ready ? 'ready' : speech.inputStatus();
const scenario = element<HTMLSelectElement>('scenario');
const ordinal = element<HTMLSelectElement>('ordinal');
const message = element<HTMLTextAreaElement>('message');
const talk = element<HTMLButtonElement>('talk');
const play = element<HTMLButtonElement>('play');
const dialogue = element<HTMLOListElement>('dialogue');
let key: string | null = null;
let pending: Reading | null = null;
let reply: Reply | null = null;
let holding = false;
let busy = false;
let exercise: Observations['exercise'] = null;

function unlockPlayback() {
  if (!windowsTts || typeof AudioContext !== 'function') return;
  audioContext ??= new AudioContext();
  void audioContext.resume().catch(() => undefined);
}

async function playWindowsReply(text: string, signal: AbortSignal, onPlaying: () => void) {
  const context = audioContext;
  if (!context) throw new Error('Local playback is unavailable.');
  const response = await fetch('/api/speak', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Session': key } : {}) },
    body: JSON.stringify({ text }),
  });
  if (!response.ok || response.headers.get('Content-Type') !== 'audio/wav') throw new Error('Local synthesis failed.');
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  signal.throwIfAborted();
  if (context.state !== 'running') throw new Error('Enable local playback first.');
  const source = context.createBufferSource();
  source.buffer = buffer;
  await new Promise<void>((resolve, reject) => {
    function finish() {
      source.onended = null;
      source.disconnect();
      signal.removeEventListener('abort', stop);
    }
    function stop() {
      finish();
      source.stop();
      reject(signal.reason);
    }
    source.onended = () => { finish(); resolve(); };
    signal.addEventListener('abort', stop, { once: true });
    try {
      source.connect(context.destination);
      source.start();
    } catch (error) {
      finish();
      reject(error);
      return;
    }
    onPlaying();
  });
}

async function post<T>(action: string, value: Record<string, unknown> = {}, session = key): Promise<T> {
  const response = await fetch('/api/' + action, {
    method: 'POST', cache: 'no-store', headers: {
      'Content-Type': 'application/json', ...(session ? { 'X-Session': session } : {}),
    }, body: JSON.stringify(value),
  });
  const result = await response.json() as { error?: string } & T;
  if (!response.ok) throw new Error(result.error ?? 'Local request failed.');
  return result;
}

function run(task: () => Promise<void>) {
  if (busy) return;
  busy = true;
  element('error').textContent = '';
  void task().catch((error: unknown) => {
    element('error').textContent = error instanceof Error ? error.message : 'Local request failed.';
  }).finally(() => { busy = false; });
}
function stopMedia() {
  holding = false;
  speech.cancelInput();
  moonshine.cancel();
  speech.cancelOutput();
}
function updateOutput() {
  const available = speech.canPlay;
  play.disabled = !available || !reply;
  element('output-status').textContent = available ? 'Local English playback available.'
    : 'No local English voice available. Replies remain visible as text.';
}
function inputState(status: CaptureStatus) {
  const labels = {
    unsupported: 'This browser has no verified on-device recognition. Type your message.',
    'pack-unavailable': 'The local English speech pack is unavailable. Type your message.',
    'permission-denied': 'Microphone access was denied. Type your message.',
    ready: 'On-device English recognition available. Hold to speak, then review the transcript.',
    listening: 'Listening locally. Release to stop.',
    processing: 'Transcribing locally...',
    timeout: 'Local recognition timed out. Try again or type your message.',
    error: 'Local recognition could not complete. Try again or type your message.',
  };
  element('input-status').textContent = labels[status];
  if (status !== 'listening') holding = false;
  talk.disabled = status !== 'ready' && status !== 'listening' && status !== 'timeout' && status !== 'error';
  talk.setAttribute('aria-pressed', String(status === 'listening'));
}
function updateCases() {
  for (const card of document.querySelectorAll<HTMLButtonElement>('[data-scenario]')) {
    card.setAttribute('aria-pressed', String(card.dataset.scenario === scenario.value));
  }
  ordinal.replaceChildren(...Array.from({ length: scenario.value === 'S1' ? 4 : 6 }, (_, index) =>
    new Option('Case ' + (index + 1), String(index + 1))));
}
function append(label: string, text: string) {
  const line = document.createElement('li');
  const name = document.createElement('strong');
  name.textContent = label + ': ';
  line.append(name, document.createTextNode(text));
  dialogue.append(line);
  dialogue.scrollTop = dialogue.scrollHeight;
}
function render(snapshot: Snapshot) {
  element('setup').hidden = true;
  element('briefing').hidden = snapshot.state !== 'BRIEFING';
  element('call').hidden = snapshot.role === null && snapshot.state !== 'CLOSING';
  for (const id of ['turn-form', 'talk', 'input-status', 'end']) element(id).hidden = snapshot.role === null;
  element('review').hidden = snapshot.state !== 'CLOSING';
  element('restart').hidden = false;
  if (snapshot.briefing) {
    element('company').textContent = `${snapshot.briefing.company.name} · ${snapshot.briefing.company.sector} · ${snapshot.briefing.company.country}`;
    element('instruction').textContent = snapshot.briefing.instruction;
  }
  element('role').textContent = snapshot.role === null ? 'Call ended' :
    snapshot.role === 'manager' ? 'Manager on the line' : 'Receptionist on the line';
  if (!snapshot.role) stopMedia();
}

async function resolve(choice: string) {
  if (!pending) return;
  const { reply: next, snapshot } = await post<{ reply: Reply | null; snapshot: Snapshot }>(
    'resolve', { turnId: pending.turnId, choice });
  pending = null;
  element('confirmation').hidden = true;
  render(snapshot);
  if (next) presentReply(next);
  else updateOutput();
  if (snapshot.role) message.focus();
  else element('note').focus();
}

function presentReply(turn: Reply) {
  reply = turn;
  append(turn.role === 'manager' ? 'Manager' : 'Receptionist', turn.text);
  playReply(turn);
}

function playReply(turn: Reply) {
  holding = false;
  moonshine.cancel();
  updateOutput();
  speech.speak(turn.text, turn.role, state => {
    element('output-status').textContent = state === 'error'
      ? 'Local playback failed. The reply is in the transcript.'
      : state === 'playing' ? 'Playing the local English reply.' : 'Local playback finished.';
  });
}
for (const card of document.querySelectorAll<HTMLButtonElement>('[data-scenario]')) {
  card.addEventListener('click', () => {
    scenario.value = card.dataset.scenario ?? 'S1';
    updateCases();
  });
}
element('check-microphone').addEventListener('click', () => run(async () => {
  const status = element('mic-check-status');
  status.textContent = 'Checking microphone permission and local recognition?';
  if (speech.playbackActive) {
    status.textContent = 'Finish or stop playback before checking the microphone.';
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(track => track.stop());
    status.textContent = await inputCapability() === 'ready'
      ? 'Microphone accessible. On-device English recognition is available.'
      : 'Microphone accessible. On-device English recognition is unavailable.';
  } catch {
    status.textContent = 'Microphone access failed or was denied. You can practise by typing.';
  }
}));
element('enable-moonshine').addEventListener('click', () => run(async () => {
  const status = element('mic-check-status');
  status.textContent = 'Loading verified local recognition...';
  try { await moonshine.enable(); status.textContent = 'Local WASM recognition is ready.'; }
  catch { status.textContent = 'Local WASM recognition is unavailable. You can practise by typing.'; }
}));
element('check-speaker').addEventListener('click', () => {
  if (busy) return;
  unlockPlayback();
  moonshine.cancel();
  const status = element('speaker-check-status');
  status.textContent = 'Waiting for local playback?';
  if (!speech.speak('This is your speaker check.', 'receptionist', state => {
    status.textContent = state === 'error' ? 'Local playback failed.'
      : state === 'playing' ? 'Playing the speaker check.' : 'Test ended. Confirm that you heard it.';
  })) status.textContent = 'No working local English voice is available.';
});
scenario.addEventListener('change', updateCases);
updateCases();
element('setup-form').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const started = await post<{ key: string; snapshot: Snapshot }>('start', {
      scenario: scenario.value, ordinal: Number(ordinal.value), seed: element<HTMLInputElement>('seed').value,
    });
    key = started.key;
    render(started.snapshot);
    element('begin').focus();
  });
});
element('begin').addEventListener('click', () => run(async () => {
  unlockPlayback();
  const { snapshot, reply: greeting } = await post<{ snapshot: Snapshot; reply: Reply }>('begin');
  render(snapshot);
  presentReply(greeting);
  element('input-status').textContent = 'Checking on-device recognition?';
  inputState(await inputCapability());
  message.focus();
}));
element('turn-form').addEventListener('submit', event => {
  event.preventDefault();
  if (pending || !message.value.trim()) return;
  run(async () => {
    stopMedia();
    const text = message.value;
    const { reading } = await post<{ reading: Reading | null }>('turn', { text });
    if (!reading) return;
    append('You', text);
    message.value = '';
    pending = reading;
    if (reading.status === 'candidate' || reading.mayMarkInterviewResponse) {
      element('confirmation-text').textContent = reading.status === 'candidate'
        ? `Outside roleplay — Detected intent: ${reading.candidate?.replaceAll('-', ' ')}${reading.field ? ' (' + reading.field + ')' : ''}. Confirm?`
        : 'Outside roleplay — Mark this as your response to the current question?';
      element('confirmation').hidden = false;
      element('confirm').focus();
    } else await resolve('decline');
  });
});
element('confirm').addEventListener('click', () => run(() =>
  resolve(pending?.status === 'candidate' ? 'confirm' : 'confirm-interview-response')));
element('decline').addEventListener('click', () => run(() => resolve('decline')));
element('end').addEventListener('click', () => run(async () => {
  stopMedia();
  const response = await post<{ snapshot: Snapshot }>('end');
  pending = null;
  element('confirmation').hidden = true;
  render(response.snapshot);
  element('note').focus();
}));
element('reflect-form').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const note = element<HTMLTextAreaElement>('note');
    const { summary } = await post<{ summary: Observations }>('reflect', { note: note.value });
    note.value = '';
    const container = element('summary');
    container.textContent = `Turns: ${summary.studentTurns}. Replies: ${summary.replies}. Objections heard: ${summary.objectionsPresented}. Interview questions heard: ${summary.interviewQuestionsPresented}. Confirmed intents: ${summary.confirmed.length}. Inferred: ${summary.inferred}. Uncertain: ${summary.uncertain}. Unobserved criteria: ${summary.notObserved}.`;
    const tip = document.createElement('p');
    tip.textContent = summary.studentTurns === 0 ? 'Next time, open the call and explain why you are calling.'
      : summary.missedAfterOpportunity > 0 ? 'For your next attempt, review your briefing and note which objective you could have checked before hanging up.'
      : summary.uncertain > 0 ? 'Review any unclear turn in the transcript and try a shorter clarification in your next call.'
      : 'Choose one exchange from the transcript and practise expressing the same intention in different words.';
    const outcomes = document.createElement('ul');
    const labels = { achieved: 'Achieved', missed: 'Opportunity missed', 'not-observed': 'Not observed' };
    for (const item of summary.objectiveOutcomes) {
      const row = document.createElement('li');
      row.textContent = item.criterion.replaceAll('-', ' ') + ' (' + labels[item.status] + ')';
      outcomes.append(row);
    }
    if (outcomes.childElementCount) container.append(outcomes);
    exercise = summary.exercise;
    if (exercise) {
      element('practice-prompt').textContent = exercise.prompt;
      element('practice-tip').textContent = exercise.kind === 'objection-presented'
        ? 'Acknowledge the objection and suggest a professional next step if one is appropriate.'
        : 'Answer the question directly. Use a short example from your own experience if it helps.';
      element('remediation').hidden = false;
    }
    container.append(tip);
    container.hidden = false;
    element('reflect-form').hidden = true;
    element(exercise ? 'practice-reply' : 'restart').focus();
  });
});
element('practice-form').addEventListener('submit', event => {
  event.preventDefault();
  const revised = element<HTMLTextAreaElement>('practice-reply').value.trim();
  if (!exercise || !revised) return;
  const output = element('practice-comparison');
  const first = document.createElement('p');
  first.textContent = 'During the call: ' + (exercise.priorAttempt?.text ?? 'No reply was recorded.');
  const second = document.createElement('p');
  second.textContent = 'Your revision: ' + revised;
  output.replaceChildren(first, second);
  output.hidden = false;
});
element('restart').addEventListener('click', () => run(async () => {
  stopMedia();
  if (key) await post('discard');
  key = null;
  pending = null;
  reply = null;
  exercise = null;
  element('remediation').hidden = true;
  element('practice-comparison').hidden = true;
  element('practice-comparison').replaceChildren();
  element('practice-prompt').textContent = '';
  element('practice-tip').textContent = '';
  element<HTMLTextAreaElement>('practice-reply').value = '';
  message.value = '';
  element<HTMLTextAreaElement>('note').value = '';
  dialogue.replaceChildren();
  for (const id of ['briefing', 'call', 'review', 'confirmation', 'summary', 'restart']) element(id).hidden = true;
  element('reflect-form').hidden = false;
  element('setup').hidden = false;
  document.querySelector<HTMLButtonElement>('[data-scenario][aria-pressed="true"]')?.focus();
}));

function startTalk() {
  if (speech.playbackActive) {
    element('input-status').textContent = 'Finish or stop playback before speaking.';
    return;
  }
  if (pending || busy || holding || talk.disabled || element('call').hidden) return;
  holding = true;
  const capture = moonshine.ready ? moonshine : speech;
  activeCapture = capture;
  void capture.start(text => { message.value = [message.value, text].filter(Boolean).join(' ').slice(0, 3000); }, inputState);
}
function releaseTalk() {
  if (!holding) return;
  holding = false;
  activeCapture.release();
}
talk.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary) return;
  talk.setPointerCapture(event.pointerId);
  startTalk();
});
talk.addEventListener('pointerup', releaseTalk);
talk.addEventListener('lostpointercapture', releaseTalk);
talk.addEventListener('pointercancel', () => { stopMedia(); void inputCapability().then(inputState); });
talk.addEventListener('keydown', event => {
  if (event.code === 'Space') { event.preventDefault(); if (!event.repeat) startTalk(); }
});
talk.addEventListener('keyup', event => { if (event.code === 'Space') { event.preventDefault(); releaseTalk(); } });
talk.addEventListener('blur', releaseTalk);
window.addEventListener('blur', () => {
  if (element('call').hidden) return;
  stopMedia();
  void inputCapability().then(inputState);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMedia();
  else if (!element('call').hidden) void inputCapability().then(inputState);
});
play.addEventListener('click', () => {
  if (reply) {
    unlockPlayback();
    playReply(reply);
    if (!element('call').hidden) void inputCapability().then(inputState);
  }
});
element('stop-audio').addEventListener('click', () => {
  speech.cancelOutput();
  updateOutput();
  if (!element('call').hidden) void inputCapability().then(inputState);
});
window.speechSynthesis?.addEventListener('voiceschanged', updateOutput);
window.addEventListener('pagehide', () => {
  stopMedia();
  if (key) {
    void fetch('/api/discard', {
      method: 'POST', cache: 'no-store', keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-Session': key }, body: '{}',
    }).catch(() => undefined);
  }
});
