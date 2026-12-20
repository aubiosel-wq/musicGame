import test from 'node:test';
import assert from 'node:assert/strict';
import { auditionPlan, emptyDraft, getStudy, grade, update } from '../src/rhythmic-scaling-model.js';

const correct = 'scale-each-on-fixed-grid';
const cases = {
  guide: {
    meter: '4/4', stepMs: 220, pitch: [60, null, 64, 67, 62], ratio: { num: 2, den: 1 },
    reference: [2, 1, 1, 2, 2], scaled: [4, 2, 2, 4, 4], foil: [4, 3, 1, 4, 4],
    referenceWindows: [[100, 540], [540, 760], [760, 980], [980, 1420], [1420, 1860]],
    scaledWindows: [[100, 980], [980, 1420], [1420, 1860], [1860, 2740], [2740, 3620]],
    referenceClicks: [100, 540, 980, 1420],
    fixedClicks: [100, 540, 980, 1420, 1860, 2300, 2740, 3180],
    shiftedClicks: [100, 980, 1860, 2740],
  },
  transfer: {
    meter: '3/4', stepMs: 185, pitch: [62, 69, null, 65, 64], ratio: { num: 1, den: 2 },
    reference: [2, 4, 2, 2, 2], scaled: [1, 2, 1, 1, 1], foil: [1, 1, 2, 1, 1],
    referenceWindows: [[100, 470], [470, 1210], [1210, 1580], [1580, 1950], [1950, 2320]],
    scaledWindows: [[100, 285], [285, 655], [655, 840], [840, 1025], [1025, 1210]],
    referenceClicks: [100, 470, 840, 1210, 1580, 1950],
    fixedClicks: [100, 470, 840],
    shiftedClicks: [100, 285, 470, 655, 840, 1025],
  },
};
const draft = (caseId, steps, basis = correct) => ({ caseId, steps, basis });
const window = ({ atMs, endMs }) => [atMs, endMs];
const notes = plan => plan.events.filter(event => event.role === 'note');
const clicks = plan => plan.events.filter(event => event.role === 'click');
const isInside = (event, [start, end]) => event.atMs < end && event.endMs > start;

test('reference gives original pitch, meter and rhythm; exposes no correction values', () => {
  for (const [id, expected] of Object.entries(cases)) {
    const study = getStudy(id);
    assert.equal(study.meter, expected.meter);
    assert.equal(study.stepMs, expected.stepMs);
    assert.deepEqual(study.ratio, expected.ratio);
    assert.deepEqual(study.segments.map(item => item.pitch), expected.pitch);
    assert.deepEqual(study.segments.map(item => item.steps), expected.reference);
    assert.deepEqual(study.segments.map(item => item.kind), expected.pitch.map(pitch => pitch === null ? 'rest' : 'note'));
    assert.ok(Object.isFrozen(study.segments[0]));
    assert.ok(!Object.hasOwn(study, 'answer'));
    assert.match(study.source.url, /pugetsound\.edu/);
  }
  for (const invalid of [null, {}, 'constructor', '__proto__', '']) {
    assert.equal(getStudy(invalid), null);
    assert.equal(emptyDraft(invalid), null);
    assert.equal(auditionPlan(invalid, 'reference'), null);
  }
});

test('only snapshot-safe edits of individual rhythm spans or basis are accepted', () => {
  const raw = emptyDraft('guide');
  const partial = update('guide', raw, { type: 'steps', index: 1, value: 3 });
  const second = update('guide', partial, { type: 'basis', value: correct });
  assert.deepEqual(raw, { caseId: 'guide', steps: [null, null, null, null, null], basis: null });
  assert.deepEqual(second, { caseId: 'guide', steps: [null, 3, null, null, null], basis: correct });
  assert.ok(Object.isFrozen(second.steps));
  assert.equal(partial.basis, null);
  assert.equal(update('guide', second, { type: 'steps', index: 1, value: null }).steps[1], null);
  assert.deepEqual(grade('guide', second), { complete: false, segments: [false,false,false,false,false], total: false, basis: true, passed: false });
  assert.equal(auditionPlan('guide', 'draft', second), null);
  const invalidActions = [
    { type: 'basis', value: 'unknown' }, { type: 'steps', index: 5, value: 4 },
    { type: 'steps', index: '1', value: 4 }, { type: 'steps', index: 1, value: 4.1 },
    { type: 'steps', index: 1, value: '4' }, { type: 'steps', index: 1, value: 0 },
    { type: 'steps', index: 1, value: 9 }, { type: 'steps', index: 1, value: 3, right: true },
    { type: 'basis', get value() { throw Error('should not invoke accessor'); } },
    Object.assign(Object.create({ type: 'basis' }), { value: correct }),
  ];
  for (const action of invalidActions) assert.equal(update('guide', raw, action), null);
  assert.equal(update('transfer', raw, { type: 'steps', index: 1, value: 2 }), null);
  const sparse = [4, , 2, 4, 4];
  const added = Object.assign([...cases.guide.scaled], { passed: true });
  const getter = [...cases.guide.scaled];
  Object.defineProperty(getter, '1', { get() { throw Error('should not invoke accessor'); } });
  for (const malformed of [null, {}, draft('transfer', cases.guide.scaled), draft('guide', sparse), draft('guide', added), draft('guide', getter), draft('guide', cases.guide.scaled, {})]) {
    assert.equal(grade('guide', malformed), null);
    assert.equal(auditionPlan('guide', 'draft', malformed), null);
  }
});

