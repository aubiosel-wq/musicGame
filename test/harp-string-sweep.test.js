import test from 'node:test';
import assert from 'node:assert/strict';
import { STRING_BANK } from '../src/harp-pedal-banks-model.js';
import {
  CASES, LETTERS, POSITIONS, STRING_RACK, makeDraft, setPedal, appendString,
  removeLastString, clearRoute, readString, gradeDraft, makePreview,
} from '../src/harp-string-sweep-model.js';
import {
  renderSweepBuffer, scheduleSweepPreview, createSweepTransport,
} from '../src/harp-string-sweep-audio.js';

const literal = {
  guide: {
    order: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4'], pedals: [0, 1, -1, 1, -1, 0, 1],
    midis: [60, 63, 63, 66, 66, 69, 72], classes: [0, 3, 6, 9], badLetter: 'D',
    badMidis: [60, 62, 63, 66, 66, 69, 72], kept: [0, 1, 3, 5], same: [1, 2],
    start: 80, step: 95, note: 68, duration: 780,
  },
  transfer: {
    order: ['B4', 'A4', 'G4', 'F4', 'E4', 'D4', 'C4'], pedals: [1, -1, 0, -1, 0, 1, -1],
    midis: [70, 70, 67, 64, 64, 61, 61], classes: [1, 4, 7, 10], badLetter: 'A',
    badMidis: [70, 69, 67, 64, 64, 61, 61], kept: [0, 2, 3, 5], same: [0, 1],
    start: 110, step: 120, note: 84, duration: 1010,
  },
};

function write(id, vector, route = []) {
  const pedals = vector.reduce((draft, position, i) => setPedal(id, draft, LETTERS[i], position), makeDraft(id));
  return route.reduce((draft, key) => appendString(id, draft, key), pedals);
}
const fetchPlan = (id, kind, draft = makeDraft(id)) => makePreview(id, draft, { kind });

test('the physical rack uses the original seven central M366 strings and not sorted MIDI', () => {
  assert.deepEqual(LETTERS, ['C', 'D', 'E', 'F', 'G', 'A', 'B']);
  assert.deepEqual(POSITIONS, [-1, 0, 1]);
  assert.deepEqual(STRING_RACK.map(x => x.baseMidi), [60, 62, 64, 65, 67, 69, 71]);
  STRING_RACK.forEach((string, i) => assert.equal(string, STRING_BANK[i]));
  const guide = write('guide', literal.guide.pedals);
  assert.equal(readString('guide', guide, 'D4').spelling, 'D♯4');
  assert.equal(readString('guide', guide, 'E4').spelling, 'E♭4');
  assert.equal(readString('guide', guide, 'D4').midi, readString('guide', guide, 'E4').midi);
  assert.equal(readString('guide', guide, 'B4').midi, 72);
  assert.equal(readString('guide', guide, 'C5'), null);
  assert.equal(readString('guide', makeDraft('guide'), 'C4').midi, null);
});

test('drafts are case-scoped, immutable, and undo or reset only the intended state', () => {
  const first = makeDraft('guide');
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.pedals) && Object.isFrozen(first.route));
  assert.equal(setPedal('guide', first, 'X', 0), first);
  assert.equal(setPedal('guide', first, 'C', '0'), first);
  assert.equal(setPedal('guide', first, 'C', 2), first);
  assert.equal(appendString('guide', first, 'C5'), first);
  assert.equal(appendString('transfer', first, 'C4'), null);
  assert.equal(gradeDraft('transfer', first), null);
  assert.equal(makeDraft('__proto__'), null);
  const played = appendString('guide',setPedal('guide',first,'C',0),'C4');
  assert.deepEqual(played.route, ['C4']);
  assert.deepEqual(first.route, []);
  assert.equal(clearRoute('guide', played).pedals.C, 0);
  assert.equal(removeLastString('guide', played).pedals.C, 0);
  assert.equal(makeDraft('transfer').pedals.C, null);
  assert.equal(readString('guide', { ...played }, 'C4'), null);
  assert.equal(setPedal('guide', played, 'C', null).pedals.C, null);
});

