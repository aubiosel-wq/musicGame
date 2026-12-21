import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, POSITIONS, STRING_BANK, makeDraft, setPedal, setString, readString, gradeDraft,
  makePreview } from '../src/harp-pedal-banks-model.js';
import { createHarpTransport, renderHarpBuffer, scheduleHarpPreview } from '../src/harp-pedal-banks-audio.js';

const examples = [
  { id: 'guide', letters: ['C', 'D'], low: 'C4', wrong: 'C5', good: 'D5',
    goal: [60, 73], foil: [61, 73], naturals: [60, 62], duration: 900, pair: [70, 800],
    solo: [[70, 380], [425, 800]] },
  { id: 'transfer', letters: ['F', 'G'], low: 'F4', wrong: 'F5', good: 'G5',
    goal: [65, 78], foil: [66, 78], naturals: [65, 67], duration: 1040, pair: [95, 925],
    solo: [[95, 460], [505, 925]] },
];
function draftFor(e, a, b, low, high) {
  let d = makeDraft(e.id);
  d = setPedal(e.id, d, e.letters[0], a);
  d = setPedal(e.id, d, e.letters[1], b);
  d = setString(e.id, d, 'lower', low);
  return setString(e.id, d, 'upper', high);
}
const planFor = (e, kind, d = null, letter = undefined) => makePreview(e.id, d, { kind, letter });
const midi = plan => plan.events.map(event => event.midi);
const windows = plan => plan.events.map(({ startMs, endMs }) => [startMs, endMs]);
const sampleContext = sampleRate => ({
  sampleRate,
  createBuffer(channels, length, rate) {
    assert.equal(channels, 1);
    assert.equal(rate, sampleRate);
    const samples = new Float32Array(length);
    return { duration: length / rate, getChannelData(channel) { assert.equal(channel, 0); return samples; } };
  },
});

test('models fourteen distinct middle-register physical strings, not twelve chromatic slot keys', () => {
  assert.deepEqual(STRING_BANK.map(x => x.id), [
    'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5',
  ]);
  assert.deepEqual(STRING_BANK.map(x => x.baseMidi), [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83]);
  assert.ok(Object.isFrozen(STRING_BANK) && Object.isFrozen(CASES.guide.targetNames));
});

test('positions are explicit; changing one bank shifts both octave strings but not the other bank', () => {
  for (const e of examples) {
    const blank = makeDraft(e.id);
    for (const letter of e.letters) {
      assert.equal(readString(e.id, blank, letter + '4').midi, null);
      assert.equal(readString(e.id, blank, letter + '5').spelling, null);
    }
    const other = setPedal(e.id, blank, e.letters[1], 0);
    for (const position of [-1, 0, 1]) {
      const d = setPedal(e.id, other, e.letters[0], position);
      assert.deepEqual([4, 5].map(o => readString(e.id, d, e.letters[0] + o).midi),
        [e.naturals[0] + position, e.naturals[0] + 12 + position]);
      assert.deepEqual([4, 5].map(o => readString(e.id, d, e.letters[1] + o).midi),
        [e.naturals[1], e.naturals[1] + 12]);
      assert.equal(readString(e.id, d, 'E5').midi, 76);
    }
  }
});

test('completeness separately requires two valid octave choices and both authored pedal settings', () => {
  for (const e of examples) {
    const blank = makeDraft(e.id);
    const empty = gradeDraft(e.id, blank);
    assert.deepEqual(empty, { ready: false, pass: false, completePedals: false, validStrings: false,
      lower: null, upper: null, lowerMatch: false, upperMatch: false });
    const missing = draftFor(e, 0, null, e.low, e.good);
    assert.equal(gradeDraft(e.id, missing).validStrings, true);
    assert.equal(gradeDraft(e.id, missing).upper.midi, null);
    assert.equal(gradeDraft(e.id, missing).ready, false);
    const noHigh = setString(e.id, draftFor(e, 0, -1, e.low, e.good), 'upper', null);
    assert.equal(gradeDraft(e.id, noHigh).completePedals, true);
    assert.equal(gradeDraft(e.id, noHigh).validStrings, false);
    assert.equal(planFor(e, 'draft', missing), null);
    assert.equal(planFor(e, 'draft', noHigh), null);
  }
});