test('an equal total, a changed click tempo, or one borrowed rest cell cannot pass', () => {
  for (const [id, expected] of Object.entries(cases)) {
    const solved = draft(id, expected.scaled);
    assert.deepEqual(grade(id, solved), {
      complete: true, segments: [true,true,true,true,true], total: true, basis: true, passed: true,
    });
    const foil = draft(id, expected.foil);
    const result = grade(id, foil);
    const rest = expected.pitch.indexOf(null);
    assert.equal(result.total, true);
    assert.equal(result.segments[rest], false);
    assert.equal(result.segments.filter(Boolean).length, 3);
    assert.equal(result.passed, false);
    assert.ok(auditionPlan(id, 'draft', foil), 'a written but wrong draft is still playable');
    assert.equal(auditionPlan(id, 'tempo-only', foil), null);
    for (const inappropriate of ['match-total-only', 'change-global-tempo', null]) {
      const wrong = draft(id, expected.scaled, inappropriate);
      assert.equal(grade(id, wrong).basis, false);
      assert.equal(grade(id, wrong).passed, false);
      assert.equal(auditionPlan(id, 'tempo-only', wrong), null);
    }
  }
});

test('all integer score vectors across each exposed input inventory have a unique accepted transform', () => {
  for (const [id, expected] of Object.entries(cases)) {
    const { stepOptions } = getStudy(id), passes = [];
    let sameTotalRejected = 0;
    for (const a of stepOptions) for (const b of stepOptions) for (const c of stepOptions)
      for (const d of stepOptions) for (const e of stepOptions) {
        const steps = [a,b,c,d,e];
        const result = grade(id, draft(id, steps));
        if (result.passed) passes.push(steps);
        else if (result.total) sameTotalRejected++;
      }
    assert.deepEqual(passes, [expected.scaled]);
    assert.ok(sameTotalRejected > 0);
  }
});

test('render plan preserves silent melody rests, all pitch order, bar positions and exact sample boundaries', () => {
  for (const [id, expected] of Object.entries(cases)) {
    for (const [plan, windows, expectedClicks] of [
      [auditionPlan(id, 'reference'), expected.referenceWindows, expected.referenceClicks],
      [auditionPlan(id, 'draft', draft(id, expected.scaled)), expected.scaledWindows, expected.fixedClicks],
    ]) {
      assert.equal(plan.stepMs, expected.stepMs);
      assert.equal(plan.beatMs, 2 * expected.stepMs);
      assert.equal(plan.sampleRate, 48000);
      assert.equal(plan.durationSamples, (windows.at(-1)[1] + 100) * 48);
      assert.deepEqual(plan.spans.map(window), windows);
      assert.deepEqual(notes(plan).map(window), windows.filter((_, i) => expected.pitch[i] !== null));
      assert.deepEqual(notes(plan).map(note => note.pitch), expected.pitch.filter(pitch => pitch !== null));
      const restWindow = windows[expected.pitch.indexOf(null)];
      assert.ok(notes(plan).every(note => !isInside(note, restWindow)));
      const clickWithinRest = clicks(plan).some(click => isInside(click, restWindow));
      assert.equal(clickWithinRest, id !== 'transfer' || plan.source === 'reference');
      assert.deepEqual(clicks(plan).map(click => click.atMs), expectedClicks);
      const beats = Number(expected.meter[0]);
      assert.deepEqual(clicks(plan).filter(click => click.accent).map(click => click.atMs), expectedClicks.filter((_, i) => i % beats === 0));
      for (const event of plan.events) {
        assert.equal(event.startSample, event.atMs * 48);
        assert.equal(event.endSample, event.endMs * 48);
        assert.ok(Number.isInteger(event.startSample) && Number.isInteger(event.endSample));
        assert.ok(event.attackMs + event.releaseMs < event.endMs - event.atMs);
        assert.ok(Object.isFrozen(event));
      }
    }
  }
});

test('worked tempo-only foil gives identical absolute note windows but unscaled written values and different clicks', () => {
  for (const [id, expected] of Object.entries(cases)) {
    assert.equal(auditionPlan(id, 'tempo-only'), null);
    const solved = draft(id, expected.scaled);
    const fixed = auditionPlan(id, 'draft', solved), tempo = auditionPlan(id, 'tempo-only', solved);
    assert.deepEqual(notes(tempo), notes(fixed));
    assert.equal(tempo.durationSamples, fixed.durationSamples);
    assert.deepEqual(tempo.spans.map(span => span.steps), expected.reference);
    assert.deepEqual(fixed.spans.map(span => span.steps), expected.scaled);
    assert.deepEqual(clicks(tempo).map(click => click.atMs), expected.shiftedClicks);
    assert.notDeepEqual(clicks(tempo), clicks(fixed));
    if (id === 'transfer') {
      const rest = window(tempo.spans[2]);
      assert.ok(clicks(tempo).some(click => click.atMs === rest[0]));
      assert.ok(!clicks(fixed).some(click => isInside(click, rest)));
    }
    assert.equal(auditionPlan(id, 'wrong-source', solved), null);
  }
});
