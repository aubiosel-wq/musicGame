import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,evidence,grade,auditionPlan} from '../src/choral-repertoire-model.js';

const CASES=['guide','transfer'], IDS=['a','b','c','d'], WINDOWS=['m1','m2','m3'];
const PASS={guide:['a/m2'],transfer:['b/m3','d/m1']};
const choose=(id,card,window)=>update(id,update(id,emptyDraft(id),{type:'card',value:card}),{type:'window',value:window});
const bag=c=>[...c.upper,...c.lower].map(n=>n.midi).sort((a,b)=>a-b);
const w=(windowId,entrantAtTick,holderAtTick,overlapTicks)=>({windowId,entrantAtTick,holderAtTick,overlapTicks});

test('public original cards are immutable, ordered, playable, and half-open within the score',()=>{
 for(const id of CASES){
  const s=getStudy(id),last=s.windows.at(-1).toTick;
  assert.deepEqual(s.cards.map(c=>c.id),IDS);
  assert.deepEqual(s.windows.map(c=>c.id),WINDOWS);
  assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.brief.upper)&&Object.isFrozen(s.cards[0].upper[0]));
  for(const c of s.cards)for(const v of ['upper','lower']){
   let end=0;
   for(const n of c[v]){
    assert.ok([n.atTick,n.endTick,n.midi].every(Number.isInteger));
    assert.ok(end<=n.atTick&&n.atTick<n.endTick&&n.endTick<=last);
    end=n.endTick;
   }
  }
 }
 assert.equal(getStudy('__proto__'),null);
 assert.equal(evidence('guide','bad'),null);
});

test('identical complete pitch multisets and global ranges do not prove per-part fit',()=>{
 for(const [id,legal,bad] of [['guide','a','b'],['transfer','b','a']]){
  const s=getStudy(id);
  assert.deepEqual(bag(s.cards.find(c=>c.id===legal)),bag(s.cards.find(c=>c.id===bad)));
  const e=evidence(id,bad),good=evidence(id,legal);
  assert.deepEqual(e.witnesses,good.witnesses);
  assert.ok(!e.upper.inRange&&e.lower.inRange&&good.upper.inRange&&good.lower.inRange);
 }
});
test('onset direction, distinct attacks and two occupied ticks are independent of legal pitches',()=>{
 assert.deepEqual(evidence('guide','a').witnesses,[w('m2',5,4,2)]);
 assert.deepEqual(evidence('transfer','b').witnesses,[w('m3',7,6,2)]);
 assert.deepEqual(evidence('transfer','d').witnesses,[w('m1',1,0,2)]);
 for(const [id,card,window] of [['guide','c','m2'],['guide','d','m2'],['transfer','c','m3']]){
  assert.deepEqual(grade(id,choose(id,card,window)),{
   complete:true,upper:true,lower:true,independent:false,window:false,passed:false
  });
 }
 for(const id of CASES)for(const c of getStudy(id).cards){
  const {brief,windows}=getStudy(id), other=c[brief.holder], arrivals=c[brief.entrant];
  const oracle=[];
  for(const m of windows)for(const n of arrivals.filter(x=>x.atTick>=m.fromTick&&x.atTick<m.toTick)){
   const held=other.find(h=>h.atTick<n.atTick&&h.endTick>n.atTick);
   if(!held)continue;
   const occupied=Array.from({length:m.toTick-n.atTick},(_,i)=>n.atTick+i)
    .filter(t=>t<n.endTick&&t<held.endTick).length;
   if(occupied>=2)oracle.push(w(m.id,n.atTick,held.atTick,occupied));
  }
  assert.deepEqual(evidence(id,c.id).witnesses,oracle);
 }
});

test('only the signed three score-bar pairs pass all criteria across all 24 decisions',()=>{
 let n=0;
 for(const id of CASES)for(const card of IDS)for(const window of WINDOWS){
  const g=grade(id,choose(id,card,window));
  assert.ok(g.complete);
  assert.equal(g.passed,PASS[id].includes(card+'/'+window));n++;
 }
 assert.equal(n,24);
 assert.equal(grade('guide',choose('guide','a','m1')).independent,true);
 assert.equal(grade('guide',choose('guide','a','m1')).window,false);
});
test('card changes clear attached bar only; inactive and malformed actions do not mutate',()=>{
 const id='guide',blank=emptyDraft(id),d=choose(id,'a','m2');
 assert.equal(update(id,blank,{type:'window',value:'m2'}),null);
 assert.equal(update(id,d,{type:'card',value:'a'}),d);
 assert.deepEqual(update(id,d,{type:'card',value:'b'}),{caseId:id,card:'b',window:null});
 assert.equal(grade(id,d).passed,true);
 assert.ok(Object.isFrozen(d));
 assert.equal(grade(id,{...d}),null);
 assert.equal(update('transfer',d,{type:'card',value:'b'}),null);
 assert.equal(update(id,d,{type:'window',value:'m0'}),null);
 assert.equal(update(id,d,{type:'window',value:'m1',extra:true}),null);
 assert.equal(update(id,d,{type:'window',get value(){throw Error('read');}}),null);
});

test('all 24 synth plans retain original note times, pitch and voice in isolated and mixed modes',()=>{
 let count=0;
 for(const id of CASES)for(const idCard of IDS){
  const s=getStudy(id),c=s.cards.find(x=>x.id===idCard);
  const full=auditionPlan(id,idCard,'mix');
  for(const scope of ['mix','upper','lower']){
   const p=auditionPlan(id,idCard,scope);
   assert.deepEqual(p.events,full.events.filter(e=>scope==='mix'||e.voice===scope));
   assert.equal(p.durationMs,s.durationMs);
   assert.ok(Object.isFrozen(p.events[0]));
   for(const v of ['upper','lower'])if(scope==='mix'||scope===v){
    const rows=p.events.filter(e=>e.voice===v);
    assert.equal(rows.length,c[v].length);
    for(const [i,n] of c[v].entries()){
     const e=rows[i];
     assert.equal(e.atMs,80+n.atTick*s.tickMs);
     assert.equal(e.endMs,80+n.endTick*s.tickMs);
     assert.equal(e.midi,n.midi);
     assert.ok(Math.abs(e.hz-440*2**((n.midi-69)/12))<1e-12);
     assert.ok(e.endMs<=p.durationMs&&e.attackMs+e.releaseMs<e.endMs-e.atMs);
    }
   }
   count++;
  }
 }
 assert.equal(count,24);
 assert.equal(auditionPlan('guide','x'),null);
 assert.equal(auditionPlan('guide','a','invalid'),null);
});
