import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addObservation, emptyCapture, frameSizeFor, getStudy, grade, observePitchFrame, referencePlan,
} from '../src/sightsinging-phrase-model.js';

const SHEETS = {
  guide: { meter:'4/4', end:2750, notes:[[60,750,1250],[65,1750,2250]], rest:[1250,1750] },
  transfer: { meter:'6/8', end:3240, notes:[[57,540,1080],[64,1080,1440],[62,1980,2700]], rest:[1440,1980] },
};

const n = 4096;
const f = (midi) => 440 * 2 ** ((midi - 69) / 12);
const at = (ms, midi) => .12 * Math.sin(2 * Math.PI * f(midi) * ms / 1000);
const sineTrack = (notes) => (ms) => {
  const event = notes.find(([,start,end]) => ms >= start && ms < end);
  return event ? at(ms,event[0]) : 0;
};

function fixture(id, sampleRate, input = sineTrack(SHEETS[id].notes), drop = () => false) {
  const { end } = SHEETS[id];
  let capture = emptyCapture(id), elapsed = 0;
  const buffer = new Float32Array(n);
  for (let cursor = 0; elapsed < end; cursor += n) {
    const from = 1000 * cursor / sampleRate;
    elapsed = 1000 * (cursor + n) / sampleRate;
    const center = .5 * (from + elapsed);
    if (drop(center,cursor)) continue;
    for (let i=0; i<n; i++) buffer[i] = input(1000 * (cursor + i)/sampleRate);
    const observed = observePitchFrame(buffer,sampleRate);
    assert.ok(observed, 'valid generator produced invalid frame');
    capture = addObservation(id,capture,center,observed);
    // A real adapter can clear its ephemeral PCM immediately. The assessment
    // can refer only to the retained scalar observation.
    buffer.fill(0);
  }
  return { capture, elapsed, got: grade(id,capture,elapsed) };
}

test('original two score forms and reference plans use exact nonoverlapping note clocks and explicit rests', () => {
  for (const [id,expected] of Object.entries(SHEETS)) {
    const study = getStudy(id);
    const reference = referencePlan(id);
    assert.deepEqual([study.meter,study.durationMs,study.frameSize,study.observationMaxGapMs],
      [expected.meter,expected.end,4096,97]);
    assert.deepEqual(study.notes.map(({midi,atMs,endMs})=>[midi,atMs,endMs]),expected.notes);
    assert.deepEqual(study.rests.map(({atMs,endMs})=>[atMs,endMs]),[expected.rest]);
    assert.deepEqual(reference,{ id,durationMs:expected.end,events:study.notes });
    assert.ok(reference.events.every(({ atMs, endMs }) => endMs <= expected.rest[0] || atMs >= expected.rest[1]));
    assert.ok(Object.isFrozen(reference.events[0]));
  }
});

test('actual generated matching waveforms pass both original phrases across four exact native block timings', () => {
  for (const rate of [44100,48000,88200,96000]) for (const [id,expected] of Object.entries(SHEETS)) {
    assert.equal(frameSizeFor(rate),4096);
    const {got} = fixture(id,rate);
    assert.deepEqual([got.status,got.completed,got.coverage,got.pitch,got.occupancy,got.onset,got.release,got.rest,got.edgesQuiet,got.passed],
      ['pass',true,true,true,true,true,true,true,true,true],id+' '+rate);
    got.notes.forEach(({onsetRangeMs,releaseRangeMs,observedFrames},i) => {
      for (const [range,point] of [[onsetRangeMs,expected.notes[i][1]],[releaseRangeMs,expected.notes[i][2]]]) {
        assert.strictEqual(range.length,2);
        assert.ok(range[0] < range[1] && range.every((value)=>Math.abs(value-point)<=140));
      }
      assert.ok(observedFrames>=2);
    });
    if(id==='transfer') {
      assert.deepEqual(got.notes[0].releaseRangeMs,got.notes[1].onsetRangeMs);
      if (rate===44100||rate===48000) {
        const [lo,hi]=got.notes[0].releaseRangeMs;
        assert.ok(hi-lo > 160, 'transitional shared harmonic was not treated as one bounded ambiguous block');
      }
    }
  }
});

test('actual incorrect attack, incorrect octave, and interrupted sustained presence are different from correct pitch', () => {
  const {got: early} = fixture('guide',48000,sineTrack([[60,550,1250],[65,1750,2250]]));
  assert.ok(early.coverage&&early.pitch&&early.occupancy&&early.release&&early.rest);
  assert.equal(early.notes[0].onset,false);
  assert.equal(early.passed,false);
  const {got: late} = fixture('guide',48000,sineTrack([[60,750,1250],[65,1750,2460]]));
  assert.ok(late.coverage&&late.pitch&&late.occupancy&&late.onset&&late.rest);
  assert.equal(late.notes[1].release,false);
  assert.equal(late.passed,false);
  const {got: octave} = fixture('guide',48000,sineTrack([[72,750,1250],[77,1750,2250]]));
  assert.ok(octave.coverage&&octave.occupancy&&octave.onset&&octave.release&&octave.rest);
  assert.equal(octave.pitch,false);
  assert.equal(octave.passed,false);
  const alteredCore = sineTrack(SHEETS.transfer.notes);
  const {got: broken} = fixture('transfer',48000,(ms)=>ms>=715&&ms<870 ? 0 : alteredCore(ms));
  assert.ok(broken.coverage&&broken.pitch&&broken.onset&&broken.release&&broken.rest);
  assert.equal(broken.notes[0].matchingFrames,4);
  assert.equal(broken.notes[0].observedFrames,5);
  assert.equal(broken.occupancy,false);
  assert.equal(broken.passed,false);
});

