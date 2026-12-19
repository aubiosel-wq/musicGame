import assert from 'node:assert/strict';
import test from 'node:test';
import { addObservation, emptyCapture, grade, observePitchFrame } from '../src/sightsinging-phrase-model.js';
import { makeSightsingingPhraseReview } from '../src/sightsinging-phrase-review.js';

const original = {
  guide: { duration:2750, notes:[[60,750,1250],[65,1750,2250]], rest:[1250,1750] },
  transfer: { duration:3240, notes:[[57,540,1080],[64,1080,1440],[62,1980,2700]], rest:[1440,1980] },
};

const rate = 48000, size = 4096;
const tone = (midi, ms) => .12 * Math.sin(2 * Math.PI * (440 * 2 ** ((midi - 69) / 12)) * ms / 1000);

function captured(id, { notes = original[id].notes, extra = () => 0, remove = () => false,
  until = original[id].duration, stopClock = null } = {}) {
  let cap = emptyCapture(id), time = 0;
  const raw = new Float32Array(size);
  for (let sample = 0; time < until; sample += size) {
    time = 1000 * (sample + size) / rate;
    const center = time - 500 * size / rate;
    if (remove(center)) continue;
    for (let i=0; i<size; i++) {
      const ms = 1000 * (sample + i) / rate;
      const note = notes.find(([,a,b]) => ms >= a && ms < b);
      raw[i] = (note ? tone(note[0],ms) : 0) + extra(ms);
    }
    cap = addObservation(id,cap,center,observePitchFrame(raw,rate));
  }
  return grade(id,cap,stopClock ?? time);
}

const mask = ({checks,observedFrames,matchingFrames,observedOnset,observedRelease}) =>
  [Object.values(checks),observedFrames,matchingFrames,observedOnset,observedRelease];
const actualBand = (range,midpointMs) => ({ fromMs:range[0], toMs:range[1], midpointMs });

test('actual final guide and transfer show exact public slots and separately copy earned software estimates', () => {
  for (const [id,score] of Object.entries(original)) {
    const report = captured(id);
    assert.equal(report.status,'pass');
    const review = makeSightsingingPhraseReview(id,report);
    assert.deepEqual([review.id,review.durationMs,review.status,review.coverage,review.timingBasis,review.next],
      [id,score.duration,'pass',true,'software-frame-centres',null]);
    assert.deepEqual(review.notes.map(({midi,startMs,endMs})=>[midi,startMs,endMs]),score.notes);
    assert.deepEqual(review.rests.map(({startMs,endMs,quiet})=>[startMs,endMs,quiet]),[[...score.rest,true]]);
    for(const [i,row] of review.notes.entries()) {
      const actual = report.notes[i];
      assert.deepEqual(row.observedOnset,actualBand(actual.onsetRangeMs,actual.onsetMs));
      assert.deepEqual(row.observedRelease,actualBand(actual.releaseRangeMs,actual.releaseMs));
      assert.deepEqual(Object.values(row.checks),[true,true,true,true]);
      assert.equal(row.matchingFrames,actual.matchingFrames);
      assert.equal(row.observedFrames,actual.observedFrames);
    }
    assert.ok(Object.isFrozen(review.notes[0].observedOnset));
  }
});

test('shared transfer switch remains a common real bracket, while other transitions are not conflated', () => {
  const report = captured('transfer');
  const review = makeSightsingingPhraseReview('transfer',report);
  const [first,second,third] = review.notes;
  assert.deepEqual(first.observedRelease,second.observedOnset);
  assert.notDeepEqual(first.observedRelease,third.observedOnset);
  assert.equal(first.endMs,second.startMs);
  assert.notEqual(second.endMs,third.startMs);
  const shifted = structuredClone(report);
  shifted.notes[1].onsetRangeMs = shifted.notes[1].onsetRangeMs.map((x)=>x+2);
  shifted.notes[1].onsetMs += 2;
  assert.equal(makeSightsingingPhraseReview('transfer',shifted),null);
});

test('failed early onset with correct pitch is a missing bracket, not a fabricated early timestamp', () => {
  const report = captured('guide',{notes:[[60,550,1250],[65,1750,2250]]});
  assert.ok(report.pitch&&report.occupancy&&report.rest&&report.release);
  assert.equal(report.onset,false);
  const review = makeSightsingingPhraseReview('guide',report);
  assert.equal(review.status,'retry');
  assert.equal(review.notes[0].observedOnset,null);
  assert.equal(review.notes[0].checks.onset,false);
  assert.ok(review.notes[0].observedRelease&&review.notes[1].observedOnset);
  assert.equal(review.notes[0].startMs,750);
  assert.deepEqual([review.next.axis,review.next.noteId],['onset','n1']);
  assert.match(review.next.text,/没有可靠的起声区间/);
  assert.ok(!/过早|太快|太慢|晚了/.test(review.next.text));
});

