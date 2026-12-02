import { browserSpeech } from './local-speech.js';
import type { LocalSpeechStatus } from './local-speech.js';

type Snapshot = {
  role: 'receptionist' | 'manager' | null;
  state: string;
  briefing: { company: { name: string; sector: string; country: string }; instruction: string } | null;
};
type Reading = { turnId: string; status: string; candidate?: string; field?: string; mayMarkInterviewResponse: boolean };
type Reply = { text: string; role: 'receptionist' | 'manager' };
type Observations = { studentTurns: number; replies: number; objectionsPresented: number;
  interviewQuestionsPresented: number; confirmed: unknown[]; inferred: number; uncertain: number; notObserved: number;
  achieved: { criterion: string }[]; missedAfterOpportunity: number };
function element<T extends HTMLElement>(id: string): T {
  const match = document.getElementById(id);
  if (!match) throw new Error('Missing interface control');
  return match as T;
}
const speech = browserSpeech();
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
  speech.cancelOutput();
}
function updateOutput() {
  const available = speech.voices().length > 0;
  play.disabled = !available || !reply;
  element('output-status').textContent = available ? 'Local English playback available.'
    : 'No local English voice available. Replies remain visible as text.';
}
function inputState(status: LocalSpeechStatus | 'listening') {
  const labels = {
    unsupported: 'This browser has no verified on-device recognition. Type your message.',
    'pack-unavailable': 'The local English speech pack is unavailable. Type your message.',
    'permission-denied': 'Microphone access was denied. Type your message.',
    ready: 'On-device English recognition available. Hold to speak, then review the transcript.',
    listening: 'Listening locally. Release to stop.',
    error: 'Local recognition could not complete. Type your message.',
  };
  element('input-status').textContent = labels[status];
  talk.disabled = status !== 'ready' && status !== 'listening';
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
  if (next) {
    reply = next;
    append(next.role === 'manager' ? 'Manager' : 'Receptionist', next.text);
  }
  render(snapshot);
  updateOutput();
  if (next) playReply(next);
  if (snapshot.role) message.focus();
  else element('note').focus();
}

function playReply(turn: Reply) {
  holding = false;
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
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(track => track.stop());
    status.textContent = await speech.inputStatus() === 'ready'
      ? 'Microphone accessible. On-device English recognition is available.'
      : 'Microphone accessible. On-device English recognition is unavailable.';
  } catch {
    status.textContent = 'Microphone access failed or was denied. You can practise by typing.';
  }
}));
element('check-speaker').addEventListener('click', () => {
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
  render((await post<{ snapshot: Snapshot }>('begin')).snapshot);
  element('input-status').textContent = 'Checking on-device recognition?';
  inputState(await speech.inputStatus());
  updateOutput();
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
    const achieved = document.createElement('p');
    if (summary.achieved.length) {
      achieved.textContent = 'Observed objectives: ' + summary.achieved.map(item => item.criterion.replaceAll('-', ' ')).join(', ') + '.';
      container.append(achieved);
    }
    container.append(tip);
    container.hidden = false;
    element('reflect-form').hidden = true;
    element('restart').focus();
  });
});
element('restart').addEventListener('click', () => run(async () => {
  stopMedia();
  if (key) await post('discard');
  key = null;
  pending = null;
  reply = null;
  message.value = '';
  element<HTMLTextAreaElement>('note').value = '';
  dialogue.replaceChildren();
  for (const id of ['briefing', 'call', 'review', 'confirmation', 'summary', 'restart']) element(id).hidden = true;
  element('reflect-form').hidden = false;
  element('setup').hidden = false;
  document.querySelector<HTMLButtonElement>('[data-scenario][aria-pressed="true"]')?.focus();
}));

function startTalk() {
  if (pending || busy || holding || talk.disabled || element('call').hidden) return;
  holding = true;
  void speech.start(text => { message.value = [message.value, text].filter(Boolean).join(' ').slice(0, 3000); }, inputState);
}
function releaseTalk() {
  if (!holding) return;
  holding = false;
  speech.release();
}
talk.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary) return;
  talk.setPointerCapture(event.pointerId);
  startTalk();
});
talk.addEventListener('pointerup', releaseTalk);
talk.addEventListener('lostpointercapture', releaseTalk);
talk.addEventListener('pointercancel', () => { holding = false; speech.cancelInput(); void speech.inputStatus().then(inputState); });
talk.addEventListener('keydown', event => {
  if (event.code === 'Space') { event.preventDefault(); if (!event.repeat) startTalk(); }
});
talk.addEventListener('keyup', event => { if (event.code === 'Space') { event.preventDefault(); releaseTalk(); } });
talk.addEventListener('blur', releaseTalk);
window.addEventListener('blur', releaseTalk);
play.addEventListener('click', () => {
  if (reply) {
    playReply(reply);
    if (!element('call').hidden) void speech.inputStatus().then(inputState);
  }
});
element('stop-audio').addEventListener('click', () => speech.cancelOutput());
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