test('exhaust all 3^7 settings per ordered rack: exactly one correct pitch set in each case', () => {
  for (const [id, row] of Object.entries(literal)) {
    const passing = [];
    for (let n = 0; n < 3 ** 7; n++) {
      let index = n;
      const v = row.pedals.map(() => {
        const position = (index % 3) - 1;
        index = Math.floor(index / 3);
        return position;
      });
      const check = gradeDraft(id, write(id, v, row.order));
      if (check.pass) passing.push(v);
      assert.equal(check.pitchSetMatch, check.pass);
    }
    assert.deepEqual(passing, [row.pedals]);
    assert.deepEqual(CASES[id].targetPitchClasses, row.classes);
  }
});

function* permutations(array) {
  if (!array.length) { yield []; return; }
  for (let i = 0; i < array.length; i++) {
    for (const rest of permutations(array.filter((_, j) => j !== i))) yield [array[i], ...rest];
  }
}

test('each of 5,040 complete physical permutations per case preserves pitch set but only one passes order', () => {
  for (const [id, row] of Object.entries(literal)) {
    const passing = [];
    let count = 0;
    for (const route of permutations(row.order)) {
      const grade = gradeDraft(id, write(id, row.pedals, route));
      assert.equal(grade.pitchSetMatch, true);
      assert.equal(grade.exactPhysicalCoverage, true);
      assert.equal(grade.orderMatch, grade.pass);
      if (grade.pass) passing.push(route);
      count++;
    }
    assert.equal(count, 5040);
    assert.deepEqual(passing, [row.order]);
  }
});

test('four-strike dedup, same-seven bad pedal, and repeated physical string have separate receipts', () => {
  for (const [id, row] of Object.entries(literal)) {
    const missing = gradeDraft(id, write(id, row.pedals, row.kept.map(index => row.order[index])));
    assert.deepEqual(missing.pitchClasses, row.classes);
    assert.deepEqual([missing.ready, missing.pitchSetMatch, missing.exactPhysicalCoverage, missing.orderMatch,
      missing.directionMatch, missing.physicalCount, missing.pass], [true, true, false, false, true, 4, false]);
    const wrong = gradeDraft(id, write(id, row.pedals.map((v, i) => LETTERS[i] === row.badLetter ? 0 : v), row.order));
    assert.equal(wrong.exactPhysicalCoverage, true);
    assert.equal(wrong.orderMatch, true);
    assert.equal(wrong.pitchSetMatch, false);
    assert.equal(wrong.pass, false);
    const repeat = write(id, row.pedals, [...row.order.slice(0, 6), row.order[0]]);
    assert.equal(appendString(id,repeat,row.order[6]), repeat);
    assert.equal(gradeDraft(id, repeat).physicalCount, 6);
    assert.equal(gradeDraft(id, repeat).pass, false);
    assert.equal(fetchPlan(id, 'draft'), null);
    assert.equal(fetchPlan(id, 'draft', write(id, row.pedals)), null);
    assert.equal(fetchPlan(id, 'draft', write(id, row.pedals.slice(0, 6), row.order)), null);
  }
});

test('each foil preserves only its intended dimensions, and reference does not authorize a written route', () => {
  for (const [id, row] of Object.entries(literal)) {
    const target = fetchPlan(id, 'target');
    assert.deepEqual(target.events.map(x => x.stringId), row.order);
    assert.deepEqual(target.events.map(x => x.midi), row.midis);
    assert.deepEqual(target.events.map(x => x.startMs), row.order.map((_, i) => row.start + i * row.step));
    assert.deepEqual(target.events.map(x => x.endMs - x.startMs), Array(7).fill(row.note));
    assert.equal(target.durationMs, row.duration);
    assert.deepEqual(fetchPlan(id, 'draft', write(id, row.pedals, row.order)).events, target.events);
    assert.deepEqual(fetchPlan(id, 'dedup').events, row.kept.map(index => target.events[index]));
    assert.deepEqual(fetchPlan(id, 'wrong-pedal').events.map(x => x.midi), row.badMidis);
    const wrongOrder = fetchPlan(id, 'wrong-order');
    assert.deepEqual(wrongOrder.events.map(x => x.stringId), [...row.order].reverse());
    assert.deepEqual(wrongOrder.events.map(x => x.startMs), target.events.map(x => x.startMs));
    assert.equal(gradeDraft(id, makeDraft(id)).ready, false);
    assert.equal(fetchPlan(id, 'invalid-kind'), null);
  }
});

