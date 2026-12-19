import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,update} from '../src/italian-stop-diction-studio-model.js';

const specs={
 guide:{words:['fato','fatto'],phones:['a','o'],midi:[60,62],meter:'4/4',tick:55,duration:1760,
  piano:[[0,48],[8,52],[16,55],[24,52]],next:16,burst:26,a:14,b:11,long:[5,6],actual:[84,249],alternate:[139,304]},
 transfer:{words:['tuta','tutta'],phones:['u','a'],midi:[65,64],meter:'3/4',tick:46,duration:1380,
  piano:[[0,53],[10,57],[20,60]],next:20,burst:24,a:18,b:14,long:[6,7],actual:[68,252],alternate:[114,298]},
};
const voice=(plan,v)=>plan.events.filter(e=>e.voice===v);
const signed=e=>[e.id,e.vowel,e.midi,e.atMs,e.durationMs];
function edit(id,draft,take,fields){
 for(const [kind,value] of Object.entries(fields))draft=update(id,draft,{kind,take,value});
 return draft;
}
function pair(id,choices={}){
 const q=specs[id];
 return ['a','b'].reduce((d,t)=>edit(id,d,t,{end:q[t],onset:q.next,release:'one',...choices[t]}),emptyDraft(id));
}
const detail=(id,d,take)=>grade(id,d).takes.find(t=>t.id===take);
const score=(id,d,take)=>auditionPlan(id,take,d);

test('verified lexical pairs label authored tones only; public piano signatures and neutral fixed playback are exact',()=>{
 for(const [id,q] of Object.entries(specs)){
  const s=getStudy(id),fixed=auditionPlan(id,'fixed');
  assert.deepEqual([s.words.a.text,s.words.b.text],q.words);
  assert.deepEqual([s.meter,s.tickMs,s.durationMs,s.burstMs,s.nextTick],[q.meter,q.tick,q.duration,q.burst,q.next]);
  assert.equal(s.syntheticOnly,true);assert.equal(s.pronunciationAssessed,false);assert.equal(s.initialConsonantsRendered,false);
  assert.deepEqual(s.vowels.map(v=>[v.vowel,v.midi,v.startTick]),q.phones.map((v,i)=>[v,q.midi[i],i?q.next:0]));
  assert.equal(fixed.closure,null);assert.equal(fixed.complete,true);
  assert.deepEqual(fixed.events.map(signed),q.piano.map(([t,m],i)=>['piano-'+(i+1),null,m,t*q.tick,2*q.tick]));
 }
});

test('accepted short/long keep both exact sung pitch starts and piano; only the prior vowel ends earlier',()=>{
 for(const [id,q] of Object.entries(specs)){
  const draft=pair(id),a=score(id,draft,'a'),b=score(id,draft,'b'),fixed=auditionPlan(id,'fixed');
  assert.equal(grade(id,draft).pass,true);
  const next=q.next*q.tick;
  for(const [i,take,p] of [[0,'a',a],[1,'b',b]]){
   assert.deepEqual(voice(p,'piano'),fixed.events);
   assert.deepEqual(voice(p,'vowel').map(signed),[
    ['v1',q.phones[0],q.midi[0],0,q[take]*q.tick],['v2',q.phones[1],q.midi[1],next,(28-q.next)*q.tick],
   ]);
   assert.deepEqual(voice(p,'release').map(signed),[['release',null,null,next-q.burst,q.burst]]);
   assert.equal(p.closure.durationMs,q.actual[i]);
   assert.equal(p.closure.endMs,p.closure.firstReleaseAtMs);
   assert.equal(p.closure.nextAtMs,p.closure.expectedNextAtMs);
  }
  assert.ok(b.closure.durationMs>a.closure.durationMs);
  assert.equal(a.closure.actualFirstEndMs-b.closure.actualFirstEndMs,b.closure.durationMs-a.closure.durationMs);
  assert.deepEqual(voice(a,'release'),voice(b,'release'));
  assert.deepEqual(voice(a,'vowel')[1],voice(b,'vowel')[1]);
 }
});

test('independent exhaustive cutoff by onset by one/two choice admits both legal options for every take',()=>{
 for(const [id,q] of Object.entries(specs)){
  for(const take of ['a','b']){
   const allowed=[];
   for(let end=q.next-9;end<=q.next+1;end++)for(let onset=q.next-1;onset<=q.next+2;onset++)
    for(const release of ['one','two']){
     const draft=pair(id,{[take]:{end,onset,release}}),result=detail(id,draft,take);
     const [min,max]=take==='a'?[2,3]:q.long;
     const sign=release==='one'&&onset===q.next&&onset-end>=min&&onset-end<=max;
     assert.equal(result.pass,sign,JSON.stringify({id,take,end,onset,release}));
     if(result.pass)allowed.push(result.actualClosureMs);
    }
   assert.deepEqual(allowed.sort((a,b)=>a-b),take==='a'?[q.actual[0],q.alternate[0]]:[q.actual[1],q.alternate[1]]);
  }
 }
});

