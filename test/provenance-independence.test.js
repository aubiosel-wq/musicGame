import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,trace,grade} from '../src/provenance-independence-model.js';

const IDS=['a','b','edition','digest','opposed','gap'];
const CASES=[['guide','a','b'],['transfer','b','a']];
const RIGHT='supported-but-disputed';
const link=(id,d,record,value)=>update(id,d,{type:'link',record,value});
function fill(id,fields={},d=emptyDraft(id)){
 for(const [type,value] of Object.entries(fields)){
  d=update(id,d,{type,value});assert.ok(d);
 }
 return d;
}
function laid(id,root){
 let d=emptyDraft(id);
 for(const [key,value] of Object.entries({
  digest:'edition',edition:root,a:'firsthand',b:'firsthand',opposed:'firsthand',gap:'unresolved'
 })) d=link(id,d,key,value);
 return d;
}
const answer=(supportA='a',supportB='b')=>({supportA,supportB,objection:'opposed',gap:'gap',finding:RIGHT});

test('two bounded fictional cases reorder original cards without exposing the signed model',()=>{
 const g=getStudy('guide'),t=getStudy('transfer');
 assert.notEqual(g.claim,t.claim);
 assert.notDeepEqual(g.records.map(r=>r.id),t.records.map(r=>r.id));
 assert.equal(getStudy('__proto__'),null);
 for(const s of [g,t]){
  assert.deepEqual([...Object.keys(s)].sort(),['claim','findings','id','records','title']);
  assert.deepEqual(s.records.map(r=>r.id).sort(),IDS.slice().sort());
  const rows=Object.fromEntries(s.records.map(r=>[r.id,r]));
  assert.equal(rows.a.publisher,rows.b.publisher);
  assert.notEqual(rows.digest.publisher,rows.edition.publisher);
  for(const r of s.records){
   assert.deepEqual(Object.keys(r).sort(),['clue','excerpt','id','publisher','title']);
   assert.ok(Object.isFrozen(r));
  }
  assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.records)&&Object.isFrozen(s.findings[0]));
 }
});
test('draft trace is deterministic; blank and attested gap have distinct states and no root',()=>{
 let d=emptyDraft('guide');
 d=link('guide',d,'digest','edition');
 assert.deepEqual(trace('guide',d,'digest'),{state:'incomplete',path:['digest','edition'],root:null});
 d=link('guide',d,'edition','gap');
 d=link('guide',d,'gap','unresolved');
 const pending=trace('guide',d,'digest');
 assert.deepEqual(pending,{state:'unresolved',path:['digest','edition','gap'],root:null});
 assert.ok(Object.isFrozen(pending.path));
 const fixed=link('guide',d,'edition','a');
 assert.equal(trace('guide',fixed,'digest').state,'incomplete');
 assert.equal(trace('guide',link('guide',fixed,'a','firsthand'),'digest').root,'a');
 assert.deepEqual(trace('guide',d,'digest'),pending);
 assert.equal(grade('guide',d).complete,false);
 assert.deepEqual(grade('guide',d).wrongLinks,['edition']);
});

test('strict edits reject duplicate use, malformed messages, self-links and every cycle length',()=>{
 let d=emptyDraft('transfer');
 for(let i=0;i<IDS.length;i++){
  const record=IDS[i];
  assert.equal(link('transfer',d,record,record),null);
  if(i>0){
   d=link('transfer',d,IDS[i-1],record);
   assert.ok(d);
   assert.equal(link('transfer',d,record,IDS[0]),null);
  }
 }
 assert.deepEqual(trace('transfer',d,'a').path,IDS);
 assert.ok(Object.isFrozen(d.links));
 assert.equal(link('transfer',d,'a','b'),d);
 assert.equal(link('transfer',d,'a','unnumbered'),null);
 assert.equal(link('transfer',d,'absent','a'),null);
 assert.equal(link('guide',d,'a','firsthand'),null);
 assert.equal(grade('transfer',{...d}),null);
 assert.equal(trace('transfer',d,'absent'),null);
 const x=fill('transfer',{supportA:'a'},d);
 assert.equal(update('transfer',x,{type:'supportB',value:'a'}),null);
 assert.equal(update('transfer',x,{type:'objection',value:'a',extra:true}),null);
 assert.equal(update('transfer',x,{get type(){throw new Error('do not read');},value:'b'}),null);
});
test('copies on the same causal root cannot corroborate; same publisher does not disqualify separate origins',()=>{
 for(const [id,root,other] of CASES){
  const d=laid(id,root);
  const base=fill(id,answer(),d);
  assert.equal(grade(id,base).passed,true);
  assert.deepEqual(trace(id,d,'digest'),{state:'firsthand',path:['digest','edition',root],root});
  for(const f of [answer(root,'edition'),answer(root,'digest'),answer('digest','edition')]){
   const g=grade(id,fill(id,f,d));
   assert.equal(g.complete&&g.linksCorrect,true);
   assert.equal(g.supports||g.passed,false);
  }
  assert.equal(grade(id,fill(id,answer('digest',other),d)).passed,true);
 }
});

test('a direct contrary witness limits the claim; an orphaned agreement is not a witness',()=>{
 for(const [id,root,other] of CASES){
  const d=laid(id,root);
  for(const findings of ['settled','refuted']){
   const g=grade(id,fill(id,{...answer(),finding:findings},d));
   assert.equal(g.supports&&g.objection&&g.gap,true);
   assert.equal(g.finding||g.passed,false);
  }
  assert.equal(grade(id,fill(id,answer('gap',other),d)).supports,false);
  assert.equal(grade(id,fill(id,answer('opposed',other),d)).supports,false);
  assert.equal(grade(id,fill(id,{...answer(),objection:'gap',gap:'opposed'},d)).passed,false);
 }
});

test('forged links can redraw a draft but never rewrite signed roots or inherit guide correctness',()=>{
 const guide=fill('guide',answer('digest','b'),laid('guide','a'));
 assert.equal(grade('guide',guide).passed,true);
 const reused=fill('transfer',answer('digest','b'),laid('transfer','a'));
 assert.equal(trace('transfer',reused,'digest').root,'a');
 const wrong=grade('transfer',reused);
 assert.deepEqual(wrong.wrongLinks,['edition']);
 assert.equal(wrong.linksCorrect||wrong.supports||wrong.passed,false);
 const lost=link('guide',guide,'a',null);
 assert.equal(grade('guide',lost).linksCorrect,false);
 assert.equal(grade('guide',lost).complete,false);
 assert.equal(grade('guide',guide).passed,true);
});
test('all 6,480 completed evidence choices preserve exactly the allowed causal pair orders',()=>{
 let count=0;
 for(const [id,root,other] of CASES){
  const d=laid(id,root),family=[root,'edition','digest'];
  let passed=0;
  for(const supportA of IDS)for(const supportB of IDS){
   if(supportA===supportB)continue;
   for(const objection of IDS)for(const gap of IDS)for(const {id:finding} of getStudy(id).findings){
    const yes=objection==='opposed'&&gap==='gap'&&finding===RIGHT&&(
     (supportA===other&&family.includes(supportB))||(supportB===other&&family.includes(supportA)));
    assert.equal(grade(id,fill(id,{supportA,supportB,objection,gap,finding},d)).passed,yes);
    count++;if(yes)passed++;
   }
  }
  assert.equal(passed,6);
 }
 assert.equal(count,6480);
});
