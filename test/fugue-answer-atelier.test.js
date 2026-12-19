import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,publicMeta,newDraft,put,grade,auditionPlan,draftScore} from '../src/fugue-answer-atelier-model.js';

const SCORES={
  guide:{meter:4,tick:250,frames:8,end:24,subject:[67,64,65,62,60],
    off:[0,2,3,4,6],support:[6,10,60],answer:[72,71,72,69,67],foil:74,second:8,
    counter:[[55,57,60,59],[64,57,62,64]],qOff:[2,3,5,6],carry:18,kind:'tonal',witness:0,
    interval:12,foilInterval:14},
  transfer:{meter:3,tick:300,frames:6,end:18,subject:[67,71,69,66,67],
    off:[0,1,2,3,4],support:[4,7,67],answer:[74,78,76,73,74],foil:72,second:6,
    counter:[[62,61,66,67],[66,61,66,59]],qOff:[1,2,3,5],carry:13,kind:'real',witness:'none',
    interval:7,foilInterval:5},
};
const pitch=(id,d,lane,slot,midi)=>put(id,d,{kind:'pitch',lane,slot,midi});
const place=(id,d,lane,at)=>put(id,d,{kind:'entry',lane,at});
const shift=(id,d,semitones)=>put(id,d,{kind:'carry-shift',semitones});
function write(id,which=0){
  const f=SCORES[id];let d=place(id,newDraft(id),'answer',f.second);
  d=place(id,d,'carry',f.carry);d=shift(id,d,5);
  d=put(id,d,{kind:'answer-kind',answerKind:f.kind});d=put(id,d,{kind:'witness',witness:f.witness});
  for(const [lane,values] of [['answer',f.answer],['counter',f.counter[which]]])
    for(const [slot,midi] of values.entries())d=pitch(id,d,lane,slot,midi);
  return d;
}
const part=(id,d,k)=>auditionPlan(id,d,{part:k}).events;
const tone=e=>[e.at,e.endTick,e.midi,e.startMs,e.endMs];

