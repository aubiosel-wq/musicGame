import assert from 'node:assert/strict';
import test from 'node:test';
import {LESSONS,INPUTS,transformed,gradeContinuation,cuePlayback,recoveryPlayback,motifPlayback,tonicPlayback,noteName,noteHz} from '../src/inner-hearing-lab-model.js';
const {guide,transfer}=LESSONS;
test('normal and retrograde motifs have uniquely forced chromatic transpositions from their given anchors',()=>{
 const a=transformed(guide),b=transformed(transfer);
 assert.deepEqual(a.pitches,[74,76,78,81]);assert.equal(a.delta,7);
 assert.deepEqual(b.pitches,[79,74,77,72]);assert.equal(b.delta,12);
 assert.deepEqual(a.intervals,[2,2,3]);assert.deepEqual(b.intervals,[-5,3,-5]);
 assert.equal(noteName(transfer.anchor.pitch),'G5');assert.equal(noteHz(69),440);
 for(const x of [a,b])assert.ok(x.answer.every(n=>INPUTS.includes(n)));
});
test('held-out changes key, motif, rhythmic contour, answer and order of approach chords',()=>{
 assert.notEqual(guide.key,transfer.key);assert.notEqual(guide.bpm,transfer.bpm);
 assert.notDeepEqual(guide.template,transfer.template);assert.notDeepEqual(guide.slots,transfer.slots);
 assert.notEqual(guide.cadence,transfer.cadence);
 assert.ok(transformed(transfer).answer.every(n=>!transformed(guide).answer.includes(n)));
 assert.equal(guide.reverse,false);assert.equal(transfer.reverse,true);
});
test('cue has no scheduled target, guide click, accompaniment, or lingering envelope anywhere in the silence',()=>{
 for(const l of [guide,transfer]){
  const p=cuePlayback(l),[start,end]=l.gap,hidden=transformed(l).answer;
  assert.notEqual(p.events.length,0);
  assert.equal(p.events.some(e=>e.at<end&&e.at+e.len>start),false);
  assert.equal(p.events.some(e=>hidden.includes(e.pitch)),false);
  assert.ok(p.events.every(e=>e.len>0&&e.at>=0&&e.at+e.len<=p.beats));
  assert.ok(l.slots.every(([at,len])=>at>=start&&at+len<=end));
  assert.ok(p.events.some(e=>e.at===end));
 }
});
test('only explicit recovery serializes the three target notes and their original score slots',()=>{
 for(const l of [guide,transfer]){
  const cue=cuePlayback(l),a=transformed(l).answer,full=recoveryPlayback(l,a),[s,e]=l.gap;
  assert.equal(full.events.length,cue.events.length+3);
  assert.equal(full.beats,cue.beats);
  assert.deepEqual(full.events.filter(n=>n.at>=s&&n.at<e).map(n=>[n.at,n.len,n.pitch]),l.slots.map(([at,len],i)=>[at,len,a[i]]));
  const guessed=recoveryPlayback(l,[60,null,71]);
  assert.deepEqual(guessed.events.filter(n=>n.at>=s&&n.at<e).map(n=>n.pitch),[60,71]);
 }
});
test('tonic and motif replay are separate, do not add target notes, and keep original motif timing',()=>{
 for(const l of [guide,transfer]){
  const ref=tonicPlayback(l),p=motifPlayback(l),hidden=transformed(l).answer;
  assert.equal(ref.events[0].pitch,l.tonic);
  assert.ok([...ref.events,...p.events].every(n=>!hidden.includes(n.pitch)));
  assert.equal(p.events[0].at,0);assert.equal(p.events.length,4);
  assert.deepEqual(p.events.map(n=>n.pitch),l.template.map(n=>n.pitch));
 }
});
test('output grader rejects a missing octave or scrambled fill instead of grading internal experience',()=>{
 const a=transformed(guide).answer;
 assert.equal(gradeContinuation(guide,a).pass,true);
 assert.equal(gradeContinuation(guide,[a[0]-12,a[1],a[2]]).correct,2);
 assert.equal(gradeContinuation(guide,[a[2],a[0],a[1]]).correct,0);
 assert.equal(gradeContinuation(guide,[a[0],null,a[2]]).complete,false);
 assert.equal(gradeContinuation(transfer,a).correct,0);
});
