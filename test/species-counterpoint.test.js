import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUNDS, RULES, SOURCES, scoreSlots, emptyDraft, pitchOptions, grade, auditionPlan,
} from '../src/species-counterpoint-model.js';

// Original authored answers are test data only. The runtime contains only the cantus material,
// public pitch bank, timing and rubric; it never schedules this file or replaces a blank draft.
const examples = {
  guideFirst: [
    [55,60,59,59,60,64,59,60],
    [60,67,65,62,62,60,59,60],
  ],
  transferFirst: [
    [62,66,69,67,66,69,71,69,67],
    [67,64,64,71,69,64,66,69,67],
  ],
  guideThird: [
    [60,62,64,62,60,64,62,60,65,64,67,65,64,62,60,59,57,62,60,59,60,55,57,55,57,55,57,59,60],
    [55,57,59,60,55,57,55,57,59,60,59,60,59,60,57,59,60,57,62,60,64,59,60,55,57,59,60,59,60],
  ],
  transferThird: [
    [62,64,67,64,66,69,71,69,64,66,62,64,66,67,66,64,66,67,64,66,67,72,71,69,74,72,71,67,69,67,71,69,67],
    [67,71,69,71,72,71,72,74,76,78,74,76,78,74,76,74,71,69,71,74,76,79,76,72,74,72,71,67,69,67,71,69,67],
  ],
};
const { guideFirst, transferFirst, guideThird, transferThird } = ROUNDS;
const consonances = new Set([0, 3, 4, 7, 8, 9]);
const consonant = (high, low) => high > low && consonances.has((high - low) % 12);
const has = (gradeResult, code, at) =>
  gradeResult.issues.some(x => x.code === code && (at === undefined || x.indices.includes(at)));
