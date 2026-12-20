import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,report,grade,auditionPlan} from '../src/score-coverage-model.js';

const IDS=['a','b','c'], WINDOWS=['m1','m2','m3'];
const SIGNED={
 guide:{desk:'a',backup:'c',good:'b',window:'m2',paper:'a',target:['lead3','lead4'],keep:{a:[],b:['lead3','lead4'],c:['lead3','lead5']}},
 transfer:{desk:'c',backup:'a',good:'a',window:'m3',paper:'c',target:['lead5','lead6'],keep:{a:['lead5','lead6'],b:['lead4','lead6'],c:[]}}
};
const select=(id,d,type,value)=>update(id,d,{type,value});
const answer=(id,c,m)=>select(id,select(id,emptyDraft(id),'card',c),'window',m);
const wave=({chair,...p})=>p;

test('fixed paper cues stay identical, while actual role assignment moves zero, one, or both target notes',()=>{
 for(const [id,x] of Object.entries(SIGNED)){
  const s=getStudy(id);
  assert.deepEqual(s.brief,{absentChair:x.desk,targetMeasure:x.window});
  assert.equal(s.notes.length,9);
  assert.deepEqual(s.cards.map(c=>c.id),IDS);
  assert.ok(Object.isFrozen(s.cards[0].assignments)&&Object.isFrozen(s.notes[0]));
  for(const c of s.cards){
   assert.deepEqual(c.printedCues,x.target.map(noteId=>({noteId,chair:x.backup})));
   for(const n of s.notes){
    const owner=n.role==='bass'?'b':x.keep[c.id].includes(n.id)?x.backup:x.desk;
    assert.equal(c.assignments[n.id],owner);
   }
   const retained=x.target.filter(n=>x.keep[c.id].includes(n)),missing=x.target.filter(n=>!retained.includes(n));
   assert.deepEqual(report(id,c.id),{measure:x.window,required:x.target,retained,missing,coverage:c.id===x.good});
  }
  const full=auditionPlan(id,x.paper,'full').events;
  assert.equal(full.length,9);
  assert.equal(auditionPlan(id,x.paper,'absent','melody').events.length,0);
  assert.equal(auditionPlan(id,x.paper,'absent','mix').events.length,3);
 }
});

test('all 36 plans preserve the exact written clock; full-cast audible parameters are identical across cards',()=>{
 let count=0;
 for(const [id,x] of Object.entries(SIGNED)){
  const s=getStudy(id),base=auditionPlan(id,'a','full').events;
  for(const c of IDS)for(const mode of ['full','absent'])for(const scope of ['mix','melody','bass']){
   const p=auditionPlan(id,c,mode,scope);
   assert.equal(p.durationMs,s.durationMs);
   assert.ok(Object.isFrozen(p.events));
   const filtered=base.filter(e=>(scope==='mix'||e.role===scope)&&
    (mode==='full'||e.role==='bass'||x.keep[c].includes(e.id)));
   assert.deepEqual(p.events.map(wave),filtered.map(wave));
   assert.ok(p.events.every(e=>mode!=='absent'||e.chair!==x.desk));
   for(const e of p.events){
    const n=s.notes.find(n=>n.id===e.id);
    assert.equal(e.atMs,80+n.atTick*s.tickMs);
    assert.equal(e.endMs,80+n.endTick*s.tickMs);
    assert.equal(e.midi,n.midi);
    assert.equal(e.hz,440*2**((e.midi-69)/12));
    assert.ok(0<e.atMs&&e.atMs+e.attackMs+e.releaseMs<e.endMs&&e.endMs<p.durationMs);
   }
   count++;
  }
 }
 assert.equal(count,36);
 assert.equal(auditionPlan('guide','a','wrong'),null);
 assert.equal(auditionPlan('guide','a','full','cue'),null);
});

test('18 card/window submissions judge the target alone, not aggregate remaining notes or an adjacent bar',()=>{
 let count=0;
 for(const [id,x] of Object.entries(SIGNED)){
  for(const c of IDS)for(const m of WINDOWS){
   const g=grade(id,answer(id,c,m)),pass=c===x.good&&m===x.window;
   assert.deepEqual(g,{complete:true,coverage:c===x.good,window:m===x.window,passed:pass});
   count++;
  }
  const partial=IDS.find(c=>c!==x.good&&c!==x.paper);
  const audible=c=>auditionPlan(id,c,'absent','melody').events;
  assert.equal(audible(partial).length,audible(x.good).length);
  assert.notDeepEqual(audible(partial).map(n=>n.id),audible(x.good).map(n=>n.id));
 }
 assert.equal(count,18);
});

test('immutable input makes changing the score invalidate evidence without cross-case reuse',()=>{
 const id='guide',d=answer(id,'b','m2');
 assert.equal(select(id,d,'card','b'),d);
 assert.deepEqual(select(id,d,'card','a'),{caseId:id,card:'a',window:null});
 assert.equal(select(id,emptyDraft(id),'window','m1'),null);
 assert.equal(select('transfer',d,'card','a'),null);
 assert.equal(select(id,d,'card','unknown'),null);
 assert.equal(grade(id,{...d}),null);
 assert.equal(grade(id,d).passed,true);
 assert.equal(getStudy('__proto__'),null);
 assert.equal(report(id,'missing'),null);
 assert.equal(update(id,d,{type:'card',get value(){throw Error('do not read');}}),null);
});
