import test from 'node:test';
import A from 'node:assert/strict';
import {
  COMMON_TONE_CASES, COMMON_TONE_MODES, newCommonToneDraft, setCommonToneChoice,
  gradeCommonToneDraft, planCommonToneDraft,
} from '../src/common-tone-bridge-model.js';

const route = (first, second, modes = ['tie', 'tie']) => ({ voicings: [first, second], modes });
const winners = {
  guide: [
    'g-middle-a/g-end-a', 'g-middle-a/g-end-b', 'g-middle-a/g-end-hold',
    'g-middle-b/g-end-b', 'g-middle-b/g-end-hold', 'g-middle-b/g-end-double',
  ],
  transfer: ['t-middle-a/t-end-a', 't-middle-b/t-end-b', 't-middle-b/t-end-hold'],
};
const pitchesAt = (events, time) =>
  events.filter(event => event.startMs <= time && time < event.endMs).map(event => event.midi).sort((a, b) => a - b);
const spansFor = (events, midi) =>
  events.filter(event => event.midi === midi).map(event => [event.startMs, event.endMs]);

test('an exact common note is judged by absolute MIDI; either seam may instead reattack', () => {
  const d = route('g-middle-a', 'g-end-a');
  const correct = gradeCommonToneDraft('guide', d);
  A.equal(correct.ready, true);
  A.equal(correct.passed, true);
  A.deepEqual(correct.seams.map(x => [x.boundaryMs, x.sharedMidi, x.continuedMidi, x.reattackedMidi]),
    [[480, [55], [55], []], [960, [64], [64], []]]);
  for (const i of [0, 1]) {
    const alt = setCommonToneChoice('guide', d, 'mode', i, 'reattack');
    const r = gradeCommonToneDraft('guide', alt);
    A.equal(r.ready, true);
    A.equal(r.passed, false);
    A.deepEqual(r.seams.map(seam => seam.identityOk), [true, true]);
    A.equal(r.seams[i].articulationOk, false);
    A.deepEqual(r.seams[i].reattackedMidi, correct.seams[i].sharedMidi);
    A.deepEqual(r.seams[i].continuedMidi, []);
    A.equal(r.seams[1 - i].articulationOk, true);
    A.deepEqual(d.modes, ['tie', 'tie']);
  }
});

test('the same pitch-class set an octave up is not a common actual note in either case', () => {
  for (const [caseId, first, end, classes] of [
    ['guide', 'g-middle-octave', 'g-end-a', [0, 1, 7]],
    ['transfer', 't-middle-octave', 't-end-a', [3, 8, 9]],
  ]) {
    const d = route(first, end);
    const plan = planCommonToneDraft(caseId, d);
    A.deepEqual(plan.stations[1], plan.stations[0].map(midi => midi + 12));
    const seam = gradeCommonToneDraft(caseId, d).seams[0];
    A.deepEqual(seam.sharedPitchClasses, classes);
    A.deepEqual(seam.sharedMidi, []);
    A.deepEqual(seam.continuedMidi, []);
    A.equal(seam.identityOk, false);
    A.equal(seam.articulationOk, false);
    A.match(seam.identityFeedback, /音类.*八度/);
  }
});

test('two exact common tones can actually be tied yet violate the local count', () => {
  for (const [caseId, d, index, shared] of [
    ['guide', route('g-middle-double', 'g-end-a'), 0, [48, 55]],
    ['guide', route('g-middle-a', 'g-end-double'), 1, [50, 55]],
    ['transfer', route('t-middle-double', 't-end-a'), 0, [45, 56]],
    ['transfer', route('t-middle-a', 't-end-double'), 1, [51, 56]],
  ]) {
    const result = gradeCommonToneDraft(caseId, d);
    A.equal(result.passed, false);
    A.deepEqual(result.seams[index].sharedMidi, shared);
    A.deepEqual(result.seams[index].continuedMidi, shared);
    A.equal(result.seams[index].identityOk, false);
    A.equal(result.seams[index].articulationOk, true);
  }
});

test('a held note can occupy all three stations as one half-open event, not a retrigger twice', () => {
  for (const [caseId, d, midi, step] of [
    ['guide', route('g-middle-a', 'g-end-hold'), 55, 480],
    ['transfer', route('t-middle-a', 't-end-a'), 56, 620],
    ['transfer', route('t-middle-b', 't-end-hold'), 45, 620],
  ]) {
    A.equal(gradeCommonToneDraft(caseId, d).passed, true);
    const plan = planCommonToneDraft(caseId, d);
    A.equal(plan.durationMs, 3 * step);
    A.deepEqual(spansFor(plan.events, midi), [[0, 3 * step]]);
    for (const i of [0, 1, 2]) {
      A.deepEqual(pitchesAt(plan.events, i * step), plan.stations[i]);
      A.deepEqual(pitchesAt(plan.events, (i + 1) * step - 1), plan.stations[i]);
    }
    A.deepEqual(pitchesAt(plan.events, 3 * step), []);
    const alt = setCommonToneChoice(caseId, d, 'mode', 1, 'reattack');
    A.deepEqual(spansFor(planCommonToneDraft(caseId, alt).events, midi), [[0, 2 * step], [2 * step, 3 * step]]);
  }
});

