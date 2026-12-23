import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOW_TREMOLO_CASES, BOW_TREMOLO_CHOICES, BOW_TREMOLO_RATE, blankBowTremoloDraft,
  gradeBowTremolo, planBowTremolo, setBowTremoloChoice,
} from '../src/bow-tremolo-model.js';
import {renderTremoloTimeline, renderTremoloTracks, scheduleTremolo} from '../src/bow-tremolo-audio.js';

const guide = BOW_TREMOLO_CASES[0], transfer = BOW_TREMOLO_CASES[1];
const good = {measured: 'aligned', unmeasured: 'free-a', release: 'within'};
const rows = [
  [guide, 69, 81, 3840, 49920, 57600, 103680, 107520, 113280, 5760, 8, 8, 10],
  [transfer, 74, 86, 5760, 63360, 70560, 128160, 132000, 137760, 9600, 6, 10, 12],
];
const alternatives = (kind) => [null, ...BOW_TREMOLO_CHOICES[kind]];
const peakDelta = (a, b) => a.reduce((m, sample, i) => Math.max(m, Math.abs(sample - b[i])), 0);

test('written windows, metric divisions, and the independent cue lock to exact authored sample frames', () => {
  assert.equal(BOW_TREMOLO_RATE, 48000);
  for (const [score, midi, cueMidi, a, b, c, d, e, f, step, count] of rows) {
    assert.deepEqual([score.beats, score.subdivisions], score === guide ? [2, 4] : [3, 2]);
    const plan = planBowTremolo(score, null, 'reference');
    assert.deepEqual([plan.rate, plan.frames, plan.cue], [48000, f, {start: e, end: f, midi: cueMidi}]);
    const [measured, unmeasured] = plan.tremolo;
    assert.deepEqual(measured, {
      kind: 'measured', start: a, end: b, midi,
      strokes: Array.from({length: count}, (_, i) => a + step * i),
    });
    assert.deepEqual([unmeasured.start, unmeasured.end, unmeasured.midi], [c, d, midi]);
    assert.equal(gradeBowTremolo(score.id, good).passed, true);
  }
});

test('same count and same first stroke do not mask measured displacement', () => {
  for (const [score, , , start, , , , , , step, count] of rows) {
    const draft = {...good, measured: 'shifted'};
    const [voice] = planBowTremolo(score, draft).tremolo;
    assert.deepEqual(voice.strokes, Array.from({length: count}, (_, i) => start + step * i + (i ? step / 4 : 0)));
    assert.deepEqual(gradeBowTremolo(score, draft), {
      measured: false, unmeasured: true, release: true, complete: true, passed: false,
    });
  }
});

test('different freely authored counts both pass; a copied measured grid fails only the free-pane instruction', () => {
  for (const [score, , , a, , c, , , , , , firstCount, secondCount] of rows) {
    const one = planBowTremolo(score, good), alt = {...good, unmeasured: 'free-b'};
    const two = planBowTremolo(score, alt);
    assert.equal(gradeBowTremolo(score, alt).passed, true);
    assert.deepEqual([one.tremolo[1].strokes.length, two.tremolo[1].strokes.length], [firstCount, secondCount]);
    const copy = {...good, unmeasured: 'beat-locked'};
    assert.deepEqual(gradeBowTremolo(score, copy), {
      measured: true, unmeasured: false, release: true, complete: true, passed: false,
    });
    assert.deepEqual(planBowTremolo(score, copy).tremolo[1].strokes, one.tremolo[0].strokes.map(n => n - a + c));
  }
});

test('early release truncates the authored marks; late release alone crosses an independent cue', () => {
  for (const [score, , , , , start, end, cue] of rows) {
    const normal = planBowTremolo(score, good), basis = normal.tremolo[1];
    for (const [choice, movement] of [['early', -5760], ['late', 5760]]) {
      const draft = {...good, release: choice}, altered = planBowTremolo(score, draft), region = altered.tremolo[1];
      assert.deepEqual(gradeBowTremolo(score, draft), {
        measured: true, unmeasured: true, release: false, complete: true, passed: false,
      });
      assert.deepEqual([region.start, region.end], [start, end + movement]);
      assert.deepEqual(region.strokes, basis.strokes.filter(s => s < end + movement));
      assert.deepEqual(altered.cue, normal.cue);
      assert.equal(region.end - cue, choice === 'late' ? 1920 : -9600);
    }
  }
});