test('882 complete drafts: exactly one physical configuration matches in each authored example', () => {
  for (const e of examples) {
    let combinations = 0;
    const accepted = [];
    for (const a of POSITIONS) for (const b of POSITIONS) {
      for (const low of STRING_BANK.filter(s => s.octave === 4)) {
        for (const high of STRING_BANK.filter(s => s.octave === 5)) {
          const result = gradeDraft(e.id, draftFor(e, a, b, low.id, high.id));
          assert.ok(result.ready);
          if (result.pass) accepted.push([a, b, low.id, high.id]);
          combinations++;
        }
      }
    }
    assert.equal(combinations, 441);
    assert.deepEqual(accepted, [[0, -1, e.low, e.good]]);
  }
});

test('a same-letter sharp solves only the upper coordinate; right pedals on wrong string also fail', () => {
  for (const e of examples) {
    const sameBank = draftFor(e, 1, 0, e.low, e.wrong);
    const sharp = gradeDraft(e.id, sameBank);
    assert.equal(sharp.ready, true);
    assert.equal(sharp.lowerMatch, false);
    assert.equal(sharp.upperMatch, true);
    assert.equal(sharp.pass, false);
    assert.deepEqual([sharp.lower.midi, sharp.upper.midi], e.foil);
    const wrongString = gradeDraft(e.id, draftFor(e, 0, -1, e.low, e.wrong));
    assert.equal(wrongString.lowerMatch, true);
    assert.equal(wrongString.upperMatch, false);
    assert.equal(wrongString.pass, false);
    const correct = gradeDraft(e.id, draftFor(e, 0, -1, e.low, e.good));
    assert.equal(correct.upper.spelling, e.letters[1] + '♭5');
    assert.equal(correct.upper.midi, e.goal[1]);
  }
});

test('malformed, foreign and wrong-bank drafts cannot escape the declared model', () => {
  const [e] = examples;
  const d = draftFor(e, 0, -1, e.low, e.good);
  assert.ok(Object.isFrozen(d) && Object.isFrozen(d.pedals));
  assert.equal(makeDraft('constructor'), null);
  assert.equal(setPedal(e.id, d, 'E', 1), d);
  assert.equal(setPedal(e.id, d, 'D', '0'), d);
  assert.equal(setPedal(e.id, d, 'D', NaN), d);
  assert.equal(setPedal(e.id, d, 'D', 2), d);
  assert.equal(setString(e.id, d, 'lower', 'C5'), d);
  assert.equal(setString(e.id, d, 'upper', 'Db5'), d);
  assert.equal(setString(e.id, d, '__proto__', 'D5'), d);
  assert.equal(readString(e.id, { ...d }, 'C4'), null);
  assert.equal(gradeDraft('transfer', d), null);
  assert.equal(makePreview('transfer', d, { kind: 'draft' }), null);
  assert.equal(makePreview(e.id, d, { kind: 'pedal', letter: 'E' }), null);
  assert.equal(makePreview(e.id, d, { kind: 'invalid' }), null);
});

test('exact target, same-letter foil and written draft keep the same simultaneous pluck windows', () => {
  for (const e of examples) {
    const d = draftFor(e, 0, -1, e.low, e.good);
    const target = planFor(e, 'target');
    const foil = planFor(e, 'foil');
    const current = planFor(e, 'draft', d);
    for (const plan of [target, foil, current]) {
      assert.equal(plan.durationMs, e.duration);
      assert.deepEqual(windows(plan), [e.pair, e.pair]);
      assert.ok(Object.isFrozen(plan.events[0]));
    }
    assert.deepEqual(midi(target), e.goal);
    assert.deepEqual(midi(current), e.goal);
    assert.deepEqual(midi(foil), e.foil);
    assert.equal(target.events[1].stringId, null);
    assert.equal(current.events[1].stringId, e.good);
    assert.equal(foil.events[1].stringId, e.wrong);
  }
});

test('isolated pedal witness plays one physical bank across two octaves with a real gap', () => {
  for (const e of examples) {
    const blank = makeDraft(e.id);
    assert.equal(planFor(e, 'pedal', blank, e.letters[0]), null);
    const placed = setPedal(e.id, blank, e.letters[0], 1);
    const high = planFor(e, 'pedal', placed, e.letters[0]);
    assert.deepEqual(midi(high), [e.naturals[0] + 1, e.naturals[0] + 13]);
    assert.deepEqual(windows(high), e.solo);
    assert.notEqual(high.events[0].stringId, high.events[1].stringId);
    assert.equal(high.durationMs, e.duration);
  }
});

