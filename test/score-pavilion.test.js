import test from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES, beatLength, hz, scoreReading, staffRests, staffStep } from '../src/score-pavilion-model.js';

const inputs = (phrase, base = 10) => phrase.notes.map(({ pitch, at }) => ({ pitch, at: base + at * beatLength(phrase) }));
test('novel score shifts the key, includes F sharp and opens on bass', () => {
  assert.equal(PHRASES.transfer.tonic, 'G');
  assert.equal(PHRASES.transfer.notes[0].staff, 'bass');
  assert.ok(PHRASES.transfer.notes.some(({ pitch }) => pitch === 66));
  assert.notEqual(PHRASES.transfer.tempo, PHRASES.guided.tempo);
  assert.equal(hz(69), 440);
});
test('standard clefs and rest fill produce complete independent staves', () => {
  assert.equal(staffStep(60, 'treble'), -2);
  assert.equal(staffStep(43, 'bass'), 0);
  assert.equal(staffStep(66, 'treble'), 1);
  for (const phrase of Object.values(PHRASES)) {
    for (const staff of ['treble','bass']) {
      const contents = [...phrase.notes.filter((n) => n.staff === staff), ...staffRests(phrase, staff)]
        .sort((a,b) => a.at-b.at);
      let cursor = 0;
      for (const n of contents) { assert.equal(n.at,cursor); cursor += n.dur; }
      assert.equal(cursor,8);
    }
  }
});
test('relative-onset grading anchors the first note, does not grade start delay', () => {
  for (const phrase of Object.values(PHRASES)) for(const start of [2.9,14,200]){
    const result = scoreReading(phrase, inputs(phrase,start));
    assert.equal(result.pitchHits,8);
    assert.equal(result.timeHits,7);
    assert.equal(result.passed,true);
    assert.equal(result.details[0].anchor,true);
  }
});
test('wrong pitch and late onset affect distinct metrics', () => {
  const phrase = PHRASES.transfer;
  const performance = inputs(phrase);
  performance[1].pitch++;
  performance[3].at += .22 * beatLength(phrase);
  const result = scoreReading(phrase, performance);
  assert.equal(result.pitchHits,7);
  assert.equal(result.timeHits,6);
  assert.equal(result.details[1].timeOk,true);
  assert.equal(result.details[3].pitchOk,true);
  assert.ok(result.details[3].errorMs > 0);
});
test('ignores extra onset when a closer hit maps to the same score slot', () => {
  const phrase = PHRASES.guided;
  const performance = inputs(phrase);
  performance.push({ pitch: 60, at: performance[4].at - .11 });
  const result = scoreReading(phrase, performance);
  assert.equal(result.extras,1);
  assert.equal(result.pitchHits,8);
  assert.equal(result.timeHits,7);
  assert.equal(scoreReading(phrase, []).passed,false);
});

test('pitch-order credit survives a performance at the wrong speed', () => {
  const phrase = PHRASES.guided;
  const rapid = phrase.notes.map(({ pitch }, i) => ({ pitch, at: 10 + i * .01 }));
  const result = scoreReading(phrase, rapid);
  assert.equal(result.pitchHits, 8);
  assert.equal(result.timeHits, 0);
  assert.equal(result.extras, 0);
  assert.equal(result.passed, false);
});
