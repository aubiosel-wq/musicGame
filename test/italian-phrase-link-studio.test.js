import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,update} from '../src/italian-phrase-link-studio-model.js';

const specs={
 guide:{noun:'tavola',vowels:['a','a'],symbols:['a','a'],midi:[62,64],meter:'4/4',tick:48,duration:1536,
  piano:[[0,50],[8,53],[16,57],[24,53]],marker:[55,58],first:4,next:16,finish:28,burst:22,a:14,b:11,long:[5,6],
  normal:[74,218],alternate:[122,266]},
 transfer:{noun:'terra',vowels:['a','e'],symbols:['a','ɛ'],midi:[65,63],meter:'3/4',tick:44,duration:1408,
  piano:[[0,48],[10,55],[20,60]],marker:[56,60],first:5,next:20,finish:29,burst:24,a:18,b:14,long:[6,7],
  normal:[64,240],alternate:[108,284]},
};
const voice=(plan,kind)=>plan.events.filter(e=>e.voice===kind);
const signed=e=>[e.id,e.vowel,e.symbol,e.midi,e.atMs,e.durationMs];
function edit(id,draft,take,fields){
 for(const [kind,value] of Object.entries(fields))draft=update(id,draft,{kind,take,value});
 return draft;
}
function pair(id,choices={}){
 const q=specs[id];
 return ['a','b'].reduce((d,t)=>edit(id,d,t,{token:t==='a'?'la':'a',end:q[t],onset:q.next,release:'one',...choices[t]}),emptyDraft(id));
}
const detail=(id,d,take)=>grade(id,d).takes.find(t=>t.id===take);
const score=(id,d,take)=>auditionPlan(id,take,d);

test('both short/long contexts share the ordinary spaced single-t noun, exact score anchors and separate backing',()=>{
 for(const [id,q] of Object.entries(specs)){
  const s=getStudy(id),fixed=auditionPlan(id,'fixed');
  assert.deepEqual(s.tokens.map(x=>[x.id,x.grammar,x.phrase]),[
   ['la','article','la '+q.noun],['a','preposition','a '+q.noun],
  ]);
  assert.deepEqual(Object.values(s.briefs).map(x=>[x.grammar,x.closure]),[['article','short'],['preposition','long']]);
  assert.deepEqual([s.noun,s.meter,s.tickMs,s.durationMs,s.burstMs,s.nextTick],[q.noun,q.meter,q.tick,q.duration,q.burst,q.next]);
  assert.equal(s.syntheticOnly,true);assert.equal(s.pronunciationAssessed,false);
  assert.match(s.readingConvention,/central-tuscan/);
  assert.deepEqual(s.vowels.map(v=>[v.vowel,v.symbol,v.midi,v.startTick,v.endTick]),[
   [q.vowels[0],q.symbols[0],q.midi[0],q.first,q.next],[q.vowels[1],q.symbols[1],q.midi[1],q.next,q.finish],
  ]);
  assert.equal(fixed.complete,true);assert.equal(fixed.context,null);assert.equal(fixed.closure,null);
  assert.deepEqual(fixed.events.map(signed),q.piano.map(([t,m],i)=>['piano-'+(i+1),null,null,m,t*q.tick,2*q.tick]));
 }
});

test('accepted article/preposition actually have different first vowel endpoints and selected synthetic context sounds',()=>{
 for(const [id,q] of Object.entries(specs)){
  const draft=pair(id),a=score(id,draft,'a'),b=score(id,draft,'b'),fixed=auditionPlan(id,'fixed');
  assert.equal(grade(id,draft).pass,true);
  const next=q.next*q.tick;
  for(const [i,take,token,p] of [[0,'a','la',a],[1,'b','a',b]]){
   assert.equal(p.context.token,token);assert.equal(p.context.phrase,token+' '+q.noun);
   assert.deepEqual(voice(p,'piano'),fixed.events);
   const [mark]=voice(p,'context');
   assert.equal(mark.kind,'piano');assert.equal(mark.token,token);
   assert.deepEqual(signed(mark),['context-'+token,null,null,q.marker[i],2*q.tick,q.tick]);
   assert.deepEqual(voice(p,'vowel').map(signed),[
    ['v1',q.vowels[0],q.symbols[0],q.midi[0],q.first*q.tick,(q[take]-q.first)*q.tick],
    ['v2',q.vowels[1],q.symbols[1],q.midi[1],next,(q.finish-q.next)*q.tick],
   ]);
   assert.deepEqual(voice(p,'release').map(signed),[['release',null,null,null,next-q.burst,q.burst]]);
   assert.equal(p.closure.durationMs,q.normal[i]);assert.equal(p.closure.nextAtMs,next);
  }
  assert.equal(a.closure.actualFirstEndMs-b.closure.actualFirstEndMs,b.closure.durationMs-a.closure.durationMs);
  assert.deepEqual(voice(a,'release'),voice(b,'release'));assert.deepEqual(voice(a,'vowel')[1],voice(b,'vowel')[1]);
 }
});