test('signed neutral public source: C and G major in distinct clocks; default draft reveals no key to the answer',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const m=publicMeta(CASES[id]),d=newDraft(id);
    assert.equal(m.key,id==='guide'?'C 大调':'G 大调');
    assert.deepEqual([m.meter,m.barCount,m.frameTicks,m.tickCount,m.eighthMs,m.durationMs],
      [f.meter,3,f.frames,f.end,f.tick,f.end*f.tick]);
    assert.deepEqual(m.subject.map(n=>[n.at,n.midi]),f.off.map((n,i)=>[n,f.subject[i]]));
    assert.deepEqual(m.counterSlots.map(n=>n.offset),f.qOff);
    assert.doesNotMatch(JSON.stringify(m),/"(?:solution|expected|witness|answerKind|allowedTender|adjusted|answerNotes)":/);
    assert.ok(Object.isFrozen(m.support)&&Object.isFrozen(d.answer));assert.equal(d.answerKind,null);assert.equal(d.witness,null);
    assert.deepEqual(d.answer,[null,null,null,null,null]);assert.deepEqual(d.counter,[null,null,null,null]);
    assert.ok(draftScore(id,d).every(e=>e.role==='subject'||e.role==='return'));
  }
});
test('the original A tonic is one sounding attack through the second entrance, and C is a real fixed octave return',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const d=write(id),a=part(id,d,'a').filter(e=>e.role==='subject'),c=part(id,d,'c');
    assert.equal(a.length,5);assert.equal(c.length,5);
    assert.deepEqual(a.at(-1)&&tone(a.at(-1)),[...f.support,f.support[0]*f.tick,f.support[1]*f.tick]);
    assert.equal(a.filter(e=>e.at===f.second).length,0);
    assert.equal(a.at(-1).sourceId,'s4');assert.ok(a.at(-1).at<f.second&&a.at(-1).endTick>f.second);
    assert.deepEqual(c.map(n=>[n.at,n.midi,n.sourceId]),f.off.map((m,i)=>[2*f.frames+m,f.subject[i]+12,'s'+i]));
  }
});
test('both original counterpoint realizations pass each local case under actual sounding upper/lower order',()=>{
  for(const [id,f] of Object.entries(SCORES))for(const i of [0,1]){
    const d=write(id,i),g=grade(id,d,{evidence:'playback-comparison'});
    assert.equal(g.pass,true,JSON.stringify(g.issues));
    assert.equal(g.evidence,'playback-comparison');assert.equal(g.hearingVerified,false);assert.equal(g.performanceMeasured,false);
    assert.equal(g.answer.kind,f.kind);assert.equal(g.answer.witness,f.witness);
    assert.deepEqual(g.answer.actualAlteredSlots,id==='guide'?[0]:[]);
    assert.deepEqual([g.answer.entryBassMidi,g.answer.entryTopMidi,g.answer.onsetInterval],[f.support[2],f.answer[0],f.interval]);
    assert.ok(g.second.rows.every(r=>r.upperMidi>r.bassMidi)&&g.third.rows.every(r=>r.upperMidi>r.bassMidi));
  }
});
test('the real and tonal pitch-only counterexamples sound different without changing a single onset, count or source note',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const d=write(id),foil=pitch(id,d,'answer',0,f.foil),g=grade(id,foil);
    assert.equal(g.pass,false);assert.equal(g.checks.answerPitches,false);assert.equal(g.checks.tonicHandoff,false);
    assert.equal(g.answer.onsetInterval,f.foilInterval);
    const real=part(id,d,'answer'),bad=part(id,foil,'answer');
    assert.equal(real.length,bad.length);assert.equal(bad.length,5);
    assert.deepEqual(real.map(n=>[n.at,n.endTick,n.sourceId]),bad.map(n=>[n.at,n.endTick,n.sourceId]));
    assert.deepEqual(bad.map(n=>n.midi),[f.foil,...f.answer.slice(1)]);
    assert.deepEqual(part(id,foil,'a'),part(id,d,'a'));assert.deepEqual(part(id,foil,'c'),part(id,d,'c'));
  }
});
test('answer kind and meaningful witness are independent: wrong tag, copied adjustment, and unset are not proof',()=>{
  const guide=write('guide'),transfer=write('transfer');
  assert.equal(grade('guide',put('guide',guide,{kind:'answer-kind',answerKind:'real'})).checks.answerKind,false);
  assert.equal(grade('guide',put('guide',guide,{kind:'witness',witness:'none'})).checks.adjustmentWitness,false);
  assert.equal(grade('guide',put('guide',guide,{kind:'witness',witness:1})).checks.adjustmentWitness,false);
  assert.equal(grade('transfer',put('transfer',transfer,{kind:'witness',witness:0})).checks.adjustmentWitness,false);
  const unset=grade('transfer',put('transfer',transfer,{kind:'witness',witness:null}));
  assert.equal(unset.checks.complete,false);assert.equal(unset.checks.answerPitches,true);
  assert.equal(grade('transfer',transfer).answer.witness,'none');
});
test('answer launch is a genuine independent translation of all five B notes with A/carry/C unaltered',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const d=write(id),early=place(id,d,'answer',f.second-1);
    assert.equal(grade(id,early).checks.answerEntry,false);
    assert.deepEqual(part(id,early,'answer').map(tone),part(id,d,'answer').map(e=>
      [e.at-1,e.endTick-1,e.midi,e.startMs-f.tick,e.endMs-f.tick]));
    for(const stem of ['a','carry','c'])assert.deepEqual(part(id,early,stem),part(id,d,stem));
  }
});
test('carry preserves one authored Q identity, but plays as its own B rail at the actual new launch and register',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const d=write(id),q=part(id,d,'counter'),carried=part(id,d,'carry');
    assert.equal(q.length,4);assert.equal(carried.length,4);
    for(const [i,n] of q.entries()){
      const p=carried[i];
      assert.deepEqual([n.sourceId,n.line,n.role,p.sourceId,p.line,p.role],[n.id,'a','counter',n.id,'b','carry']);
      assert.equal(p.midi,n.midi+5);assert.equal(p.length,n.length);
      assert.equal(p.at,q[i].at+f.frames);assert.equal(p.startMs-p.at*f.tick,0);
    }
    const early=place(id,d,'carry',f.carry-1),w=shift(id,d,7);
    assert.equal(grade(id,early).checks.carryTiming,false);assert.equal(grade(id,w).checks.carryRegister,false);
    assert.deepEqual(part(id,early,'carry').map(n=>n.at),carried.map(n=>n.at-1));
    assert.deepEqual(part(id,w,'carry').map(n=>n.midi),carried.map(n=>n.midi+2));
    for(const stem of ['a','answer','c']){
      assert.deepEqual(part(id,early,stem),part(id,d,stem));assert.deepEqual(part(id,w,stem),part(id,d,stem));
    }
  }
});
test('exceeding the written span and physically overlapping recent B attacks cannot pass',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const d=write(id),late=place(id,d,'carry',f.carry+1),g=grade(id,late);
    assert.equal(g.checks.carryTiming,false);assert.equal(g.checks.voiceContinuity,false);
    assert.ok(part(id,late,'carry').every(e=>e.endTick<=f.end));
    assert.ok(part(id,late,'carry').every(e=>e.at>=f.carry+1));
  }
  const id='transfer',f=SCORES[id],d=place(id,place(id,write(id),'answer',f.second+1),'carry',f.carry-1);
  assert.equal(grade(id,d).checks.voiceContinuity,false);
  assert.ok(part(id,d,'answer').at(-1).endTick>part(id,d,'carry')[0].at);
});
test('short or malformed draft cannot replace fixed notes or inherit a different meter’s pass',()=>{
  const d=write('guide'),g=grade('transfer',d);
  assert.equal(g.pass,false);assert.equal(g.checks.integrity,false);
  assert.deepEqual(part('transfer',d,'a'),part('transfer',newDraft('transfer'),'a'));
  assert.equal(part('transfer',d,'answer').length,0);
  assert.strictEqual(pitch('guide',d,'subject',0,72),d);
  assert.strictEqual(pitch('guide',d,'counter',99,55),d);
  assert.strictEqual(put('guide',d,{kind:'witness',witness:7}),d);
  const sparse={...d,answer:[72,,,69,67]};
  assert.equal(grade('guide',sparse).checks.integrity,false);
  assert.equal(grade('guide',{...d,source:SCORES.guide.subject}).checks.integrity,false);
  assert.throws(()=>auditionPlan('guide',d,{part:'expected'}),/playback role/);
  assert.throws(()=>grade('guide',d,{evidence:'live-performance'}),/evidence route/);
});
test('real schedule cannot claim an omitted or manufactured motif even when all control choices are correct',()=>{
  const d=write('guide'),missing=pitch('guide',d,'counter',2,null),g=grade('guide',missing);
  assert.equal(g.checks.complete,false);assert.equal(g.checks.counterMotif,false);
  assert.equal(part('guide',missing,'counter').length,3);assert.equal(part('guide',missing,'carry').length,3);
  assert.ok(g.issues.some(n=>n.code==='missing-or-overlapping-note'&&n.layer==='second'));
  assert.ok(g.issues.some(n=>n.code==='missing-or-overlapping-note'&&n.layer==='third'));
});
test('neutral draft schedule and isolated parts are stable copies of actual timing and audio identity',()=>{
  for(const [id,f] of Object.entries(SCORES)){
    const d=write(id),p=auditionPlan(id,d);
    assert.equal(p.stepMs,f.tick);assert.equal(p.seconds,f.tick*f.end/1000);
    assert.equal(p.events.length,23);assert.deepEqual(draftScore(id,d),p.events);
    for(const e of p.events){
      assert.deepEqual([e.startMs,e.endMs,e.start,e.end,e.length],
        [e.at*f.tick,e.endTick*f.tick,e.at*f.tick/1000,e.endTick*f.tick/1000,e.endTick-e.at]);
      assert.ok(Math.abs(e.hz-440*2**((e.midi-69)/12))<1e-10);
    }
    for(const role of ['answer','counter','carry'])assert.deepEqual(part(id,d,role),p.events.filter(n=>n.role===role));
  }
});