test('correctly timed phrase cannot pass with an actually sounding or unresolved central rest', () => {
  const intact = sineTrack(SHEETS.transfer.notes);
  let seed = 19;
  const pseudoNoise = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return (seed / 2**32 - .5) * .20;
  };
  for (const foreign of [(ms)=>at(ms,59), ()=>.20, pseudoNoise]) {
    const {got} = fixture('transfer',48000,(ms)=>ms>=1650&&ms<1770 ? foreign(ms) : intact(ms));
    assert.ok(got.coverage&&got.pitch&&got.occupancy&&got.onset&&got.release);
    assert.equal(got.rest,false);
    assert.equal(got.passed,false);
    assert.ok(got.rests[0].quietFrames<got.rests[0].observedFrames);
  }
});

test('single missing high-rate block, missing original start, and missing tail cannot manufacture quiet or continuous support', () => {
  const {got: missing} = fixture('guide',96000,undefined,(center)=>center>=1480&&center<1522);
  assert.ok(missing.completed);
  assert.equal(missing.status,'inconclusive');
  assert.equal(missing.coverage,false);
  assert.equal(missing.rest,false);
  assert.equal(missing.passed,false);
  const {got: noStart} = fixture('guide',48000,undefined,(_,cursor)=>cursor===0);
  assert.ok(noStart.completed&&noStart.rest);
  assert.equal(noStart.coverage,false);
  assert.equal(noStart.passed,false);
  const {got: noEnd} = fixture('guide',48000,undefined,(center)=>center>2720);
  assert.ok(noEnd.completed&&noEnd.rest);
  assert.equal(noEnd.coverage,false);
  assert.equal(noEnd.passed,false);
});

test('silence, untrusted summaries, suspended time and exact sample boundaries fail closed', () => {
  const {capture,elapsed,got:silent} = fixture('guide',44100,()=>0);
  assert.equal(silent.status,'inconclusive');
  assert.ok(silent.coverage&&silent.rest);
  assert.equal(silent.passed,false);
  assert.equal(grade('guide',capture,2749).status,'incomplete');
  assert.equal(grade('guide',capture,elapsed-1).status,'incomplete');
  assert.equal(grade('guide',emptyCapture('guide'),2750).status,'inconclusive');
  assert.equal(grade('transfer',capture,3240),null);
  const valid = observePitchFrame(new Float32Array(n),48000);
  const width = 1000*n/48000;
  const start = emptyCapture('guide');
  assert.strictEqual(addObservation('guide',start,width/2,{...valid}),start);
  const first=addObservation('guide',start,width/2,valid);
  assert.equal(first.observedFrames,1);
  assert.strictEqual(addObservation('guide',first,1.5*width,valid),first);
  assert.strictEqual(addObservation('guide',first,width/3,observePitchFrame(new Float32Array(n),48000)),first);
  assert.strictEqual(addObservation('guide',first,width*1.5,observePitchFrame(new Float32Array(n),44100)),first);
  assert.strictEqual(addObservation('guide',first,width*1.45,observePitchFrame(new Float32Array(n),48000)),first);
});

test('quiet needs real low raw-energy support; DC, a single spike, clipping and malformed audio are not quiet', () => {
  const clean=new Float32Array(n);
  assert.deepEqual(Object.keys(observePitchFrame(clean,48000)).sort(),['confidence','frameMs','frequencyHz','kind','sampleRate']);
  assert.equal(observePitchFrame(clean,48000).kind,'quiet');
  assert.equal(observePitchFrame(clean.fill(.22),48000).kind,'unresolved');
  clean.fill(0);clean[44]=.12;
  assert.equal(observePitchFrame(clean,48000).kind,'unresolved');
  clean[45]=1;
  assert.equal(observePitchFrame(clean,48000).kind,'unresolved');
  clean[45]=NaN;
  assert.equal(observePitchFrame(clean,48000),null);
  assert.equal(observePitchFrame(new Float32Array(8192),48000),null);
  assert.equal(frameSizeFor(32000),null);
  assert.equal(frameSizeFor(192000),null);
});

test('two sustained third-pitch blocks are not erased to simulate a shared transfer boundary', () => {
  const {got} = fixture('transfer',48000,sineTrack([[57,540,975],[55,975,1188],[64,1188,1440],[62,1980,2700]]));
  assert.ok(got.coverage&&got.rest);
  assert.equal(got.passed,false);
  assert.equal(got.notes[0].release,false);
  assert.equal(got.notes[1].onset,false);
});
