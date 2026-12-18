import test from 'node:test';
import assert from 'node:assert/strict';
import {
 CASES,publicMeta,newDraft,clear,put,grade,lexicalEvidence,auditionPlan,MARKER_MS,EDGE_GAP_MS
} from '../src/french-word-boundary-route-model.js';
const ASSET={
 guide:{total:1350,frames:64800,allow:'a',block:'b',texts:['les hommes','les harpes'],
  vowels:[[180,704,60],[780,1210,64]],piano:[[0,120,48],[200,430,55],[840,1020,52]],
  guide:[704,780],dry:[33792,37440],starts:[708,716],early:706,late:744,overlap:[37440,38592],
  samples:[[33984,36864],[34368,37248]],view:[660,840],
  urls:['https://www.academie-francaise.fr/lharceleur-ou-le-harceleur','https://www.dictionnaire-academie.fr/article/A9H0216']},
 transfer:{total:1400,frames:67200,allow:'b',block:'a',texts:['les hiboux','les hivers'],
  vowels:[[200,627,67],[700,920,65],[990,1320,69]],piano:[[0,140,55],[250,440,62],[780,910,60],[1020,1290,55]],
  guide:[627,700],dry:[30096,33600],starts:[631,636],early:629,late:663,overlap:[33600,34704],
  samples:[[30288,33168],[30528,33408]],view:[590,770],
  urls:['https://www.dictionnaire-academie.fr/article/A9H0658','https://vitrinelinguistique.oqlf.gouv.qc.ca/fiche-gdt/fiche/26559533/h-muet']}
};
const list=rows=>rows.map(({startMs,endMs,midi})=>[startMs,endMs,midi]);
const plan=(c,d,lane,mode='draft',part='all')=>auditionPlan(c,d,{mode,lane,part});
const decision=(c,d,lane,value)=>put(c,d,{kind:'decision',lane,decision:value});
const place=(c,d,lane,startMs)=>put(c,d,{kind:'place',lane,startMs});
const write=(c,i=0)=>place(c,decision(c,newDraft(c),ASSET[c].block,'no-link'),ASSET[c].allow,ASSET[c].starts[i]);
const f48=(t)=>Math.round(t*48000);
const interval=e=>[f48(e.start),f48(e.end)];
const token=(c,d,lane,mode)=>plan(c,d,lane,mode,'bridge').events[0];
const withoutLane=({lane,...event})=>event;
const voiceAndBed=(p)=>p.events.filter(e=>e.stem!=='bridge');
const assertNoneWithin=(events,[lo,hi])=>assert.ok(events.every(e=>f48(e.end)<=lo||f48(e.start)>=hi));

test('immutable original 2/3-note scores and neutral metadata do not expose lexical or placement answers',()=>{
 for(const [c,d]of Object.entries(ASSET)){
  const m=publicMeta(c);
  assert.equal(m,CASES[c]);assert.equal(m.durationMs,d.total);assert.equal(f48(m.seconds),d.frames);
  assert.deepEqual(m.lanes.map(e=>e.text),d.texts);assert.deepEqual(list(m.nucleus),d.vowels);
  assert.deepEqual(list(m.piano),d.piano);assert.equal(MARKER_MS,60);assert.deepEqual(EDGE_GAP_MS,{min:4,max:12});
  assert.deepEqual([m.window.fromMs,m.window.toMs],d.guide);
  assert.deepEqual([m.window.railStartMs,m.window.railEndMs],d.view);
  assert.equal(m.lanes.some(l=>'class' in l||'decision' in l||'dictionary' in l),false);
  assert.ok(!('target' in m)&&!('referenceMs' in m)&&!('validStarts' in m));
  assert.ok(Object.isFrozen(m.nucleus[0])&&Object.isFrozen(m.lanes[0]));
 }
 assert.notEqual(ASSET.guide.allow,ASSET.transfer.allow);
});

