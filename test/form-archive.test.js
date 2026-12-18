import test from 'node:test';
import assert from 'node:assert/strict';
import { END_TICK, GUIDE, ARCHIVES, buildSections, gradeArchive, referenceSections, sliceAudio } from '../src/form-archive-model.js';

const answer = (piece, shift = 0, rename = { A: 'D', B: 'F', C: 'B' }) => {
  const starts = piece.sections.map(({ at }, i) => i ? at + shift : 0);
  return buildSections(starts.slice(1), Object.fromEntries(starts.map((t, i) => [t, rename[piece.sections[i].label]])));
};

test('all original works use one 24-beat extent, with both ternary and rondo held out', () => {
  assert.deepEqual(new Set(ARCHIVES.map(({ sections }) => sections.length)), new Set([3, 5]));
  for (const work of [GUIDE, ...ARCHIVES]) {
    assert.equal(work.sections[0].at, 0);
    assert.equal(work.sections.at(-1).end, END_TICK);
    assert.equal(work.sections.map(({ label }) => label).join(''), work.sections.length === 3 ? 'ABA' : 'ABACA');
    assert.ok(work.notes.every(({ at, end }) => at >= 0 && end > at && end <= END_TICK));
    assert.ok(Math.abs(sliceAudio(work).duration - END_TICK * 30 / work.bpm) < 1e-12);
  }
});

test('all three narrow half-beat choices at each entrance qualify; marks outside fail', () => {
  for (const work of [GUIDE, ...ARCHIVES]) {
    for (const shift of [-1, 0, 1]) assert.ok(gradeArchive(work, answer(work, shift)).passed);
    const outside = gradeArchive(work, answer(work, 2));
    assert.equal(outside.cuts.every(({ accepted }) => accepted === null), true);
    assert.equal(outside.passed, false);
  }
});
test('listening grades identity relations, not a predetermined choice of label letters', () => {
  assert.ok(gradeArchive(GUIDE, answer(GUIDE)).passed);
  const wrong = answer(GUIDE);
  wrong.at(-1).label = wrong[1].label;
  const result = gradeArchive(GUIDE, wrong);
  assert.equal(result.cuts.every(({ accepted }) => accepted !== null), true);
  assert.ok(result.relations.some(({ correct }) => !correct));
  assert.equal(result.passed, false);
});
test('boundary duplicates, extra cuts and missed sections cannot inflate an otherwise plausible parse', () => {
  assert.equal(buildSections([0, 8, 8, -1, END_TICK], { 0: 'D', 8: 'F' }).length, 2);
  const extra = gradeArchive(GUIDE, buildSections([4, 15, 16, 32], { 0: 'A', 4: 'D', 15: 'B', 16: 'B', 32: 'A' }));
  assert.deepEqual(extra.extras, [4, 15]);
  assert.equal(extra.passed, false);
});
test('evidence compares heard musical identities only when both chosen spans align to full sections', () => {
  const both = answer(GUIDE);
  assert.deepEqual(gradeArchive(GUIDE, both, {first:0, second:32, relation:'return'}).evidence, {aligned:true,correct:true});
  assert.deepEqual(gradeArchive(GUIDE, both, {first:0, second:16, relation:'return'}).evidence, {aligned:true,correct:false});
  const wrong = buildSections([9, 16, 32], { 0: 'A', 9: 'D', 16: 'B', 32: 'A' });
  assert.deepEqual(gradeArchive(GUIDE, wrong, {first:0, second:32, relation:'return'}).evidence, {aligned:false,correct:false});
});
test('the blind scene gets no reference section geometry or labels before submit', () => {
  for (const work of ARCHIVES) {
    assert.deepEqual(referenceSections(work, false, false, false), []);
    assert.deepEqual(referenceSections(work, false, true, false), []);
    assert.equal(referenceSections(work, false, false, true), work.sections);
  }
});
test('evidence audio clips bind to the chosen temporal bounds, not source segment coordinates', () => {
  const clip = sliceAudio(GUIDE, 15, 17);
  assert.equal(clip.duration, 2 * 30 / GUIDE.bpm);
  assert.ok(clip.events.length > 0);
  assert.ok(clip.events.every(({ offset, duration }) => offset >= 0 && offset + duration <= clip.duration + 1e-10));
  assert.equal(clip.events[0].offset, 0);
});