test('all legal and incomplete selections are classified, with several solutions per case', () => {
  let drafts = 0, complete = 0;
  for (const [caseId, subject] of Object.entries(COMMON_TONE_CASES)) {
    const yes = [];
    const options = subject.choices.map(choices => [null, ...choices.map(x => x.id)]);
    for (const first of options[0]) for (const second of options[1])
      for (const one of [null, ...COMMON_TONE_MODES]) for (const two of [null, ...COMMON_TONE_MODES]) {
        drafts++;
        const d = route(first, second, [one, two]);
        const result = gradeCommonToneDraft(caseId, d);
        const plan = planCommonToneDraft(caseId, d);
        const ready = Boolean(first && second && one && two);
        A.equal(result.ready, ready);
        A.equal(Boolean(plan), ready);
        if (!ready) { A.equal(result.passed, false); continue; }
        complete++;
        A.deepEqual(plan.seams, result.seams);
        A.deepEqual(plan.events, [...plan.events].sort((a, b) => a.startMs - b.startMs || a.midi - b.midi));
        A.ok(plan.events.every(event => event.startMs >= 0 && event.endMs <= plan.durationMs && event.endMs > event.startMs));
        for (const [i, x] of plan.stations.entries()) {
          A.deepEqual(pitchesAt(plan.events, i * subject.stepMs), x);
          A.deepEqual(pitchesAt(plan.events, (i + 1) * subject.stepMs - 1), x);
        }
        if (result.passed) {
          A.deepEqual(d.modes, ['tie', 'tie']);
          yes.push([first, second].join('/'));
        }
      }
    A.deepEqual(yes, winners[caseId]);
  }
  A.deepEqual([drafts, complete], [540, 160]);
});

test('invalid IDs, foreign station choices, missing selections and malformed drafts cannot obtain a plan', () => {
  const base = newCommonToneDraft();
  A.deepEqual(base, { voicings: [null, null], modes: [null, null] });
  A.equal(setCommonToneChoice('guide', base, 'voicing', 1, 'g-middle-a'), base);
  A.equal(setCommonToneChoice('guide', base, 'voice', 0, 'g-middle-a'), base);
  A.equal(setCommonToneChoice('guide', base, 'voicing', 0, 't-middle-a'), base);
  A.equal(setCommonToneChoice('guide', base, 'mode', 2, 'tie'), base);
  A.equal(setCommonToneChoice('toString', base, 'mode', 0, 'tie'), base);
  const partial = setCommonToneChoice('guide', base, 'voicing', 0, 'g-middle-a');
  A.notEqual(partial.voicings, base.voicings);
  A.equal(gradeCommonToneDraft('guide', partial).seams[0].identityOk, true);
  A.equal(gradeCommonToneDraft('guide', partial).seams[1].identityOk, false);
  A.equal(planCommonToneDraft('guide', partial), null);
  const d = route('g-middle-a', 'g-end-a');
  for (const bad of [
    { ...d, ready: true }, { ...d, modes: [,'tie'] }, { ...d, modes: ['tie','clip'] },
    { ...d, voicings: ['g-middle-a', 'g-middle-a'] }, { ...d, voicings: ['t-middle-a', 't-end-a'] }, ['tie'],
  ]) {
    A.equal(gradeCommonToneDraft('guide', bad).ready, false);
    A.equal(planCommonToneDraft('guide', bad), null);
  }
  A.equal(gradeCommonToneDraft('__proto__', d).passed, false);
  A.equal(planCommonToneDraft('__proto__', d), null);
  A.deepEqual(setCommonToneChoice('guide', partial, 'voicing', 0, null), base);
});

test('different models do not share mutable projection or an answer-key label', () => {
  const caseIds = ['guide', 'transfer'];
  for (const caseId of caseIds) {
    const c = COMMON_TONE_CASES[caseId];
    A.ok(c.starts.every(Number.isInteger) && Object.isFrozen(c.starts));
    A.ok(c.choices.flat().every(x => Object.isFrozen(x.pitches) && Object.isFrozen(x)));
    A.ok(c.choices.flat().every(x => !/(正确|错误|同音类|八度|共同音)/.test(x.label)));
    A.ok(c.choices.flat().every(x => x.pitches.length === 3 && x.pitches.every(Number.isInteger) &&
      x.pitches[0] < x.pitches[1] && x.pitches[1] < x.pitches[2]));
  }
  const d = route('g-middle-a', 'g-end-a');
  const p = planCommonToneDraft('guide', d);
  p.stations[0][0] = 35;
  p.events[0].midi = 35;
  A.deepEqual(planCommonToneDraft('guide', d).stations[0], [48, 55, 61]);
  A.equal(planCommonToneDraft('guide', d).events[0].midi, 48);
});