test('usable failures select one specific separate next practice axis instead of a general wrong-voice verdict', () => {
  const cases = [
    ['guide',{notes:[[72,750,1250],[77,1750,2250]]},'pitch','n1'],
    ['guide',{notes:[[60,750,1250],[65,1750,2460]]},'release','n2'],
    ['transfer',{notes:[[57,540,715],[57,870,1080],[64,1080,1440],[62,1980,2700]]},'occupancy','n1'],
    ['transfer',{extra:(ms)=>ms>=1650&&ms<1770?tone(59,ms):0},'rest','r1'],
  ];
  for (const [id,input,axis,focus] of cases) {
    const actual = captured(id,input);
    assert.equal(actual.status,'retry');
    const review = makeSightsingingPhraseReview(id,actual);
    assert.equal(review?.next?.axis,axis,JSON.stringify(actual));
    assert.equal(review.next.noteId??review.next.restId,focus);
    assert.ok(review.next.text.length>10);
    if(axis==='rest'){
      const [r] = review.rests;
      assert.deepEqual([r.startMs,r.endMs,r.quiet],[1440,1980,false]);
      assert.ok(r.observedFrames>r.quietFrames);
      assert.ok(review.notes.every(({ observedOnset, observedRelease }) => observedOnset&&observedRelease));
    }
  }
});

test('partial or missing observations never display bands/statistics, even with actual partial timing and rest', () => {
  const partial = captured('guide',{until:1700});
  assert.ok(partial.notes[0].onsetRangeMs&&partial.notes[0].releaseRangeMs);
  assert.equal(partial.status,'incomplete');
  const hole = captured('transfer',{remove:(center)=>center>1600&&center<1690});
  assert.ok(hole.notes[0].onsetRangeMs);
  assert.equal(hole.status,'inconclusive');
  const silence = captured('guide',{notes:[]});
  assert.ok(silence.coverage&&silence.rest);
  assert.equal(silence.status,'inconclusive');
  for(const [report,axis] of [[partial,'coverage'],[hole,'coverage'],[silence,'input']]) {
    const review = makeSightsingingPhraseReview(report.id,report);
    assert.equal(review.timingBasis,null);
    assert.equal(review.next.axis,axis);
    assert.equal(review.coverage,report.coverage);
    assert.deepEqual(review.notes.map(mask),review.notes.map(()=>[[null,null,null,null],null,null,null,null]));
    assert.ok(review.rests.every(({quiet,observedFrames,quietFrames}) =>
      quiet===null&&observedFrames===null&&quietFrames===null));
    assert.deepEqual(review.notes.map(({midi,startMs,endMs})=>[midi,startMs,endMs]),original[report.id].notes);
    assert.ok(!Object.hasOwn(review.next,'noteId')&&!Object.hasOwn(review.next,'restId'));
  }
});

test('non-finite, invented, wrong-case, inconsistent and sparse report payloads fail closed', () => {
  const good = captured('guide');
  for(const mutate of [
    (r)=>{r.notes[0].onsetRangeMs=[0,100];r.notes[0].onsetMs=50;},
    (r)=>{r.notes[0].onsetRangeMs=null;},
    (r)=>{r.notes[0].onsetMs=NaN;},
    (r)=>{r.notes[0].onsetMs+=1;},
    (r)=>{r.notes[0].onsetRangeMs.reverse();},
    (r)=>{r.notes[0].onsetRangeMs=[750,750];r.notes[0].onsetMs=750;},
    (r)=>{r.notes[0].onset=false;},
    (r)=>{r.notes[0].matchingFrames=r.notes[0].observedFrames+1;},
    (r)=>{r.coverage=false;},
    (r)=>{r.observedFrames=1e6;},
    (r)=>{delete r.notes[0];},
    (r)=>{r.rests[0].id='r0';},
    (r)=>{r.notes[0].id='n3';},
  ]) {
    const mocked = structuredClone(good);
    mutate(mocked);
    assert.equal(makeSightsingingPhraseReview('guide',mocked),null);
  }
  assert.equal(makeSightsingingPhraseReview('transfer',good),null);
  assert.equal(makeSightsingingPhraseReview('constructor',good),null);
  assert.equal(makeSightsingingPhraseReview('guide',null),null);
});

test('projection only keeps public expected fields and selected validated software evidence, detached from input', () => {
  const report = structuredClone(captured('guide'));
  report.localSessionId = 'MUST NOT COPY';
  report.notes[0].pitchName = 'MUST NOT COPY';
  report.notes[0].rawEvidence = [0,127,255];
  report.notes[0].startMs = 0;
  const review = makeSightsingingPhraseReview('guide',report);
  assert.equal(review.notes[0].startMs,750);
  assert.equal(review.notes[0].pitch,'C4');
  assert.ok(!JSON.stringify(review).includes('MUST NOT COPY'));
  assert.ok(!JSON.stringify(review).includes('rawEvidence'));
  const preserved = review.notes[0].observedOnset.fromMs;
  report.notes[0].onsetRangeMs[0] = 0;
  assert.equal(review.notes[0].observedOnset.fromMs,preserved);
  assert.throws(()=>{review.notes[0].checks.onset=false;},TypeError);
});