test('moving both edits can preserve actual closure and one burst but genuinely misses second vowel beat',()=>{
 for(const [id,q] of Object.entries(specs)){
  const correct=score(id,pair(id),'b'),d=pair(id,{b:{end:q.b+1,onset:q.next+1}}),shifted=score(id,d,'b'),g=detail(id,d,'b');
  assert.equal(g.actualClosureMs,correct.closure.durationMs);
  assert.equal(g.closurePass,true);assert.equal(g.releasePass,true);assert.equal(g.orderedPass,true);
  assert.equal(g.beatPass,false);assert.equal(g.pass,false);
  assert.equal(g.nextOffsetMs,q.tick);
  assert.deepEqual(voice(shifted,'piano'),voice(correct,'piano'));
  assert.equal(voice(shifted,'vowel')[0].atMs,0);
  assert.equal(voice(shifted,'vowel')[1].atMs,voice(correct,'vowel')[1].atMs+q.tick);
  assert.equal(voice(shifted,'release')[0].atMs,voice(correct,'release')[0].atMs+q.tick);
 }
});

test('an actual second noise has separate timing, can preserve first-closure duration, and fails only the local one-burst rule',()=>{
 for(const [id,q] of Object.entries(specs)){
  const correct=score(id,pair(id),'a'),draft=pair(id,{a:{end:q.a-1,release:'two'}}),twice=score(id,draft,'a'),g=detail(id,draft,'a');
  const [more,last]=voice(twice,'release');
  assert.deepEqual(signed(more),['release-extra',null,null,q.next*q.tick-q.burst-q.tick,q.burst]);
  assert.deepEqual(last,voice(correct,'release')[0]);
  assert.ok(more.atMs+more.durationMs<last.atMs);
  assert.equal(twice.closure.firstReleaseAtMs,more.atMs);
  assert.equal(twice.closure.durationMs,correct.closure.durationMs);
  assert.deepEqual(voice(twice,'vowel')[1],voice(correct,'vowel')[1]);assert.deepEqual(voice(twice,'piano'),voice(correct,'piano'));
  assert.equal(g.closurePass,true);assert.equal(g.orderedPass,true);assert.equal(g.beatPass,true);
  assert.equal(g.releaseCount,2);assert.equal(g.releasePass,false);assert.equal(g.pass,false);
 }
});

test('a still-voiced release has no positive acoustic closure; overlap does not invent two simultaneous vowels',()=>{
 for(const [id,q] of Object.entries(specs)){
  const draft=pair(id,{b:{end:q.next+1}}),p=score(id,draft,'b'),g=detail(id,draft,'b');
  const [a,b]=voice(p,'vowel');
  assert.equal(a.atMs+a.durationMs,b.atMs);
  assert.equal(p.closure.actualFirstEndMs,b.atMs);
  assert.equal(p.closure.writtenFirstEndMs,b.atMs+q.tick);
  assert.equal(p.closure.durationMs,0);
  assert.equal(p.closure.endMs,p.closure.startMs);
  assert.ok(voice(p,'release')[0].atMs<a.atMs+a.durationMs);
  assert.equal(g.releasePass,true);assert.equal(g.beatPass,true);assert.equal(g.orderedPass,false);assert.equal(g.pass,false);
 }
});

test('a valid duration cannot be used interchangeably for both takes',()=>{
 for(const [id,q] of Object.entries(specs)){
  const d=pair(id,{a:{end:q.b},b:{end:q.a}});
  for(const g of grade(id,d).takes){
   assert.equal(g.beatPass,true);assert.equal(g.orderedPass,true);assert.equal(g.releasePass,true);
   assert.equal(g.closurePass,false);assert.equal(g.pass,false);
  }
 }
});

test('incomplete tries only sound piano; malformed or cross-case fields never synthesize a hidden answer',()=>{
 const d=emptyDraft('guide'),bad=edit('guide',d,'b',{end:'11',onset:9,release:'many'});
 assert.deepEqual(bad,d);
 for(const model of [bad,pair('transfer'),edit('guide',pair('guide'),'a',{release:null})]){
  const p=score('guide',model,'a');
  assert.equal(p.complete,false);assert.equal(p.closure,null);
  assert.deepEqual(p.events,auditionPlan('guide','fixed').events);
 }
 assert.equal(grade('guide',bad).complete,false);
 assert.equal(getStudy('not-a-case'),null);assert.equal(emptyDraft('not-a-case'),null);
 assert.equal(update('not-a-case',d,null),null);assert.equal(grade('not-a-case',d),null);assert.equal(auditionPlan('guide','not-a-take',d),null);
});

test('public data, actual acoustic schedules, and draft copies are detached from stable source',()=>{
 const canonical=getStudy('guide'),edited=getStudy('guide');
 edited.words.a.text='replacement';edited.rubric.long.minMs=0;edited.vowels[0].midi=0;edited.piano[0].atMs=200;
 assert.deepEqual(getStudy('guide'),canonical);
 const d=pair('guide'),before=structuredClone(d),later=edit('guide',d,'b',{onset:17});
 assert.deepEqual(d,before);assert.notDeepEqual(later,d);
 const run=score('guide',d,'b'),sealed=structuredClone(run);
 run.events[0].atMs=99;run.closure.nextAtMs=0;
 assert.deepEqual(score('guide',d,'b'),sealed);
 assert.deepEqual(auditionPlan('guide','fixed',later),auditionPlan('guide','fixed'));
});
