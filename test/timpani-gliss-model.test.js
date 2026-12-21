import test from 'node:test';
import assert from 'node:assert/strict';
import {DRUMS, midiHz} from '../src/timpani-change-deck-model.js';
import {GLISS_CASES, GLISS_MODES, emptyGlissDraft, demoGlissDraft, glissPlan, gradeGliss} from '../src/timpani-gliss-model.js';

const checks = result => Object.fromEntries(result.checks.map(({id, pass}) => [id, pass]));
const labels = Object.keys(GLISS_CASES);

test('timpani gliss: two opposite local score directions on a fixed authored bowl range', () => {
  const guide = GLISS_CASES.guide, transfer = GLISS_CASES.transfer;
  assert.deepEqual([guide.drum, guide.sourceMidi, guide.targetMidi, guide.startTick, guide.endTick], ['29', 41, 46, 4, 12]);
  assert.deepEqual([transfer.drum, transfer.sourceMidi, transfer.targetMidi, transfer.startTick, transfer.endTick], ['26', 52, 47, 5, 11]);
  for (const c of [guide, transfer]) {
    assert.equal(c.range, DRUMS[c.drum].range);
    for (const note of [c.sourceMidi, c.targetMidi]) assert.ok(note >= c.range[0] && note <= c.range[1]);
    assert.equal(c.tickSeconds, .125);
    assert.equal(c.strikeTick, 2);
    assert.equal(c.totalTicks, 16);
    assert.deepEqual(c.pitchOptions.map(({midi}) => midi),
      Array.from({length: c.range[1] - c.range[0] + 1}, (_, n) => c.range[0] + n));
    assert.ok(Object.isFrozen(c) && Object.isFrozen(c.pitchOptions) && Object.isFrozen(c.pitchOptions[0]));
  }
  assert.throws(() => glissPlan('constructor'), /Unknown/);
  assert.throws(() => demoGlissDraft(guide, 'unknown'), /Unknown/);
});

test('timpani gliss: one initial attack, correct hold/sweep/hold boundaries and frozen event blueprints', () => {
  for (const id of labels) {
    const c = GLISS_CASES[id], plan = glissPlan(id, demoGlissDraft(c));
    const {start, end, fromMidi, toMidi} = plan.travel;
    assert.equal(plan.duration, 2);
    assert.deepEqual([fromMidi, toMidi], [c.sourceMidi, c.targetMidi]);
    assert.deepEqual([start, end], [c.startTick / 8, c.endTick / 8]);
    assert.deepEqual(plan.voices, [{at: .25, end: 2, startMidi: c.sourceMidi, accent: 'strike', tail: 'ring',
      changes: [{at: start, midi: c.sourceMidi, curve: 'set'}, {at: end, midi: c.targetMidi, curve: 'exponential'}]}]);
    const geometricMidHz = Math.sqrt(midiHz(fromMidi) * midiHz(toMidi));
    assert.ok(Math.abs(geometricMidHz - midiHz((fromMidi + toMidi) / 2)) < 1e-12);
    assert.ok([plan, plan.travel, plan.voices, plan.voices[0], plan.voices[0].changes, plan.voices[0].changes[0]].every(Object.isFrozen));
  }
});

test('timpani gliss: stopped motion and a discrete pitch jump share both endpoints without recreating a sweep', () => {
  for (const id of labels) {
    const c = GLISS_CASES[id];
    const silentDraft = demoGlissDraft(c, 'silent'), silent = glissPlan(c, silentDraft);
    const stepDraft = demoGlissDraft(c, 'step'), step = glissPlan(c, stepDraft);
    const {start, end} = glissPlan(c, demoGlissDraft(c)).travel;
    for (const plan of [silent, step]) {
      assert.deepEqual([plan.travel.start, plan.travel.end, plan.travel.fromMidi, plan.travel.toMidi],
        [start, end, c.sourceMidi, c.targetMidi]);
    }
    assert.deepEqual(silent.voices, [
      {at: .25, end: start, startMidi: c.sourceMidi, accent: 'strike', tail: 'damp', changes: []},
      {at: end, end: 2, startMidi: c.targetMidi, accent: 'reattack', tail: 'ring', changes: []},
    ]);
    assert.deepEqual(step.voices, [{at: .25, end: 2, startMidi: c.sourceMidi, accent: 'strike', tail: 'ring',
      changes: [{at: (start + end) / 2, midi: c.targetMidi, curve: 'set'}]}]);
    const silentResult = gradeGliss(c, silentDraft), stepResult = gradeGliss(c, stepDraft);
    assert.equal(silentResult.passed, false);
    assert.equal(stepResult.passed, false);
    assert.deepEqual(checks(silentResult), {range: true, endpoint: true, timing: true, strike: false, damping: false, continuity: false});
    assert.deepEqual(checks(stepResult), {range: true, endpoint: true, timing: true, strike: true, damping: true, continuity: false});
  }
});

test('timpani gliss: legal but wrong endpoint/timing and no-travel paths diagnose independent facts', () => {
  const c = GLISS_CASES.guide, base = demoGlissDraft(c);
  for (const [patch, failed] of [[{stopMidi: 45}, ['endpoint']], [{startTick: 5}, ['timing']],
    [{stopMidi: c.sourceMidi}, ['endpoint', 'continuity']]]) {
    const grade = gradeGliss(c, {...base, ...patch});
    assert.equal(grade.ready, true);
    assert.equal(grade.passed, false);
    assert.deepEqual(grade.checks.filter(x => !x.pass).map(x => x.id), failed);
  }
  for (const patch of [{stopMidi: c.range[1] + 1}, {stopMidi: '46'}, {startTick: 8, endTick: 8}, {mode: 'fake'},
    {stopMidi: Infinity}, {startTick: -1}, {endTick: 342}]) {
    const draft = {...base, ...patch};
    const rendered = glissPlan(c, draft);
    assert.equal(rendered.travel, null);
    assert.equal(rendered.voices.length, 1);
    assert.equal(rendered.voices[0].startMidi, c.sourceMidi);
    assert.equal(gradeGliss(c, draft).passed, false);
  }
  for (const none of [null, undefined, [], emptyGlissDraft()]) assert.equal(gradeGliss(c, none).ready, false);
});

test('timpani gliss: exhaustive editor grid has exactly one pass per score; no borrowed transfer receipt', () => {
  for (const id of labels) {
    const c = GLISS_CASES[id], passed = [];
    for (const startTick of c.startOptions) for (const endTick of c.endOptions) {
      for (const {midi: stopMidi} of c.pitchOptions) for (const mode of GLISS_MODES) {
        const draft = {startTick, endTick, stopMidi, mode};
        if (gradeGliss(c, draft).passed) passed.push(draft);
      }
    }
    assert.deepEqual(passed, [demoGlissDraft(c)]);
  }
  assert.equal(gradeGliss('transfer', demoGlissDraft('guide')).passed, false);
});
