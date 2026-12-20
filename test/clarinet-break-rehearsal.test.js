import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,windowProof,grade,auditionPlan} from '../src/clarinet-break-rehearsal-model.js';

const IDS=['a','b','c'], WINDOWS=['m1','m2','m3'], MODES=['as-written','reattack','rest'];
const SIG={
 guide:{card:'b',window:'m2',written:[72,74,69,71,69,71],pair:[69,71],interval:2,same:'m1',gap:'c',other:'m3',step:180},
 transfer:{card:'c',window:'m3',written:[71,70,72,71,71,70],pair:[71,70],interval:-1,same:'m2',gap:'b',other:'m1',step:220}
};
const set=(id,d,type,value)=>update(id,d,{type,value});
function answer(id,card,window,exercise='as-written'){
 return set(id,set(id,set(id,emptyDraft(id),'card',card),'window',window),'exercise',exercise);
}
test('three parts preserve the full written and sounding pitch order, count, and range in each case',()=>{
 for(const [id,x] of Object.entries(SIG)){
  const s=getStudy(id);
  for(const c of s.cards){
   assert.deepEqual(c.notes.map(n=>n.writtenMidi),x.written);
   assert.deepEqual(c.notes.map(n=>n.concertMidi),x.written.map(n=>n-2));
   assert.ok(Object.isFrozen(c.notes[0])&&Object.isFrozen(c.joins));
   for(const [i,n] of c.notes.entries()){
    assert.ok(n.endTick>n.atTick&&n.endTick<=s.ticks);
    if(i>0)assert.ok(c.notes[i-1].endTick<=n.atTick);
   }
  }
 }
});

test('same signed interval, printed rest and immediate reattack cannot replace the target slurred seam',()=>{
 for(const [id,x] of Object.entries(SIG)){
  const p=windowProof(id,x.card,x.window),same=windowProof(id,x.card,x.same);
  assert.deepEqual(p,{written:x.pair,concert:x.pair.map(x=>x-2),direction:id==='guide'?'up':'down',
   crossing:true,adjacent:true,connection:'slur',gapTicks:0});
  assert.equal(same.written[1]-same.written[0],x.interval);
  assert.equal(same.connection,'slur');
  assert.equal(same.crossing,false);
  for(const [card,window,adjacent,connection] of [
   ['a',x.window,true,'reattack'],[x.gap,x.window,false,'rest'],[x.card,x.other,false,'rest']
  ]){
   const foil=windowProof(id,card,window);
   assert.deepEqual(foil.written,p.written);
   assert.deepEqual(foil.concert,p.concert);
   assert.equal(foil.crossing,true);assert.equal(foil.adjacent,adjacent);
   assert.equal(foil.connection,connection);
   assert.equal(grade(id,answer(id,card,window)).passed,false);
  }
 }
});

test('all 54 complete score/window/teaching choices preserve independent conditions',()=>{
 let count=0,pass=0;
 for(const [id,x] of Object.entries(SIG))for(const c of IDS)for(const w of WINDOWS)for(const e of MODES){
  const g=grade(id,answer(id,c,w,e));
  const exact=c===x.card&&w===x.window&&e==='as-written';
  assert.equal(g.complete,true);assert.equal(g.passed,exact);
  if(e!=='as-written'&&c===x.card&&w===x.window){
   assert.equal(g.direction&&g.crossing&&g.adjacent&&g.slur,true);
   assert.equal(g.exercise,false);
  }
  count++;if(exact)pass++;
 }
 assert.equal(count,54);assert.equal(pass,2);
});

test('42 actual plans retain original pitches, seam and relative score times; practice scales only',()=>{
 let count=0;
 for(const [id,x] of Object.entries(SIG)){
  const s=getStudy(id);
  for(const c of IDS){
   const first=answer(id,c,'m1'),part=auditionPlan(id,first);
   assert.equal(part.window,null);assert.equal(part.durationMs,s.durationMs);
   assert.deepEqual(part.events.flatMap(e=>e.points).map(p=>p.hz),x.written.map(m=>440*2**((m-2-69)/12)));
   count++;
   for(const w of WINDOWS){
    const d=answer(id,c,w);
    const clip=auditionPlan(id,d,'excerpt'),slow=auditionPlan(id,d,'practice');
    const scale=t=>80+1.5*(t-80),stretch=({atMs,endMs,points,...e})=>({
     atMs:scale(atMs),endMs:scale(endMs),points:points.map(p=>({...p,atMs:scale(p.atMs)})),...e
    });
    assert.equal(slow.durationMs,160+(clip.durationMs-160)*1.5);
    assert.deepEqual(slow.events,clip.events.map(stretch));
    assert.deepEqual(slow,auditionPlan(id,set(id,d,'exercise','rest'),'practice'));
    assert.deepEqual(part,auditionPlan(id,d));
    const proof=windowProof(id,c,w),pitches=clip.events.flatMap(e=>e.points);
    assert.deepEqual(pitches.map(p=>p.hz),proof.concert.map(m=>440*2**((m-69)/12)));
    assert.equal(clip.events.length,proof.connection==='slur'?1:2);
    if(proof.connection!=='slur')assert.equal(clip.events[1].atMs-clip.events[0].endMs,proof.gapTicks*x.step);
    assert.ok(clip.events.every(e=>e.atMs+e.attackMs+e.releaseMs<e.endMs&&e.endMs<clip.durationMs));
    count+=2;
   }
  }
 }
 assert.equal(count,42);
});

test('an explicitly committed score/window is required and edits invalidate downstream teaching choice',()=>{
 const id='guide',d=answer(id,'b','m2'),blank=emptyDraft(id);
 assert.equal(set(id,blank,'window','m1'),null);
 assert.equal(set(id,blank,'exercise','as-written'),null);
 assert.equal(auditionPlan(id,blank),null);
 assert.equal(set(id,d,'card','b'),d);
 assert.deepEqual(set(id,d,'window','m1'),{caseId:id,card:'b',window:'m1',exercise:null});
 const first=set(id,d,'card','c');
 assert.deepEqual(first,{caseId:id,card:'c',window:null,exercise:null});
 assert.equal(auditionPlan(id,first,'excerpt'),null);
 assert.equal(auditionPlan(id,set(id,d,'exercise',null),'practice'),null);
 assert.equal(auditionPlan('transfer',d),null);
 assert.equal(grade(id,{...d}),null);
 assert.equal(update(id,d,{type:'window',get value(){throw Error('read');}}),null);
 assert.equal(grade(id,d).passed,true);
 assert.equal(windowProof(id,'a','fake'),null);
});
