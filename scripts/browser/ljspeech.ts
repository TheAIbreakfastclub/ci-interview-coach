// Private LJSpeech adapter. The caller supplies qualified local phonemization and inference.
type Voice = {
  audio: { sample_rate: number };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  phoneme_id_map: Readonly<Record<string, readonly number[]>>;
};

export function createLjspeech(
  voice: Voice,
  phonemize: (text: string, signal: AbortSignal) => Promise<string>,
  infer: (ids: BigInt64Array, scales: Float32Array, signal: AbortSignal) => Promise<Float32Array>,
) {
  if (voice.audio.sample_rate !== 22050) throw new Error('Unexpected LJSpeech sample rate.');
  const { noise_scale, length_scale, noise_w } = voice.inference;
  const scales = Float32Array.of(noise_scale, length_scale, noise_w);
  if (!scales.every(value => Number.isFinite(value) && value > 0)) throw new Error('Invalid LJSpeech configuration.');

  function idsFor(phone: string) {
    const ids = Object.hasOwn(voice.phoneme_id_map, phone) ? voice.phoneme_id_map[phone] : undefined;
    if (!ids?.length || !ids.every(id => Number.isSafeInteger(id) && id >= 0 && id < 256)) {
      throw new Error('Unsupported LJSpeech phoneme.');
    }
    return ids;
  }

  return async (text: string, signal: AbortSignal) => {
    signal.throwIfAborted();
    const input = text.trim();
    if (!input || input.length > 1000) throw new Error('Reply exceeds local synthesis limits.');
    const phones = await phonemize(input, signal);
    signal.throwIfAborted();
    if (!phones.trim() || phones.length > 2000) throw new Error('Invalid local phonemizer result.');
    const ids = [...idsFor('^')];
    const pad = idsFor('_');
    for (const phone of phones) {
      if (phone === '^' || phone === '_' || phone === '$') throw new Error('Unexpected LJSpeech marker.');
      ids.push(...idsFor(phone), ...pad);
    }
    ids.push(...idsFor('$'));
    const samples = await infer(BigInt64Array.from(ids, BigInt), scales.slice(), signal);
    signal.throwIfAborted();
    const sampleRate = voice.audio.sample_rate;
    if (!samples.length || samples.length > sampleRate * 60 ||
        !samples.every(Number.isFinite) || !samples.some(sample => sample !== 0)) {
      throw new Error('Invalid LJSpeech audio.');
    }
    return { samples, sampleRate };
  };
}

// Use a context already resumed by an explicit speaker gesture.
export function playLjspeech(context: AudioContext, synthesize: ReturnType<typeof createLjspeech>) {
  return async (text: string, signal: AbortSignal, onPlaying: () => void) => {
    if (context.state !== 'running') throw new Error('Enable local playback first.');
    const { samples, sampleRate } = await synthesize(text, signal);
    signal.throwIfAborted();
    if (context.state !== 'running') throw new Error('Local playback is unavailable.');
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.getChannelData(0).set(samples);
    const source = context.createBufferSource();
    source.buffer = buffer;
    await new Promise<void>((resolve, reject) => {
      function cleanup() {
        signal.removeEventListener('abort', abort);
        source.onended = null;
        source.disconnect();
      }
      function abort() {
        cleanup();
        try { source.stop(); } catch { /* Playback may have ended already. */ }
        reject(signal.reason);
      }
      source.onended = () => { cleanup(); resolve(); };
      signal.addEventListener('abort', abort, { once: true });
      try {
        source.connect(context.destination);
        source.start();
        onPlaying();
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  };
}
