export type LocalSpeechStatus = 'unsupported' | 'pack-unavailable' | 'permission-denied' | 'ready' | 'timeout' | 'error';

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
type PlaybackState = 'playing' | 'ended' | 'error';
type LocalPlayback = (text: string, signal: AbortSignal, onPlaying: () => void) => Promise<void>;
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
  captureTimeoutMs?: number;
  finalizeTimeoutMs?: number;
  localPlayback?: LocalPlayback;
};

const language = 'en-US';
export class LocalSpeech {
  #generation = 0;
  #recognition: LocalRecognition | null = null;
  #stopping = false;
  #inputTimer: ReturnType<typeof setTimeout> | undefined;
  #onTimeout: (() => void) | undefined;
  #outputGeneration = 0;
  #playbackActive = false;
  #playbackController: AbortController | undefined;

  get playbackActive() { return this.#playbackActive; }
  get canPlay() { return Boolean(this.environment.localPlayback || this.voices().length); }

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
    if (this.#playbackActive) return;
    this.cancelInput();
    const generation = this.#generation;
    const expire = () => {
      if (generation !== this.#generation) return;
      this.cancelInput();
      onState('timeout');
    };
    this.#onTimeout = expire;
    this.#inputTimer = setTimeout(expire, this.environment.captureTimeoutMs ?? 30_000);
    const status = await this.inputStatus();
    if (generation !== this.#generation) return;
    if (status !== 'ready' || !this.environment.recognition) {
      this.cancelInput();
      onState(status);
      return;
    }
    try {
      const session = new this.environment.recognition();
      session.processLocally = true;
      if (session.processLocally !== true) {
        this.cancelInput();
        onState('unsupported');
        return;
      }
      session.lang = language;
      session.interimResults = false;
      session.continuous = false;
      this.#recognition = session;
      const delivered = new Set<number>();
      session.onresult = event => {
        if (generation !== this.#generation) return;
        const fragments: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index++) {
          const result = event.results[index];
          if (!result?.isFinal || delivered.has(index)) continue;
          delivered.add(index);
          const fragment = result[0].transcript.trim();
          if (fragment) fragments.push(fragment);
        }
        if (fragments.length) onText(fragments.join(' '));
      };
      session.onerror = event => {
        if (generation !== this.#generation) return;
        this.finishInput();
        onState(event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'permission-denied' : 'error');
      };
      session.onend = () => {
        if (generation !== this.#generation) return;
        this.finishInput();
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
    if (!this.#recognition) { this.finishInput(); return; }
    if (this.#stopping) return;
    this.#stopping = true;
    const expire = this.#onTimeout;
    clearTimeout(this.#inputTimer);
    if (expire) this.#inputTimer = setTimeout(expire, this.environment.finalizeTimeoutMs ?? 5_000);
    try { this.#recognition.stop(); } catch { expire?.(); }
  }

  private finishInput() {
    this.#generation++;
    clearTimeout(this.#inputTimer);
    this.#inputTimer = undefined;
    this.#onTimeout = undefined;
    this.#recognition = null;
    this.#stopping = false;
  }

  cancelInput() {
    const active = this.#recognition;
    this.finishInput();
    try { active?.abort(); } catch { /* The browser may already have ended capture. */ }
  }

  voices() {
    if (!this.environment.utterance) return [];
    return this.environment.synthesizer?.getVoices()
      .filter(voice => voice.localService === true && /^en(?:-|$)/i.test(voice.lang)) ?? [];
  }

  speak(text: string, role: 'receptionist' | 'manager', onPlayback?: (state: PlaybackState) => void) {
    const { synthesizer, utterance, localPlayback } = this.environment;
    const voices = this.voices();
    const voice = (role === 'manager' ? voices[1] : undefined) ?? voices[0];
    if (!localPlayback && (!voice || !synthesizer || !utterance)) return false;
    this.cancelInput();
    this.cancelOutput();
    const generation = this.#outputGeneration;
    this.#playbackActive = true;
    const notify = (state: PlaybackState) => {
      if (generation !== this.#outputGeneration || !this.#playbackActive) return;
      if (state !== 'playing') {
        this.#playbackActive = false;
        this.#playbackController = undefined;
      }
      onPlayback?.(state);
    };
    if (localPlayback) {
      const controller = new AbortController();
      this.#playbackController = controller;
      void Promise.resolve().then(() => {
        controller.signal.throwIfAborted();
        return localPlayback(text, controller.signal, () => notify('playing'));
      }).then(() => notify('ended'), () => notify('error'));
      return true;
    }
    if (!voice || !synthesizer || !utterance) return false;
    const item = new utterance(text);
    item.voice = voice;
    item.lang = voice.lang;
    item.onstart = () => notify('playing');
    item.onend = () => notify('ended');
    item.onerror = event => {
      if (event.error === 'canceled' || event.error === 'interrupted') notify('ended');
      else notify('error');
    };
    try { synthesizer.speak(item); return true; } catch { notify('error'); return false; }
  }

  cancelOutput() {
    this.#outputGeneration++;
    this.#playbackActive = false;
    this.#playbackController?.abort();
    this.#playbackController = undefined;
    this.environment.synthesizer?.cancel();
  }
}

export function browserSpeech(localPlayback?: LocalPlayback) {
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
    ...(localPlayback ? { localPlayback } : {}),
    ...(typeof SpeechSynthesisUtterance !== 'undefined' ? { utterance: SpeechSynthesisUtterance } : {}),
  });
}

export type CaptureStatus = LocalSpeechStatus | 'listening' | 'processing';

export class MoonshineCapture {
  #worker: Worker | null = null;
  #ready = false;
  #generation = 0;
  #recorder: MediaRecorder | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #callId = 0;
  #operation: AbortController | undefined;

  get ready() { return this.#ready; }

  async enable() {
    if (this.#ready) return;
    if (!window.isSecureContext || !navigator.mediaDevices || typeof MediaRecorder !== 'function') {
      throw new Error('Local audio capture is unavailable.');
    }
    await this.request();
    this.#ready = true;
  }

  private request(pcm?: Float32Array<ArrayBuffer>, signal?: AbortSignal): Promise<string> {
    const worker = this.#worker ??= new Worker('/voice/worker.js', { type: 'module' });
    const id = ++this.#callId;
    return new Promise((resolve, reject) => {
      const clear = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', message);
        worker.removeEventListener('error', fail);
        signal?.removeEventListener('abort', fail);
      };
      const fail = () => {
        clear();
        worker.terminate();
        if (worker === this.#worker) { this.#worker = null; this.#ready = false; }
        reject(new Error('Local recognition failed or was interrupted. Re-enable it to retry.'));
      };
      const message = (event: MessageEvent<{ id: number; ready?: boolean; text?: string; error?: string }>) => {
        if (event.data.id !== id) return;
        if (event.data.error) { fail(); return; }
        clear();
        resolve(event.data.text ?? '');
      };
      const timer = setTimeout(fail, 45_000);
      worker.addEventListener('message', message);
      worker.addEventListener('error', fail);
      signal?.addEventListener('abort', fail, { once: true });
      if (signal?.aborted) { fail(); return; }
      worker.postMessage({ id, pcm }, pcm ? [pcm.buffer] : []);
    });
  }

  async start(onText: (text: string) => void, onState: (state: CaptureStatus) => void) {
    this.cancel();
    const generation = this.#generation;
    if (!this.#ready) { onState('unsupported'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: {
        channelCount: 1, echoCancellation: true, noiseSuppression: true,
      } });
      if (generation !== this.#generation) { stream.getTracks().forEach(track => track.stop()); return; }
      let recorder: MediaRecorder;
      try { recorder = new MediaRecorder(stream); }
      catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
      this.#recorder = recorder;
      const parts: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size && generation === this.#generation) parts.push(event.data); };
      recorder.onerror = () => { if (generation === this.#generation) { this.cancel(); onState('error'); } };
      recorder.onstop = async () => {
        recorder.onstop = null;
        stream.getTracks().forEach(track => track.stop());
        if (generation !== this.#generation) return;
        this.#recorder = undefined;
        clearTimeout(this.#timer);
        if (!parts.length) { onState('ready'); return; }
        onState('processing');
        const controller = new AbortController();
        this.#operation = controller;
        try {
          const decoder = new AudioContext();
          let decoded: AudioBuffer;
          try { decoded = await decoder.decodeAudioData(await new Blob(parts).arrayBuffer()); }
          finally { await decoder.close(); }
          if (controller.signal.aborted) return;
          const frames = Math.min(480000, Math.floor(decoded.duration * 16000));
          if (frames >= 3200) {
            const offline = new OfflineAudioContext(1, frames, 16000);
            const source = offline.createBufferSource();
            source.buffer = decoded;
            source.connect(offline.destination);
            source.start();
            const rendered = await offline.startRendering();
            if (controller.signal.aborted) return;
            const pcm = Float32Array.from(rendered.getChannelData(0));
            const text = await this.request(pcm, controller.signal);
            if (text && generation === this.#generation) onText(text);
          }
          if (generation === this.#generation) onState('ready');
        } catch { if (generation === this.#generation) onState('error'); }
        finally { if (this.#operation === controller) this.#operation = undefined; }
      };
      recorder.start();
      this.#timer = setTimeout(() => this.release(), 30_000);
      onState('listening');
    } catch (error) {
      if (generation === this.#generation) {
        this.cancel();
        onState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'permission-denied' : 'error');
      }
    }
  }

  release() {
    if (this.#recorder?.state === 'recording') {
      this.#recorder.stop();
      this.#recorder.stream.getTracks().forEach(track => track.stop());
    } else if (!this.#recorder && !this.#operation) this.#generation++;
  }

  cancel() {
    this.#generation++;
    clearTimeout(this.#timer);
    this.#operation?.abort();
    const recorder = this.#recorder;
    this.#recorder = undefined;
    if (recorder?.state === 'recording') recorder.stop();
    recorder?.stream.getTracks().forEach(track => track.stop());
  }
}
