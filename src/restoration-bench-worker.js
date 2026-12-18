import { ROOMS, WINDOWS, decodePCM16, distort, evaluateRestoration, outline, restore, spectrum, spot } from './restoration-bench-model.js';

// Also shared with the synchronous fallback; DSP and grading have one implementation.
export function prepareRestoration(room, bytes) {
  const { channels: clean } = decodePCM16(bytes);
  const raw = distort(clean, room);
  return {
    clean, raw, rawWave: outline(raw), rawSpectrum: spectrum(raw),
    peaks: Array.from({ length: WINDOWS }, (_, i) => spot(raw, i).peak),
  };
}

export function processRestoration(room, clean, raw, options) {
  const { audio: wet, patched } = restore(raw, options);
  return {
    wet, patched, stats: evaluateRestoration(room, clean, raw, wet),
    wetWave: outline(wet), wetSpectrum: spectrum(wet),
  };
}

function validOptions(options) {
  return !!options
    && [0, 50, 60].includes(options.frequency)
    && ['balanced', 'veryNarrow', 'broad'].includes(options.intensity)
    && ['precise', 'medium', 'wide'].includes(options.patch)
    && typeof options.lowpass === 'boolean'
    && Array.isArray(options.windows)
    && options.windows.length <= WINDOWS
    && [...options.windows].every((i) => Number.isInteger(i) && i >= 0 && i < WINDOWS);
}

const isTag = (value) => Number.isSafeInteger(value) && value > 0;

export function restorationWorkerHandler(send) {
  let highestGeneration = 0, highestRequest = 0, loaded = null;
  return (message) => {
    const { type, generation, request, roomId, bytes, options } = message ?? {};
    if (!isTag(generation) || !isTag(request)) return;
    const tags = { generation, request, roomId };
    const fail = (code) => send({ type: 'failure', ...tags, code });
    if (typeof roomId !== 'string' || !Object.hasOwn(ROOMS, roomId)) return fail('invalid');
    if (request <= highestRequest) return fail('stale');
    if (type === 'load') {
      if (generation <= highestGeneration) return fail('stale');
      highestGeneration = generation;
      highestRequest = request;
      loaded = null;
      if (!(bytes instanceof ArrayBuffer)) return fail('invalid');
      let prepared;
      try { prepared = prepareRestoration(ROOMS[roomId], bytes); }
      catch { return fail('prepare'); }
      const { clean, raw, ...plots } = prepared;
      loaded = { roomId, clean, raw };
      // Keep private grading inputs in this worker. Only copies become playback buffers.
      const playback = { clean: clean.map((channel) => channel.slice()), raw: raw.map((channel) => channel.slice()) };
      send({ type: 'loaded', ...tags, data: { ...plots, ...playback } },
        [...playback.clean, ...playback.raw].map((channel) => channel.buffer));
      return;
    }
    if (type !== 'process') return fail('invalid');
    if (generation !== highestGeneration || !loaded || loaded.roomId !== roomId) return fail('stale');
    highestRequest = request;
    if (!validOptions(options)) return fail('invalid');
    let data;
    try { data = processRestoration(ROOMS[roomId], loaded.clean, loaded.raw, options); }
    catch { return fail('process'); }
    // Wet output is no longer used by the worker once sent.
    send({ type: 'processed', ...tags, data }, data.wet.map((channel) => channel.buffer));
  };
}

if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope
    && typeof globalThis.postMessage === 'function') {
  const handle = restorationWorkerHandler((message, transfer) => globalThis.postMessage(message, transfer ?? []));
  globalThis.addEventListener('message', (event) => handle(event.data));
}
