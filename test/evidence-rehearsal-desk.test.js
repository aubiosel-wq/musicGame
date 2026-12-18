import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,MOVES,blank,run,wrong,metric,audio,displayBeat} from '../src/evidence-rehearsal-desk-model.js';
test('each fictional case accepts multiple precise moves and equivalent representations on changed material',()=>{
 for(const c of CASES){
  const tied=MOVES.filter(x=>x.key===c.kind);
  assert.equal(tied.length,2);
  for(const focus of tied)for(const format of ['rows','beats'])for(const probe of ['solo','count']){
   const p={marker:c.base.anchor,focus:focus.id,format,probe};
   const res=run(c,p);
   assert.equal(res.pass,true);assert.equal(res.before.ok,false);assert.equal(res.after.ok,true);
   assert.notEqual(res.excerpt.anchor,c.base.anchor);
   assert.notDeepEqual(res.take,c.base.notes);
  }
  assert.equal(run(c,blank()).pass,false);
 }
});
test('mark, feedback, accessible equivalence and transfer design remain independent',()=>{
 for(const c of CASES){
  const p={marker:c.base.anchor,focus:c.kind+'0',format:'rows',probe:'solo'};
  const noMark=run(c,{...p,marker:(p.marker+.5)%4});
  const noMove=run(c,{...p,focus:'broad0'});
  const noFormat=run(c,{...p,format:'pitches'});
  for(const x of [noMark,noMove,noFormat]){
   assert.equal(x.pass,false);assert.equal(x.after.ok,false);
  }
  const same=run(c,{...p,probe:'same'});
  assert.equal(same.pass,false);assert.equal(same.after.ok,true);assert.equal(same.probe,false);
  const cued=run(c,{...p,focus:'broad0',probe:'shadow'});
  assert.equal(cued.pass,false);assert.equal(cued.after.ok,true);assert.equal(cued.cued,true);
 }
 assert.equal(displayBeat(.75),'1 + 0.75 拍');
 assert.equal(displayBeat(4),'小节线');
});
test('metrics measure actual note edges and count-in cannot act as concurrent model',()=>{
 assert.equal(metric(CASES[0],CASES[0].base,wrong(CASES[0],CASES[0].base)).error,.5);
 assert.equal(metric(CASES[1],CASES[1].base,wrong(CASES[1],CASES[1].base)).error,.5);
 assert.equal(metric(CASES[2],CASES[2].base,wrong(CASES[2],CASES[2].base)).error,1);
 assert.equal(metric(CASES[2],CASES[2].base,[]).ok,false); // nothing sounding is not a tie
 for(const c of CASES){
  const p={marker:c.base.anchor,focus:c.kind+'1',format:'beats',probe:'count'};
  const actual=audio(c,'retry',run(c,p),p),beat=60/c.bpm;
  const clicks=actual.events.filter(e=>e.role==='count'),learn=actual.events.filter(e=>e.role==='learner');
  assert.equal(clicks.length,4);
  assert.equal(actual.events.some(e=>e.role==='model'),false);
  assert.ok(clicks.at(-1).time+clicks.at(-1).length<learn[0].time);
  assert.equal(learn[0].time,4*beat);
  assert.notDeepEqual(audio(c,'baseline').events,audio(c,'score').events);
 }
});