test('changing only the actual word token changes phrase+non-speech marker, not duration or its measured audio timing',()=>{
 for(const [id,q] of Object.entries(specs)){
  const correct=pair(id),wrong=pair(id,{a:{token:'a'}});
  const a=score(id,correct,'a'),b=score(id,wrong,'a');
  assert.equal(a.context.phrase,'la '+q.noun);assert.equal(b.context.phrase,'a '+q.noun);
  assert.notDeepEqual(voice(a,'context'),voice(b,'context'));
  assert.deepEqual(a.events.filter(e=>e.voice!=='context'),b.events.filter(e=>e.voice!=='context'));
  assert.deepEqual(a.closure,b.closure);
  assert.equal(detail(id,wrong,'a').contextPass,false);
  assert.equal(detail(id,wrong,'a').closurePass,false);
  const plausibleWrong=pair(id,{a:{token:'a',end:q.b}}),g=detail(id,plausibleWrong,'a');
  assert.equal(g.contextPass,false);assert.equal(g.closurePass,true);
  assert.equal(g.beatPass,true);assert.equal(g.releasePass,true);assert.equal(g.orderedPass,true);assert.equal(g.pass,false);
 }
});

test('independent exhaustive token × movable cutoff × onset × count yields exactly two accepted placements per take and case',()=>{
 for(const [id,q] of Object.entries(specs)){
  for(const take of ['a','b']){
   const valid=[];
   for(let end=q.next-9;end<=q.next+1;end++)for(let onset=q.next-1;onset<=q.next+2;onset++)
    for(const release of ['one','two'])for(const token of ['la','a']){
     const draft=pair(id,{[take]:{token,end,onset,release}}),r=detail(id,draft,take);
     const [min,max]=token==='la'?[2,3]:q.long;
     const expected=token===(take==='a'?'la':'a')&&release==='one'&&onset===q.next&&onset-end>=min&&onset-end<=max;
     assert.equal(r.pass,expected,JSON.stringify({id,take,token,end,onset,release}));
     if(r.pass)valid.push(r.actualClosureMs);
    }
   assert.deepEqual(valid.sort((a,b)=>a-b),take==='a'?[q.normal[0],q.alternate[0]]:[q.normal[1],q.alternate[1]]);
  }
 }
});

test('same actual closure and correct token still fail an off-grid second vowel; fixed accompaniment does not follow',()=>{
 for(const [id,q] of Object.entries(specs)){
  const canonical=score(id,pair(id),'b'),draft=pair(id,{b:{end:q.b+1,onset:q.next+1}}),bad=score(id,draft,'b'),g=detail(id,draft,'b');
  assert.equal(g.actualClosureMs,q.normal[1]);assert.equal(g.nextOffsetMs,q.tick);
  assert.equal(g.contextPass,true);assert.equal(g.closurePass,true);assert.equal(g.releasePass,true);
  assert.equal(g.beatPass,false);assert.equal(g.pass,false);
  assert.deepEqual(voice(bad,'piano'),voice(canonical,'piano'));
  assert.deepEqual(voice(bad,'context'),voice(canonical,'context'));
  assert.equal(voice(bad,'vowel')[0].atMs,q.first*q.tick);
  assert.equal(voice(bad,'vowel')[1].atMs,voice(canonical,'vowel')[1].atMs+q.tick);
  assert.equal(voice(bad,'release')[0].atMs,voice(canonical,'release')[0].atMs+q.tick);
 }
});