for(const [c,f]of Object.entries(ASSET)){
 test(c+' supports both independently placed bridges and an explicit protected no-link',()=>{
  for(const i of [0,1]){
   const d=write(c,i),g=grade(c,d,{evidence:i?'notated':'comparison'}),z=token(c,d,f.allow);
   assert.equal(g.pass,true);assert.deepEqual(g.issues,[]);
   assert.equal(g.hearingVerified,false);assert.equal(g.pronunciationVerified,false);assert.equal(g.performanceMeasured,false);
   assert.equal(g.evidence,i?'notated':'comparison');
   assert.deepEqual(interval(z),f.samples[i]);assert.equal(z.symbol,'z');assert.equal(z.kind,'voiced-frication');
   assert.ok(z.carrierHz>180&&z.noiseHiHz>z.noiseLoHz);assert.ok(z.carrierGain>0&&z.noiseGain>0);
   assert.equal(Object.hasOwn(z,'midi'),false);
   assert.equal(plan(c,d,f.block,'draft','bridge').events.length,0);
   const unfinished=decision(c,d,f.block,null),off=grade(c,unfinished);
   assert.equal(off.checks.count,true);assert.equal(off.checks.explicit,false);assert.equal(off.pass,false);
  }
  const glossary=lexicalEvidence(c);
  assert.deepEqual(glossary.lanes.map(o=>o.dictionary),f.urls);
  assert.equal(glossary.lanes.find(o=>o.id===f.allow).class,'h-muet');
  assert.equal(glossary.lanes.find(o=>o.id===f.block).class,'h-aspire');
  assert.ok(glossary.lanes.every(o=>!('referenceMs'in o)&&!('authorityAssignment'in o)));
 });
 test(c+' rejects audible equal-count relocation to the lexically blocked rail, with unchanged vowels and piano',()=>{
  const good=write(c),bad=place(c,decision(c,newDraft(c),f.allow,'no-link'),f.block,f.starts[0]);
  const a=token(c,good,f.allow),b=token(c,bad,f.block),g=grade(c,bad);
  assert.deepEqual(withoutLane(a),withoutLane(b));
  assert.deepEqual(g.checks,{integrity:true,explicit:true,lexical:false,count:true,
   placement:true,uncoveredVowel:true,blockedSilence:false});assert.equal(g.pass,false);
  assert.deepEqual(g.issues.map(x=>x.code),['lexical','blockedSilence']);
  for(const lane of [f.allow,f.block]){
   const correct=plan(c,good,lane),wrong=plan(c,bad,lane),bare=plan(c,null,lane,'bare');
   assert.deepEqual(voiceAndBed(correct),voiceAndBed(wrong));assert.deepEqual(voiceAndBed(wrong),bare.events);
   assert.equal(f48(wrong.seconds),f.frames);
  }
  assertNoneWithin(plan(c,bad,f.allow).events,f.dry);
  assert.ok(plan(c,bad,f.block).events.some(e=>e.stem==='bridge'&&f48(e.start)>f.dry[0]&&f48(e.end)<f.dry[1]));
 });
 test(c+' early margin and actual late overlap are distinct without moving either note or accompaniment',()=>{
  const d=write(c),early=place(c,d,f.allow,f.early),late=place(c,d,f.allow,f.late),a=grade(c,early),b=grade(c,late);
  assert.equal(a.checks.lexical,true);assert.equal(a.checks.placement,false);assert.equal(a.checks.uncoveredVowel,true);
  assert.equal(a.pass,false);assert.equal(a.rows[f.allow].beforeMs,2);assert.equal(b.checks.lexical,true);
  assert.equal(b.checks.placement,false);assert.equal(b.checks.uncoveredVowel,false);assert.equal(b.pass,false);
  assert.deepEqual(b.rows[f.allow].overlapNucleus,['v2']);
  const x=token(c,late,f.allow);
  const second=plan(c,late,f.allow,'draft','vowel').events[1];
  assert.deepEqual([f48(Math.max(x.start,second.start)),f48(Math.min(x.end,second.end))],f.overlap);
  assert.deepEqual(voiceAndBed(plan(c,late,f.allow)),voiceAndBed(plan(c,d,f.allow)));
  assert.deepEqual(voiceAndBed(plan(c,early,f.allow)),voiceAndBed(plan(c,d,f.allow)));
  assertNoneWithin(plan(c,early,f.block).events,f.dry);
 });
}

