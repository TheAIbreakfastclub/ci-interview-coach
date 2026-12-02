export type LocalSpeechStatus = 'unsupported' | 'pack-unavailable' | 'permission-denied' | 'ready' | 'error';

export type LocalRecognition = {
  processLocally: boolean;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionConstructor = {
  new(): LocalRecognition;
  available?: (options: { langs: string[]; processLocally: true }) => Promise<string>;
};
export type SpeechEnvironment = {
  secure: boolean;
  microphoneApi: boolean;
  recognition?: RecognitionConstructor;
  microphonePermission?: () => Promise<PermissionState>;
  synthesizer?: Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel'>;
  utterance?: typeof SpeechSynthesisUtterance;
};

const language = 'en-US';
export class LocalSpeech {
  #generation = 0;
  #recognition: LocalRecognition | null = null;
  #stopping = false;

  constructor(private readonly environment: SpeechEnvironment) {}

  async inputStatus(): Promise<LocalSpeechStatus> {
    const { secure, microphoneApi, recognition, microphonePermission } = this.environment;
    if (!secure || !microphoneApi || typeof recognition?.available !== 'function') return 'unsupported';
    try {
      if (!('processLocally' in new recognition())) return 'unsupported';
      if (await microphonePermission?.().catch(() => undefined) === 'denied') return 'permission-denied';
      return await recognition.available({ langs: [language], processLocally: true }) === 'available'
        ? 'ready' : 'pack-unavailable';
    } catch {
      return 'unsupported';
    }
  }

  async start(onText: (text: string) => void, onState: (status: LocalSpeechStatus | 'listening') => void) {
    this.cancelInput();
    this.cancelOutput();
    const generation = this.#generation;
    const status = await this.inputStatus();
    if (generation !== this.#generation) return;
    if (status !== 'ready' || !this.environment.recognition) { onState(status); return; }
    try {
      const session = new this.environment.recognition();
      session.processLocally = true;
      if (session.processLocally !== true) { onState('unsupported'); return; }
      session.lang = language;
      session.interimResults = false;
      session.continuous = false;
      this.#recognition = session;
      session.onresult = event => {
        if (generation !== this.#generation) return;
        const text = Array.from(event.results).slice(event.resultIndex)
          .filter(result => result.isFinal).map(result => result[0].transcript.trim()).filter(Boolean).join(' ');
        if (text) onText(text);
      };
      session.onerror = event => {
        if (generation !== this.#generation) return;
        this.#generation++;
        this.#recognition = null;
        this.#stopping = false;
        onState(event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'permission-denied' : 'error');
      };
      session.onend = () => {
        if (generation !== this.#generation) return;
        this.#generation++;
        this.#recognition = null;
        this.#stopping = false;
        onState('ready');
      };
      session.start();
      if (generation === this.#generation) onState('listening');
    } catch {
      this.cancelInput();
      onState('error');
    }
  }

  release() {
    if (!this.#recognition) { this.#generation++; return; }
    if (this.#stopping) return;
    this.#stopping = true;
    try { this.#recognition.stop(); } catch { this.cancelInput(); }
  }

  cancelInput() {
    this.#generation++;
    const active = this.#recognition;
    this.#recognition = null;
    this.#stopping = false;
    try { active?.abort(); } catch { /* The browser may already have ended capture. */ }
  }

  voices() {
    if (!this.environment.utterance) return [];
    return this.environment.synthesizer?.getVoices()
      .filter(voice => voice.localService === true && /^en(?:-|$)/i.test(voice.lang)) ?? [];
  }

  speak(text: string, role: 'receptionist' | 'manager', onPlayback?: (state: 'playing' | 'ended' | 'error') => void) {
    const { synthesizer, utterance } = this.environment;
    const voices = this.voices();
    const voice = (role === 'manager' ? voices[1] : undefined) ?? voices[0];
    if (!voice || !synthesizer || !utterance) return false;
    this.cancelInput();
    this.cancelOutput();
    const item = new utterance(text);
    item.voice = voice;
    item.lang = voice.lang;
    item.onstart = () => onPlayback?.('playing');
    item.onend = () => onPlayback?.('ended');
    item.onerror = event => {
      if (event.error !== 'canceled' && event.error !== 'interrupted') onPlayback?.('error');
    };
    try { synthesizer.speak(item); return true; } catch { onPlayback?.('error'); return false; }
  }

  cancelOutput() { this.environment.synthesizer?.cancel(); }
}

export function browserSpeech() {
  const exposed = window as Window & {
    SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor;
  };
  const recognition = exposed.SpeechRecognition ?? exposed.webkitSpeechRecognition;
  return new LocalSpeech({
    secure: window.isSecureContext,
    microphoneApi: typeof navigator.mediaDevices?.getUserMedia === 'function',
    ...(recognition ? { recognition } : {}),
    ...(navigator.permissions ? {
      microphonePermission: async () => (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state,
    } : {}),
    ...(window.speechSynthesis ? { synthesizer: window.speechSynthesis } : {}),
    ...(typeof SpeechSynthesisUtterance !== 'undefined' ? { utterance: SpeechSynthesisUtterance } : {}),
  });
}