test('two actual separated releases can preserve closure but fail local count, distinct from the word-marker cue',()=>{
 for(const [id,q] of Object.entries(specs)){
  const canonical=score(id,pair(id),'a'),draft=pair(id,{a:{end:q.a-1,release:'two'}}),bad=score(id,draft,'a'),g=detail(id,draft,'a');
  const [first,next]=voice(bad,'release');
  assert.equal(voice(bad,'context').length,1);
  assert.deepEqual(signed(first),['release-extra',null,null,null,q.next*q.tick-q.burst-q.tick,q.burst]);
  assert.deepEqual(next,voice(canonical,'release')[0]);
  assert.ok(first.atMs+first.durationMs<next.atMs);
  assert.equal(bad.closure.firstReleaseAtMs,first.atMs);
  assert.equal(g.actualClosureMs,q.normal[0]);assert.equal(g.releaseCount,2);
  assert.equal(g.contextPass,true);assert.equal(g.closurePass,true);assert.equal(g.beatPass,true);assert.equal(g.orderedPass,true);
  assert.equal(g.releasePass,false);assert.equal(g.pass,false);
 }
});

test('an overlapped write remains an audible wrong noise-on-voicing instruction, not silence or two simultaneous vowels',()=>{
 for(const [id,q] of Object.entries(specs)){
  const draft=pair(id,{b:{end:q.next+1}}),p=score(id,draft,'b'),g=detail(id,draft,'b'),[first,next]=voice(p,'vowel');
  assert.equal(first.atMs+first.durationMs,next.atMs);
  assert.equal(p.closure.writtenFirstEndMs,next.atMs+q.tick);
  assert.equal(p.closure.actualFirstEndMs,next.atMs);
  assert.equal(p.closure.durationMs,0);
  assert.ok(voice(p,'release')[0].atMs<first.atMs+first.durationMs);
  assert.equal(g.contextPass,true);assert.equal(g.beatPass,true);assert.equal(g.releasePass,true);
  assert.equal(g.orderedPass,false);assert.equal(g.closurePass,false);assert.equal(g.pass,false);
 }
});

test('incomplete or wrong-room drafts cannot add synthetic vowels or gates, and spelling cannot substitute for typed context',()=>{
 const blank=emptyDraft('guide');
 const raw=edit('guide',blank,'a',{token:'la tavola',end:'14',onset:-1,release:'many'});
 assert.deepEqual(raw,blank);assert.equal(grade('guide',raw).pass,false);
 const tokenOnly=edit('guide',blank,'a',{token:'la'}),p=score('guide',tokenOnly,'a');
 assert.equal(p.context.phrase,'la tavola');assert.equal(p.complete,false);assert.equal(p.closure,null);
 assert.deepEqual(p.events,auditionPlan('guide','fixed').events);
 assert.deepEqual(score('guide',pair('transfer'),'a').events,auditionPlan('guide','fixed').events);
 assert.equal(grade('other',blank),null);assert.equal(getStudy('other'),null);assert.equal(emptyDraft('other'),null);
 assert.equal(update('other',blank,null),null);assert.equal(auditionPlan('guide','wrong',blank),null);
});

test('model never hands mutable score arrays or context metadata across drafts',()=>{
 const canonical=getStudy('guide'),external=getStudy('guide');
 external.tokens[0].phrase='a fake';external.briefs.b.grammar='article';external.rubric.short.minMs=0;external.piano[0].midi=100;
 assert.deepEqual(getStudy('guide'),canonical);
 const d=pair('guide'),before=structuredClone(d),changed=edit('guide',d,'b',{token:'la'});
 assert.deepEqual(d,before);assert.notDeepEqual(d,changed);
 const rec=score('guide',d,'b'),copy=structuredClone(rec);
 rec.context.phrase='la la';rec.events[0].midi=0;rec.closure.durationMs=901;
 assert.deepEqual(score('guide',d,'b'),copy);
 assert.deepEqual(auditionPlan('guide','fixed',changed),auditionPlan('guide','fixed'));
});
