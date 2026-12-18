import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRID, COACHED, TRANSFER, pitchName, parsePitch, placeNote, gradeDictation, visualReference, audioPlan,
} from '../src/ear-observatory-model.js';

test('supports chromatic pitch entry and enharmonic spelling within the editor range', () => {
  assert.equal(parsePitch('F#4'), 66);
  assert.equal(parsePitch('G♭4'), 66);
  assert.equal(parsePitch('B♭4'), 70);
  assert.equal(parsePitch('c4'), 60);
  assert.equal(parsePitch('G3'), null);
  assert.equal(parsePitch('C99'), null);
  for (let pitch = GRID.min; pitch <= GRID.max; pitch++) assert.equal(parsePitch(pitchName(pitch)), pitch);
});

test('editor admits rest, replacement, late note, accidentals; blocks overlaps and score overrun', () => {
  const a = { at: 1, pitch: 60, length: 3 };
  const b = { at: 5, pitch: 66, length: 2 };
  let work = placeNote([], a).notes;
  work = placeNote(work, b).notes;
  assert.deepEqual(work, [a, b]);
  const revised = { ...b, pitch: 70, length: 6 };
  assert.deepEqual(placeNote(work, revised).notes, [a, revised]);
  assert.match(placeNote(work, { at: 3, pitch: 60, length: 2 }).error, /重叠/);
  assert.match(placeNote(work, { at: 14, pitch: 60, length: 4 }).error, /超出/);
  assert.match(placeNote(work, { at: 14, pitch: 49, length: 1 }).error, /音高/);
});

test('coached and three held-out scores all use a valid two-bar pitch/duration grid', () => {
  assert.equal(new Set(TRANSFER.map(({ key }) => key)).size, 3);
  assert.equal(new Set(TRANSFER.map(({ timbre }) => timbre)).size, 3);
  for (const phrase of [COACHED, ...TRANSFER]) {
    let source = [];
    for (const note of phrase.notes) {
      const result = placeNote(source, note);
      assert.equal(result.error, '', phrase.id);
      source = result.notes;
    }
    assert.deepEqual(source, phrase.notes);
    const grade = gradeDictation(phrase.notes, source);
    assert.equal(grade.passed, true);
  }
});

test('grading distinguishes incorrect pitch and length from misplaced onset and extra notes', () => {
  const target = [
    { at: 0, pitch: 60, length: 2 },
    { at: 3, pitch: 64, length: 3 },
    { at: 8, pitch: 62, length: 2 },
  ];
  const answer = [
    { at: 0, pitch: 60, length: 1 },
    { at: 3, pitch: 65, length: 3 },
    { at: 9, pitch: 62, length: 2 },
  ];
  assert.deepEqual(gradeDictation(target, answer).counts, { onset: 2, pitch: 1, duration: 1, extra: 1, total: 3 });
  assert.equal(gradeDictation(target, answer).passed, false);
});

test('transfer cannot expose target events until submitted; coached shows heard prefix only', () => {
  for (const phrase of TRANSFER) for (const shown of [-1, 0, 4, 8, 15, 16]) {
    assert.deepEqual(visualReference({ coached: false, shown, submitted: false }, phrase.notes), []);
    assert.deepEqual(visualReference({ coached: false, shown, submitted: true }, phrase.notes), phrase.notes);
  }
  assert.deepEqual(visualReference({ coached: true, shown: 2, submitted: false }, COACHED.notes), COACHED.notes.slice(0, 2));
});

test('the audio clock supplies four regular count-ins then sounds written durations on the grid', () => {
  const plan = audioPlan(COACHED);
  assert.equal(plan.pickup.length, 4);
  assert.deepEqual(plan.pickup, [0, 2, 4, 6].map((beat) => beat * plan.step));
  for (const [i, event] of plan.events.entries()) {
    const note = COACHED.notes[i];
    assert.equal(event.offset, (8 + note.at) * plan.step);
    assert.equal(event.time, note.length * plan.step);
  }
  const sparse = audioPlan({ ...COACHED, notes: COACHED.notes.slice(0, 1) });
  assert.equal(sparse.duration, plan.duration);
  assert.equal(audioPlan(COACHED, false).phraseStart, 0);
});

test('a legally shifted onset does not lose the independent pitch or duration sequence',()=>{
  const target=TRANSFER[0].notes,answer=target.map(x=>x.at===13?{...x,at:12}:x);
  let draft=[];
  for(const note of answer){
    const result=placeNote(draft,note);assert.equal(result.error,'');draft=result.notes;
  }
  const grade=gradeDictation(target,draft);
  assert.equal(grade.counts.onset,6);assert.equal(grade.counts.extra,1);assert.equal(grade.passed,false);
  assert.deepEqual(grade.sequence,{pitch:7,duration:7,mode:'ordinal'});
  assert.deepEqual(gradeDictation(target,answer.filter(x=>x.at!==12)).sequence,{pitch:6,duration:6,mode:'ordered-subsequence'});
  const wrongPitch=answer.map(x=>x.at===12?{...x,pitch:x.pitch+1}:x);
  assert.deepEqual(gradeDictation(target,wrongPitch).sequence,{pitch:6,duration:7,mode:'ordinal'});
});