function context(rate = 48000) {
  return {
    sampleRate: rate,
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      const data = new Float32Array(length);
      return { length, duration: length / sampleRate, sampleRate,
        getChannelData(index) { assert.equal(index, 0); return data; } };
    },
  };
}

test('distinct equal-MIDI strokes have equal nonempty plucks in separate bounded PCM windows', () => {
  for (const rate of [44100, 48000, 96000]) {
    const frame = ms => Math.round(ms * rate / 1000);
    for (const [id, row] of Object.entries(literal)) {
      const target = fetchPlan(id, 'target'), foil = fetchPlan(id, 'dedup');
      const render = plan => renderSweepBuffer(context(rate), plan).getChannelData(0);
      const pcm = render(target), missing = render(foil);
      assert.equal(pcm.length, frame(row.duration));
      const windows = target.events.map(({ startMs, endMs }) => [frame(startMs), frame(endMs)]);
      const pluck = (samples, index) => samples.slice(...windows[index]);
      const [a,b] = row.same;
      const first = pluck(pcm, a), second = pluck(pcm, b);
      assert.ok(first.some(x => Math.abs(x) > .01));
      assert.ok(second.some(x => Math.abs(x) > .01));
      assert.deepEqual(first.slice(0, 44), second.slice(0, 44), 'separate attacks with same MIDI restart waveform phase');
      assert.ok(pluck(missing, b).every(x => x === 0));
      assert.ok(pcm.slice(windows[a][1], windows[b][0]).every(x => x === 0));
      assert.ok(pcm.every((x, t) => windows.some(([begin, end]) => begin <= t && t < end) || x === 0));
    }
  }
});

test('reject unbounded or overlapping native writes, schedule without an extra post-buffer sample', () => {
  const fake = context(), calls = [];
  fake.createBufferSource = () => ({
    connect() {}, disconnect() {}, addEventListener() {},
    start(...args) { calls.push(args); },
  });
  const plan = fetchPlan('guide', 'target');
  const ticket = scheduleSweepPreview(fake, {}, plan, .125);
  assert.deepEqual(calls, [[.125]]);
  assert.equal(ticket.endTime, .905);
  const [first, second] = plan.events;
  assert.throws(() => renderSweepBuffer(fake, { ...plan, events: [{ ...first, stringId: 'C4\n' }] }), RangeError);
  assert.throws(() => renderSweepBuffer(fake, { ...plan, events: [first, { ...second, startMs: 90 }] }), RangeError);
  assert.throws(() => renderSweepBuffer(fake, { ...plan, events: [{ ...first, midi: 73 }] }), RangeError);
  assert.throws(() => scheduleSweepPreview(fake, {}, plan, -1), RangeError);
  assert.equal(calls.length, 1);
});

test('owned native ended wins over a lagging clock, never over explicit stop or suspend', async t => {
  const nodes = [], outcomes = [];
  let audio;
  class Source extends EventTarget {
    connect() {}
    disconnect() {}
    start() {}
    stop() { this.dispatchEvent(new Event('ended')); }
  }
  class Audio extends EventTarget {
    constructor() { super(); Object.assign(this, context(), { currentTime: 2, state: 'running', destination: {} }); audio = this; }
    createGain() { return { connect() {}, disconnect() {}, gain: { value: 0 } }; }
    createBufferSource() { const source = new Source(); nodes.push(source); return source; }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Audio });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else delete globalThis.AudioContext;
  });
  const transport = createSweepTransport(() => outcomes.push('interrupted'));
  const plan = fetchPlan('guide', 'target');
  const timing = await transport.play(plan, () => outcomes.push('complete'));
  audio.currentTime = timing.end - 128 / audio.sampleRate;
  nodes[0].dispatchEvent(new Event('ended'));
  await transport.play(plan, () => outcomes.push('false stop'));
  transport.stop();
  await transport.play(plan, () => outcomes.push('false suspend'));
  audio.state = 'suspended';
  audio.dispatchEvent(new Event('statechange'));
  assert.deepEqual(outcomes, ['complete', 'interrupted']);
});
