// One dedicated worker per room. Keep at most one sent and one queued DSP job.
const createModuleWorker = () => new Worker(new URL('./restoration-bench-worker.js', import.meta.url), { type: 'module' });
const cancelled = () => new DOMException('Restoration request superseded', 'AbortError');

export function restorationWorkerClient(createWorker = createModuleWorker) {
  let worker = null, loading = null, active = null, queued = null, timer, unavailable = null;
  let lastGeneration = 0, lastRequest = 0;
  const settle = (job, error, data) => {
    if (!job || job.done) return;
    job.done = true;
    if (error) job.reject(error); else job.resolve(data);
  };
  const same = (a, b) => b && a.generation === b.generation && a.request === b.request && a.roomId === b.roomId;
  const validTag = (value) => Number.isSafeInteger(value) && value > 0;

  function reset(reason = cancelled()) {
    worker?.terminate();
    worker = null; loading = null;
    clearTimeout(timer);
    settle(active, reason); settle(queued, reason);
    active = queued = null;
  }
  function disable(error) {
    unavailable = error;
    reset(error);
  }
  function dispatch() {
    if (!worker || active || !queued) return;
    active = queued; queued = null;
    timer = setTimeout(() => disable(new Error('Restoration worker did not respond')), 15000);
    try { worker.postMessage(active.message, active.transfer); }
    catch (error) { disable(error); }
  }
  function cancelProcess() {
    if (active?.message.type === 'process') settle(active, cancelled());
    if (queued?.message.type === 'process') {
      settle(queued, cancelled());
      queued = null;
    }
  }
  function attach() {
    const source = createWorker();
    source.addEventListener('message', (event) => {
      if (source !== worker || !active || !same(active.message, event.data)) return;
      const { type, data, code } = event.data;
      const expected = active.message.type === 'load' ? 'loaded' : 'processed';
      if (type !== expected && type !== 'failure') return;
      clearTimeout(timer);
      const job = active; active = null;
      if (type === 'failure') {
        if (expected === 'loaded') loading = null;
        settle(job, new Error('Restoration worker rejected the job: ' + code));
      } else {
        if (expected === 'loaded') loading = { generation: job.message.generation, roomId: job.message.roomId, ready: true };
        settle(job, null, data);
      }
      dispatch();
    });
    for (const type of ['error', 'messageerror']) source.addEventListener(type, (event) => {
      if (source !== worker) return;
      event.preventDefault?.();
      disable(new Error('Restoration worker is unavailable'));
    });
    return source;
  }
  function send(message, transfer = []) {
    return new Promise((resolve, reject) => {
      queued = { message, transfer, resolve, reject, done: false };
      dispatch();
    });
  }

  return {
    async load({ generation, request, roomId, bytes }) {
      if (!validTag(generation) || generation <= lastGeneration || !validTag(request) || request <= lastRequest) throw cancelled();
      reset();
      lastGeneration = generation;
      lastRequest = request;
      if (unavailable) throw unavailable;
      // Digest-verified caller bytes stay attached and available if loading fails.
      const copy = bytes.slice(0);
      try { worker = attach(); }
      catch (error) { disable(error); throw error; }
      loading = { generation, roomId, ready: false };
      return send({ type: 'load', generation, request, roomId, bytes: copy }, [copy]);
    },
    async process({ generation, request, roomId, options }) {
      if (unavailable) throw unavailable;
      if (!loading?.ready || generation !== loading.generation || roomId !== loading.roomId) {
        throw new Error('Restoration worker has no matching loaded room');
      }
      if (!validTag(request) || request <= lastRequest) throw cancelled();
      lastRequest = request;
      cancelProcess();
      return send({ type: 'process', generation, request, roomId, options: { ...options, windows: [...options.windows] } });
    },
    cancelProcess,
    reset,
  };
}