test('both original cases exhaust 48 typed drafts, including 18 complete and two valid', () => {
  for (const score of BOW_TREMOLO_CASES) {
    let typed = 0, complete = 0, valid = 0;
    for (const measured of alternatives('measured')) for (const unmeasured of alternatives('unmeasured')) {
      for (const release of alternatives('release')) {
        typed++;
        const draft = {measured, unmeasured, release};
        const g = gradeBowTremolo(score, draft);
        complete += Number(g.complete);
        valid += Number(g.passed);
        assert.equal(g.passed,
          measured === 'aligned' && ['free-a', 'free-b'].includes(unmeasured) && release === 'within');
      }
    }
    assert.deepEqual([typed, complete, valid], [48, 18, 2]);
  }
});

test('settings are immutable, invalid choices cannot be inserted, and partial drafts have no hidden fill', () => {
  const blank = blankBowTremoloDraft();
  assert.strictEqual(setBowTremoloChoice(blank, 'measured', 'auto-correct'), blank);
  assert.strictEqual(setBowTremoloChoice(blank, 'cue', 'within'), blank);
  const followed = setBowTremoloChoice(blank, 'unmeasured', 'free-b');
  assert.notStrictEqual(followed, blank);
  assert.deepEqual(blank, blankBowTremoloDraft());
  assert.strictEqual(setBowTremoloChoice(followed, 'unmeasured', 'free-b'), followed);
  assert.deepEqual(setBowTremoloChoice(followed, 'unmeasured', null), blank);
  assert.deepEqual(planBowTremolo(guide, followed).tremolo, []);
  assert.deepEqual(planBowTremolo(guide, {...followed, release: 'within'}).tremolo.map(x => x.kind), ['unmeasured']);
  assert.throws(() => planBowTremolo('unregistered', good), RangeError);
  assert.throws(() => planBowTremolo(guide, good, 'unregistered-mode'), RangeError);
});

test('sample buffers carry bow differences, not a second pitch, with unchanged cue and strict buffers', () => {
  for (const score of BOW_TREMOLO_CASES) {
    const report = renderTremoloTracks(planBowTremolo(score, good));
    const displaced = renderTremoloTracks(planBowTremolo(score, {...good, measured: 'shifted'}));
    const alternate = renderTremoloTracks(planBowTremolo(score, {...good, unmeasured: 'free-b'}));
    for (const {samples, start, end} of report) {
      assert.equal(samples.length, end - start);
      assert.equal(samples[0], 0);
      assert.equal(samples.at(-1), 0);
      assert.ok(samples.every(Number.isFinite));
    }
    assert.ok(peakDelta(report[0].samples, displaced[0].samples) > .1);
    assert.ok(peakDelta(report[1].samples, alternate[1].samples) > .1);
    assert.deepEqual(report[1].samples, displaced[1].samples);
    assert.deepEqual(report[0].samples, alternate[0].samples);
    assert.deepEqual(report[2], alternate[2]);
    const locked = renderTremoloTracks(planBowTremolo(score, {...good, unmeasured: 'beat-locked'}));
    // Same note and equal time grid produce the same relative tone; only the window changes.
    assert.deepEqual(report[0].samples, locked[1].samples);
  }
});

test('audio plan rejection occurs before graph creation on malformed frames, MIDI, or unordered marks', () => {
  const valid = planBowTremolo(guide, good), bad = structuredClone(valid);
  bad.tremolo[0].strokes[2] = bad.tremolo[0].strokes[1];
  assert.throws(() => renderTremoloTracks(bad), RangeError);
  assert.throws(() => renderTremoloTracks({...valid, rate: 44100}), RangeError);
  assert.throws(() => renderTremoloTracks({...valid, cue: {...valid.cue, midi: 128}}), RangeError);
  assert.throws(() => scheduleTremolo({}, {}, valid, NaN), RangeError);
});

