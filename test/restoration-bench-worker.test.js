import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ROOMS, RATE, WINDOW_SECONDS, exportWave } from '../src/restoration-bench-model.js';
import { prepareRestoration, processRestoration, restorationWorkerHandler } from '../src/restoration-bench-worker.js';
import { restorationWorkerClient } from '../src/restoration-bench-worker-client.js';

const bytesFor = async (room) => {
  const bytes = await readFile(new URL('..' + room.asset, import.meta.url));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};
const precise = (room) => ({
  frequency: room.hum, intensity: 'balanced', patch: 'precise', lowpass: false,
  windows: room.clicks.map(({ time }) => Math.floor(time * RATE / (RATE * WINDOW_SECONDS))),
});

test('Restoration worker returns identical grading/plots/PCM and transfers only owned buffers', async () => {
  let reply;
  const handle = restorationWorkerHandler((message, transfer = []) => {
    reply = structuredClone(message, { transfer });
    assert.ok(transfer.every((buffer) => buffer.byteLength === 0));
  });
  let request = 0;
  for (const [i, room] of Object.values(ROOMS).entries()) {
    const tags = { generation: i + 1, roomId: room.id };
    const pcm = await bytesFor(room);
    const reference = prepareRestoration(room, pcm);
    handle({ type: 'load', ...tags, request: ++request, bytes: pcm });
    assert.equal(reply.type, 'loaded');
    assert.deepEqual(reply.data, reference);
    assert.equal(pcm.byteLength, 720044);
    const playback = reply.data;
    for (const options of [precise(room), { ...precise(room), frequency: 0, patch: 'wide', lowpass: true }]) {
      const expected = processRestoration(room, reference.clean, reference.raw, options);
      handle({ type: 'process', ...tags, request: ++request, options });
      assert.equal(reply.type, 'processed');
      assert.equal(reply.generation, i + 1);
      assert.equal(reply.request, request);
      assert.deepEqual(reply.data, expected);
      assert.deepEqual(exportWave(reply.data.wet), exportWave(expected.wet));
    }
    assert.deepEqual(playback, reference);
  }
});

test('Restoration worker rejects wrong room/generation, duplicate requests and unbounded settings', async () => {
  let reply;
  const handle = restorationWorkerHandler((message) => { reply = message; });
  const room = ROOMS.guided, options = precise(room), tags = { generation: 2, roomId: room.id };
  const bytes = await bytesFor(room);
  handle({ type: 'load', ...tags, request: 4, bytes });
  assert.equal(reply.type, 'loaded');
  const process = (generation, request, roomId, opts, expected) => {
    handle({ type: 'process', generation, request, roomId, options: opts });
    assert.deepEqual(reply, { type: 'failure', generation, request, roomId, code: expected });
  };
  process(1, 5, room.id, options, 'stale');
  process(3, 5, room.id, options, 'stale');
  process(2, 5, ROOMS.transfer.id, options, 'stale');
  process(2, 4, room.id, options, 'stale');
  process(2, 5, room.id, { ...options, windows: Array(16).fill(0) }, 'invalid');
  process(2, 6, room.id, { ...options, windows: Array(1) }, 'invalid');
  process(2, 7, room.id, { ...options, frequency: 58 }, 'invalid');
  handle({ type: 'load', ...tags, generation: 3, request: 8, bytes: new ArrayBuffer(1) });
  assert.equal(reply.code, 'prepare');
  process(2, 9, room.id, options, 'stale');
  process(3, 9, room.id, options, 'stale');
});

class MockWorker extends EventTarget {
  sent = [];
  terminated = false;
  terminate() { this.terminated = true; }
  postMessage(message, transfer) { this.sent.push(structuredClone(message, { transfer })); }
  respond({ generation, request, roomId }, type, data) {
    this.dispatchEvent(new MessageEvent('message', { data: { generation, request, roomId, type, data } }));
  }
}

test('Restoration client cancels promises immediately, ignores mismatched replies and only sends the newest queued job', async () => {
  const workers = [];
  const client = restorationWorkerClient(() => {
    const worker = new MockWorker(); workers.push(worker); return worker;
  });
  try {
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    const tags = { generation: 1, roomId: ROOMS.guided.id };
    const ready = client.load({ ...tags, request: 1, bytes });
    const [worker] = workers;
    assert.equal(bytes.byteLength, 3);
    worker.respond(worker.sent[0], 'loaded', 'ready');
    assert.equal(await ready, 'ready');
    const options = precise(ROOMS.guided);
    const first = client.process({ ...tags, request: 2, options });
    const firstCancelled = assert.rejects(first, { name: 'AbortError' });
    const second = client.process({ ...tags, request: 3, options });
    const secondCancelled = assert.rejects(second, { name: 'AbortError' });
    const newest = client.process({ ...tags, request: 4, options });
    const snapshot = options.windows.slice();
    options.windows.length = 0;
    await Promise.all([firstCancelled, secondCancelled]);
    assert.deepEqual(worker.sent.map((m) => m.request), [1, 2]);
    worker.respond({ ...worker.sent[1], generation: 2 }, 'processed', 'wrong generation');
    assert.deepEqual(worker.sent.map((m) => m.request), [1, 2]);
    worker.respond(worker.sent[1], 'processed', 'cancelled result');
    assert.deepEqual(worker.sent.map((m) => m.request), [1, 2, 4]);
    assert.deepEqual(worker.sent[2].options.windows, snapshot);
    worker.respond(worker.sent[2], 'processed', 'latest result');
    assert.equal(await newest, 'latest result');
    const stale = client.process({ ...tags, request: 5, options });
    const staleCancelled = assert.rejects(stale, { name: 'AbortError' });
    const changed = client.load({ generation: 2, request: 6, roomId: ROOMS.transfer.id, bytes });
    await staleCancelled;
    assert.equal(worker.terminated, true);
    worker.respond(worker.sent[3], 'processed', 'previous room result');
    workers[1].respond(workers[1].sent[0], 'loaded', 'new room');
    assert.equal(await changed, 'new room');
  } finally { client.reset(); }
});

test('Restoration client exposes unavailable-worker error for synchronous fallback', async () => {
  const client = restorationWorkerClient(() => { throw new Error('Module Worker disabled'); });
  const tags = { generation: 1, roomId: ROOMS.guided.id };
  await assert.rejects(client.load({ ...tags, request: 1, bytes: new ArrayBuffer(1) }), /Module Worker disabled/);
  await assert.rejects(client.process({ ...tags, request: 2, options: precise(ROOMS.guided) }), /Module Worker disabled/);
});
