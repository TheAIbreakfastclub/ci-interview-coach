import * as ort from '/voice/ort.wasm.min.mjs';

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = {
  mjs: new URL('/voice/ort-wasm-simd-threaded.mjs', self.location).href,
  wasm: new URL('/voice/ort-wasm-simd-threaded.wasm', self.location).href,
};

let models;
async function asset(name) {
  const result = await fetch('/voice/' + name);
  if (!result.ok) throw new Error('Voice asset unavailable');
  return result;
}
async function load() {
  const tokenizer = await (await asset('tokenizer.json')).json();
  const tokens = new Map(Object.entries(tokenizer.model.vocab).map(([text, id]) => [id, text]));
  const options = { executionProviders: ['wasm'] };
  const encoder = await ort.InferenceSession.create(await (await asset('encoder_model_quantized.onnx')).arrayBuffer(), options);
  try {
    const decoder = await ort.InferenceSession.create(await (await asset('decoder_model_merged_quantized.onnx')).arrayBuffer(), options);
    return { encoder, decoder, tokens };
  } catch (error) {
    await encoder.release();
    throw error;
  }
}

function decode(ids, tokens) {
  let text = '';
  let bytes = [];
  for (const id of ids) {
    const piece = tokens.get(id) ?? '';
    const match = /^<0x([A-Fa-f0-9]{2})>$/.exec(piece);
    if (match) { bytes.push(Number.parseInt(match[1], 16)); continue; }
    if (bytes.length) { text += new TextDecoder().decode(Uint8Array.from(bytes)); bytes = []; }
    if (id > 2 && !piece.startsWith('<<ST_')) text += piece.replaceAll('\u2581', ' ');
  }
  if (bytes.length) text += new TextDecoder().decode(Uint8Array.from(bytes));
  return text.trim();
}

async function transcribe(pcm) {
  const { encoder, decoder, tokens } = await models;
  const input = new ort.Tensor('float32', pcm, [1, pcm.length]);
  const encoded = await encoder.run({ [encoder.inputNames[0]]: input });
  const hidden = encoded.last_hidden_state;
  const empty = new ort.Tensor('float32', new Float32Array(), [1, 8, 0, 36]);
  const branch = new ort.Tensor('bool', [false], [1]);
  const feeds = { encoder_hidden_states: hidden, use_cache_branch: branch };
  for (const name of decoder.inputNames) if (name.startsWith('past_key_values.')) feeds[name] = empty;
  const ids = [1];
  try {
    const limit = Math.min(96, 12 + Math.ceil(pcm.length / 16000) * 8);
    while (ids.length < limit) {
      const current = new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]);
      let logits;
      try {
        ({ logits } = await decoder.run({ ...feeds, input_ids: current }, ['logits']));
        const width = logits.dims.at(-1);
        const offset = logits.data.length - width;
        let best = 0;
        for (let i = 1; i < width; i++) if (logits.data[offset + i] > logits.data[offset + best]) best = i;
        if (best === 2) break;
        ids.push(best);
      } finally { logits?.dispose(); current.dispose(); }
    }
    return decode(ids.slice(1), tokens);
  } finally { input.dispose(); hidden.dispose(); empty.dispose(); branch.dispose(); }
}

self.onmessage = async ({ data }) => {
  const { id, pcm } = data;
  try {
    models ??= load();
    if (pcm instanceof Float32Array && pcm.length >= 3200 && pcm.length <= 480000) {
      self.postMessage({ id, text: await transcribe(pcm) });
    } else {
      await models;
      self.postMessage({ id, ready: true });
    }
  } catch {
    self.postMessage({ id, error: 'Local WASM recognition could not complete.' });
  }
};