test('finite bounded plucks: sounding-equivalent drafts match; foil does not; guard intervals are digital silence', () => {
  const context = sampleContext(48000);
  const pcm = plan => renderHarpBuffer(context, plan).getChannelData(0);
  const quiet = values => values.every(n => n === 0);
  for (const e of examples) {
    const draft = draftFor(e, 0, -1, e.low, e.good);
    const target = pcm(planFor(e, 'target'));
    const correct = pcm(planFor(e, 'draft', draft));
    const wrong = pcm(planFor(e, 'foil'));
    assert.equal(target.length, e.duration * 48);
    assert.deepEqual(correct, target);
    assert.notDeepEqual(wrong, target);
    assert.ok(target.every(n => Number.isFinite(n) && Math.abs(n) < .264));
    assert.ok(quiet(target.subarray(0, e.pair[0] * 48)));
    assert.ok(!quiet(target.subarray((e.pair[0] + 7) * 48, (e.pair[0] + 20) * 48)));
    assert.ok(quiet(target.subarray(e.pair[1] * 48)));
    const isolated = pcm(planFor(e, 'pedal', draft, e.letters[0]));
    assert.ok(quiet(isolated.subarray(e.solo[0][1] * 48, e.solo[1][0] * 48)));
  }
});

test('scheduler uses native source once; corrupt plans and invalid time do not schedule', () => {
  const made = [], ends = [];
  const context = { ...sampleContext(44100), createBufferSource() {
    const node = { connect(destination) { this.destination = destination; },
      addEventListener(name, cb) { assert.equal(name, 'ended'); ends.push(cb); },
      disconnect() { this.disconnected = true; }, start(when) { this.when = when; } };
    made.push(node);
    return node;
  }};
  const out = {};
  const plan = planFor(examples[0], 'target');
  const { source, endTime } = scheduleHarpPreview(context, out, plan, .25);
  assert.equal(source, made[0]);
  assert.equal(source.destination, out);
  assert.equal(source.when, .25);
  assert.equal(endTime, 1.15);
  ends[0]();
  assert.equal(source.disconnected, true);
  assert.throws(() => scheduleHarpPreview(context, out, plan, -1), /clock/);
  assert.throws(() => renderHarpBuffer(context, { ...plan, events: [plan.events[0]] }), /preview/);
  assert.throws(() => renderHarpBuffer(context, { ...plan,
    events: [{ ...plan.events[0], endMs: 910 }, plan.events[1]] }), /pluck/);
  assert.equal(made.length, 1);
});

test('M366 transport completes a current native source despite a lagging clock, never a stopped or stale source', async t => {
  const nodes = [], outcomes = [];
  let audio;
  class Source extends EventTarget {
    connect() {}
    disconnect() {}
    start() {}
    stop() {
      if (!this.deferStop) this.dispatchEvent(new Event('ended'));
    }
  }
  class Audio extends EventTarget {
    constructor() {
      super();
      Object.assign(this, sampleContext(44100), { currentTime: 2, state: 'running', destination: {} });
      audio = this;
    }
    createGain() { return { connect() {}, disconnect() {}, gain: { value: 0 } }; }
    createBufferSource() { const source = new Source(); nodes.push(source); return source; }
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Audio });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else delete globalThis.AudioContext;
  });

  const transport = createHarpTransport(() => outcomes.push('interrupted'));
  const plan = planFor(examples[0], 'target');
  const timing = await transport.play(plan, () => outcomes.push('natural'));
  // This emulates the event-time readout lag observed on WebKit, not a claim
  // that the pitch buffer stopped rendering early.
  audio.currentTime = timing.end - 128 / audio.sampleRate;
  nodes[0].dispatchEvent(new Event('ended'));

  await transport.play(plan, () => outcomes.push('false explicit stop'));
  transport.stop(); // synchronous ended during explicit stop
  await transport.play(plan, () => outcomes.push('false stale source'));
  nodes[2].deferStop = true;
  await transport.play(plan, () => outcomes.push('false suspended source'));
  nodes[2].dispatchEvent(new Event('ended')); // replaced source dispatches while current source is live
  audio.state = 'suspended';
  audio.dispatchEvent(new Event('statechange'));

  assert.equal(nodes.length, 4);
  assert.deepEqual(outcomes, ['natural', 'interrupted']);
});