function fakeAudio() {
  const master = {gain: {value: null}, sinks: [], disconnectCount: 0,
    connect(x) { this.sinks.push(x); }, disconnect() { this.disconnectCount++; }};
  const sources = [], buffers = [];
  const audio = {currentTime: .14,
    createGain() { return master; },
    createBuffer(channels, length, rate) {
      const data = new Float32Array(length), b = {channels, length, rate, getChannelData: () => data};
      buffers.push(b); return b;
    },
    createBufferSource() {
      const n = {plays: [], cuts: [], sinks: [], disconnectCount: 0,
        start(...args) { this.plays.push(args); }, stop(at) { this.cuts.push(at); },
        connect(dest) { this.sinks.push(dest); }, disconnect() { this.disconnectCount++; },
        addEventListener(name, callback) { assert.equal(name, 'ended'); this.notify = callback; },
        signalEnd() { this.notify?.({isTrusted:true}); }};
      sources.push(n); return n;
    },
  };
  return {audio, master, buffers, sources};
}

test('one frame-locked timeline preserves exact placement, quiet gaps, and the late cue sum', () => {
  for (const score of BOW_TREMOLO_CASES) {
    const plan = planBowTremolo(score, {...good, release: 'late'});
    const timeline = renderTremoloTimeline(plan), [m, u, cue] = renderTremoloTracks(plan);
    assert.equal(timeline.length, score.frames);
    assert.deepEqual(timeline.subarray(m.start, m.end), m.samples);
    assert.ok(timeline.subarray(0, m.start).every(x => x === 0));
    assert.ok(timeline.subarray(m.end, u.start).every(x => x === 0));
    assert.deepEqual(timeline.subarray(u.start, cue.start), u.samples.subarray(0, cue.start - u.start));
    const overlap = cue.samples.slice(0, 1920);
    for (let i = 0; i < overlap.length; i++) overlap[i] += u.samples[cue.start - u.start + i];
    assert.deepEqual(timeline.subarray(cue.start, u.end), overlap);
    assert.deepEqual(timeline.subarray(u.end), cue.samples.subarray(1920));
  }
});

test('exactly one scheduled source disconnects; only actual natural completion calls back', () => {
  const plan = planBowTremolo(guide, good), dest = {};
  let completions = 0;
  const fake = fakeAudio(), at = .2;
  const graph = scheduleTremolo(fake.audio, dest, plan, at, () => completions++);
  assert.equal(graph.endTime, at + 113280 / 48000);
  assert.deepEqual(fake.master.sinks, [dest]);
  assert.deepEqual(fake.sources.map(x => x.plays), [[[at]]]);
  assert.deepEqual(fake.buffers.map(x => [x.channels, x.length, x.rate]), [[1,113280,48000]]);
  assert.deepEqual(fake.buffers[0].getChannelData(), renderTremoloTimeline(plan));
  fake.sources[0].notify({isTrusted:false});
  assert.equal(completions, 0);
  fake.sources[0].signalEnd();
  fake.sources[0].signalEnd();
  assert.equal(completions, 1);
  graph.stop();
  assert.equal(fake.master.disconnectCount, 1);
  assert.ok(fake.sources.every(x => x.disconnectCount === 1 && x.cuts.length === 0));

  const offline = fakeAudio(), renderOnly = scheduleTremolo(offline.audio, dest, plan, at);
  offline.sources[0].signalEnd();
  assert.equal(offline.sources[0].disconnectCount, 0);
  renderOnly.stop();
  assert.equal(offline.sources[0].disconnectCount, 1);

  const abandoned = fakeAudio(), pending = scheduleTremolo(abandoned.audio, dest, plan, at, () => completions++);
  pending.stop();
  pending.stop();
  abandoned.sources.forEach(x => x.signalEnd());
  assert.equal(completions, 1);
  assert.equal(abandoned.master.disconnectCount, 1);
  assert.ok(abandoned.sources.every(x => x.disconnectCount === 1 && x.cuts[0] === .14 && x.cuts.length === 1));
});