const swap = (draft, a, b) => { const out = draft.slice(); [out[a], out[b]] = [out[b], out[a]]; return out; };
const bag = a => a.slice().sort((i, j) => i - j);
const eps = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} !== ${b}`);

test('two published pedagogy anchors, original immutable source shapes, genuinely different key/cantus/tempo/cadence', () => {
  assert.match(SOURCES.first, /firstSpecies\.html$/);
  assert.match(SOURCES.third, /thirdSpecies\.html$/);
  assert.match(RULES.third.join(' '), /不使用.*转音/);
  assert.deepEqual(guideFirst.cantus, [48,52,50,55,53,52,50,48]);
  assert.deepEqual(transferFirst.cantus, [55,57,60,59,62,60,59,54,55]);
  assert.equal(guideThird.cantus, guideFirst.cantus);
  assert.equal(transferThird.cantus, transferFirst.cantus);
  assert.equal(guideFirst.cantus.at(-1) - guideFirst.cantus.at(-2), -2); // re–do
  assert.equal(transferFirst.cantus.at(-1) - transferFirst.cantus.at(-2), 1); // ti–do
  assert.notEqual(guideFirst.tempo, transferFirst.tempo);
  assert.ok(Object.isFrozen(guideFirst.cantus));
  assert.throws(() => { guideFirst.cantus[0] = 69; }, TypeError);
  const offsetGuide = guideFirst.cantus.map(midi => midi + 7);
  assert.notDeepEqual(transferFirst.cantus.slice(0, offsetGuide.length), offsetGuide);
});

test('correct 1:1 vs 4:1 projection, last note whole, no candidate prefills or grade metadata', () => {
  for (const [key, round] of Object.entries(ROUNDS)) {
    const slots = scoreSlots(round), third = round.species === 'third';
    assert.equal(slots.length, { guideFirst:8, transferFirst:9, guideThird:29, transferThird:33 }[key]);
    assert.ok(Object.isFrozen(slots));
    assert.deepEqual(emptyDraft(round), Array(slots.length).fill(null));
    assert.equal(new Set(slots.map(x => x.at)).size, slots.length);
    for (const s of slots) {
      assert.deepEqual(Object.keys(s), ['i','bar','beat','at','length','cantusMidi']);
      assert.equal(s.at, 4 * s.bar + s.beat);
      assert.equal(s.cantusMidi, round.cantus[s.bar]);
      assert.equal(s.length, third && s.bar < round.bars - 1 ? 1 : 4);
    }
    assert.equal(slots.at(-1).at + slots.at(-1).length, round.bars * 4);
    assert.deepEqual(Object.keys(round), ['id','kind','species','key','tonic','tempo','range','cantus','bars']);
    assert.ok(pitchOptions(round).some(({ midi }) => !consonant(midi, round.cantus[0])), 'bank must not reveal legal first note');
    assert.ok(pitchOptions(round).every(({ midi }) => midi >= round.range[0] && midi <= round.range[1]));
    assert.equal(grade(round, emptyDraft(round)).pass, false);
  }
  assert.deepEqual(pitchOptions(guideFirst), pitchOptions(guideThird));
  assert.deepEqual(pitchOptions(transferFirst), pitchOptions(transferThird));
  assert.equal(pitchOptions(transferThird).find(p => p.midi === 66).name, 'F♯4');
  assert.equal(pitchOptions(transferThird).some(p => p.midi === 65), false);
});

test('two meaningfully different genuine authorings in every species and key, not an exemplar matcher', () => {
  for (const [id, verdict] of Object.entries(examples)) {
    const round = ROUNDS[id];
    assert.ok(verdict[0].filter((midi,i) => midi !== verdict[1][i]).length >= (round.species === 'third' ? 20 : 5));
    for (const line of verdict) {
      const result = grade(round, line);
      assert.equal(result.pass, true, JSON.stringify([id, result.issues]));
      assert.deepEqual(result.issues, []);
      assert.ok(Object.values(result.checks).every(Boolean));
      if (round.species === 'third') {
        assert.ok(result.counts.doubleNeighbor >= 1);
        assert.ok(result.counts.single >= 1);
      } else {
        assert.deepEqual(result.figures, []);
        assert.ok(line.every((p, i) => consonant(p, round.cantus[i])));
      }
    }
  }
});

test('cadences reverse the independent upper motion with the cantus; pure final sonority and no borrowed guide finish', () => {
  for (const id of ['guideFirst','transferFirst','guideThird','transferThird']) {
    const round = ROUNDS[id], good = examples[id][0];
    assert.equal(good.at(-1) - round.cantus.at(-1), 12);
    assert.equal(good.at(-1) - good.at(-2), id.startsWith('guide') ? 1 : -2);
    const foil = good.slice(); foil[foil.length - 2] = good.at(-1) + (id.startsWith('guide') ? 2 : -1);
    const scored = grade(round, foil);
    assert.equal(scored.pass, false);
    assert.equal(scored.checks.cadence, false);
    assert.ok(has(scored, 'contrary-final-step', foil.length - 2));
    const wrongFinal = good.slice(); wrongFinal[wrongFinal.length - 1] = good.at(-1) + 7;
    assert.ok(has(grade(round, wrongFinal), 'closing-octave', good.length - 1));
  }
});

test('third-species distinguishes both single dissonance motions, including beat 3 and the actual new bass at a barline', () => {
  const line = examples.guideThird[0], result = grade(guideThird, line);
  assert.ok(result.figures.some(x => x.type === 'passing' && x.dissonant[0] === 6));
  assert.ok(result.figures.some(x => x.type === 'neighbor' && x.dissonant[0] === 19));
  const figure = result.figures.find(x => x.type === 'passing' && x.dissonant[0] === 3);
  assert.deepEqual(figure.indices, [2,3,4]);
  assert.equal(scoreSlots(guideThird)[3].cantusMidi, 48);
  assert.equal(scoreSlots(guideThird)[4].cantusMidi, 52);
  // C4–B3–A3 descends stepwise. A3 is consonant with the *preceding* C3 but
  // dissonant against the *sounding* E3. An old-bar harmonic window would misgrade this.
  const wrong = line.slice(); wrong.splice(2, 3, 60, 59, 57);
  assert.equal(consonant(wrong[4], 48), true);
  assert.equal(consonant(wrong[4], 52), false);
  const audited = grade(guideThird, wrong);
  assert.ok(has(audited, 'downbeat-dissonance', 4));
  assert.ok(has(audited, 'unlicensed-weak-dissonance', 3));
  assert.equal(audited.figures.some(x => x.dissonant.includes(3)), false);
});

test('the two dissonant upper/lower auxiliaries and same-direction boundary step are both real', () => {
  const cases = [
    [guideThird, examples.guideThird[0], [8,9,10,11,12], [65,64,67,65,64]],
    [transferThird, examples.transferThird[0], [16,17,18,19,20], [66,67,64,66,67]],
  ];
  for (const [round, line, indices, actual] of cases) {
    const result = grade(round, line);
    assert.deepEqual(indices.map(i => line[i]), actual);
    const figure = result.figures.find(x => x.type === 'double-neighbor' && x.indices[0] === indices[0]);
    assert.deepEqual(figure, { type:'double-neighbor', indices, dissonant:indices.slice(1,3) });
    const bass = scoreSlots(round)[indices[0]].cantusMidi;
    assert.ok(consonant(actual[0], bass));
    assert.equal(consonant(actual[1], bass), false);
    assert.equal(consonant(actual[2], bass), false);
    assert.equal(actual[0], actual[3]);
    assert.equal(Math.sign(actual[3] - actual[2]), Math.sign(actual[4] - actual[3]));
  }
});

test('equal multiset, correct pitch count and correct cadence cannot repair a weak tone on a downbeat', () => {
  const pairs = [[guideThird, examples.guideThird[0], 1, 4], [transferThird, examples.transferThird[0], 0, 20]];
  for (const [round, original, a, b] of pairs) {
    const foil = swap(original, a, b);
    assert.deepEqual(bag(foil), bag(original));
    const result = grade(round, foil);
    assert.equal(result.pass, false);
    assert.equal(result.checks.complete, true);
    assert.equal(result.checks.pitches, true);
    assert.equal(result.checks.cadence, true);
    assert.equal(result.checks.structure, false);
    assert.ok(has(result, 'downbeat-dissonance', b));
  }
});

test('equal multiset can retain all downbeat consonances and the cadence while breaking the double-neighbor continuation', () => {
  const pairs = [[guideThird, examples.guideThird[0], 1, 12, 9], [transferThird, examples.transferThird[0], 1, 20, 17]];
  for (const [round, original, i, j, tag] of pairs) {
    const foil = swap(original, i, j);
    assert.deepEqual(bag(foil), bag(original));
    const result = grade(round, foil);
    assert.equal(result.pass, false);
    assert.equal(result.checks.structure, true);
    assert.equal(result.checks.cadence, true);
    assert.equal(result.checks.dissonance, false);
    assert.ok(has(result, 'double-neighbor-next-downbeat', j));
    assert.equal(result.figures.some(x => x.dissonant.includes(tag)), false);
  }
});

test('same pitch-count first-species foil cannot sneak a dissonance into one against one', () => {
  const actual = examples.guideFirst[0], wrong = swap(actual, 1, 2);
  assert.deepEqual(bag(wrong), bag(actual));
  const result = grade(guideFirst, wrong);
  assert.equal(result.pass, false);
  assert.equal(result.checks.cadence, true);
  assert.equal(result.checks.structure, false);
  assert.ok(has(result, 'downbeat-dissonance', 2));
});

test('fixed-source exact schedules, equal bar durations, no temporal overlap of either stem, same mix as two solos', () => {
  for (const [key, round] of Object.entries(ROUNDS)) {
    const source = examples[key][0], plan = auditionPlan(round, source);
    const lower = auditionPlan(round, source, { voices:['cantus'] });
    const upper = auditionPlan(round, source, { voices:['counterpoint'] });
    eps(plan.seconds, round.bars * 4 * 60 / round.tempo);
    for (const [which, solo, notes] of [['cantus',lower,round.cantus],['counterpoint',upper,source]]) {
      assert.deepEqual(plan.events.filter(o => o.voice === which), solo.events);
      assert.deepEqual(solo.events.map(o => o.midi), notes);
      for (let i = 0; i < solo.events.length; i++) {
        const x = solo.events[i];
        assert.equal(x.kind, 'tone'); assert.ok(x.start < x.end);
        eps(x.hz, 440 * 2 ** ((x.midi - 69) / 12));
        eps(x.start, x.at * plan.secondsPerTick);
        eps(x.end - x.start, x.length * plan.secondsPerTick);
        eps(x.end, solo.events[i+1]?.start ?? plan.seconds);
        if (which === 'cantus') assert.equal(x.length, 4);
        else assert.equal(x.length, scoreSlots(round)[i].length);
      }
    }
    assert.deepEqual(auditionPlan(round, examples[key][1], {voices:['cantus']}), lower);
    assert.equal(auditionPlan(round, [], {voices:['counterpoint']}).events.length, 0);
    assert.equal(auditionPlan(round).events.length, round.bars);
  }
});

test('partial, malformed, nonkey and timing-shaped injection cannot add an upper event or earn grade', () => {
  const draft = emptyDraft(transferThird);
  draft[1] = 64; // player's one audible note, no timing supplied
  draft[2] = 65; // F natural not in the G-major pitch bank
  draft[3] = { midi: 66, at: 0, length: 4 };
  const result = grade(transferThird, draft);
  assert.equal(result.pass, false);
  assert.equal(result.checks.complete, false);
  assert.equal(result.checks.pitches, false);
  assert.ok(has(result, 'out-of-key-or-range', 2));
  assert.ok(has(result, 'out-of-key-or-range', 3));
  const notes = auditionPlan(transferThird, draft, { voices:['counterpoint'] }).events;
  assert.equal(notes.length, 1);
  assert.deepEqual([notes[0].midi, notes[0].at, notes[0].length], [64,1,1]);
  assert.equal(grade(transferThird, [...examples.transferThird[0], 74]).pass, false);
  assert.throws(() => auditionPlan(transferThird, draft, { voices:['answer'] }), RangeError);
  assert.throws(() => scoreSlots({...transferThird, cantus:[69]}), RangeError);
});