test('reference, raw stems and draft protect exact absolute score/times and never synthesize [h]',()=>{
 for(const [c,f]of Object.entries(ASSET)){
  const good=write(c);
  for(const lane of ['a','b']){
   const anchor=plan(c,null,lane,'reference'),draft=plan(c,good,lane),bare=plan(c,null,lane,'bare');
   assert.deepEqual(voiceAndBed(anchor),bare.events);
   assert.deepEqual(voiceAndBed(draft),bare.events);
   assert.deepEqual(plan(c,good,lane,'draft','vowel').events.map(e=>[e.startMs,e.endMs,e.midi]),f.vowels);
   assert.deepEqual(plan(c,good,lane,'draft','piano').events.map(e=>[e.startMs,e.endMs,e.midi]),f.piano);
   assert.ok(anchor.events.every(e=>!(e.symbol==='h'||e.kind==='aspiration')));
   assert.ok(anchor.events.every(e=>e.end>e.start&&e.end<=anchor.seconds));
  }
  assertNoneWithin(plan(c,good,f.block).events,f.dry);
  assertNoneWithin(plan(c,null,f.block,'reference').events,f.dry);
  assertNoneWithin(plan(c,null,f.allow,'bare').events,f.dry);
  assert.equal(plan(c,null,f.block,'reference','bridge').events.length,0);
  assert.deepEqual(interval(token(c,null,f.allow,'reference')),f.samples[0]);
 }
});

test('held-out contrast has two genuinely new lexemes, shifted declamation and identical first noun-vowel colors between rails',()=>{
 const c='transfer',a=plan(c,null,'a','bare','vowel').events,b=plan(c,null,'b','bare','vowel').events;
 assert.equal(a.length,3);assert.equal(b.length,3);
 assert.deepEqual(a.slice(0,2).map(withoutLane),b.slice(0,2).map(withoutLane));
 assert.notEqual(a[2].color,b[2].color);
 assert.deepEqual(a.map(e=>[e.start,e.end,e.midi]),b.map(e=>[e.start,e.end,e.midi]));
});

test('blank, two links, invented timing/proof and stale case drafts cannot generate grade credit',()=>{
 const c='guide',g=grade(c,newDraft(c)),good=write(c);
 assert.ok(!g.pass&&!g.checks.explicit&&g.checks.blockedSilence);
 const both=place(c,good,ASSET[c].block,ASSET[c].starts[0]),r=grade(c,both);
 assert.equal(r.checks.count,false);assert.equal(r.checks.uncoveredVowel,true);assert.equal(r.pass,false);
 assert.equal(grade('transfer',good).checks.integrity,false);
 const forged=place(c,good,ASSET[c].block,719.5);
 assert.deepEqual(forged,good);
 const mutable={...both,rows:{...both.rows,a:{...both.rows.a,midi:77,lengthMs:5,kind:'verified-human'}},pass:true};
 const guard=grade(c,mutable);assert.equal(guard.pass,false);assert.equal(token(c,mutable,'a').endMs-token(c,mutable,'a').startMs,60);
 assert.deepEqual(plan(c,mutable,'a','draft','vowel').events,plan(c,good,'a','draft','vowel').events);
 assert.equal(grade(c,{...good,rows:{...good.rows,a:{decision:'no-link',startMs:708}}}).checks.integrity,false);
 assert.deepEqual(clear(c),newDraft(c));
});
