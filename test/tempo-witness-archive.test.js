import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,recordAudition,recordingPlan,update} from '../src/tempo-witness-archive-model.js';

const H='dotted-half',Q='dotted-quarter';
const cases={
 guide:{
  meter:'3/4',cards:{'g-book':'written','g-letter':'written','g-caecilia':'written',
   'g-baensch':'proposal','g-noorduin':'proposal','g-papalin':'recording','g-march':'other-section'},
  claim:{observation:'different-number',scope:'documented-not-intent',recording:'this-performance-only',limit:'dependency-unknown'},
  first:['g-book',66,H],alternative:'g-letter',other:['g-caecilia',96,H],
 },
 transfer:{
  meter:'6/8',cards:{'t-book':'missing','t-letter':'written','t-caecilia':'written',
   't-noorduin':'proposal','t-papalin':'other-section','t-presto':'other-section'},
  claim:{observation:'different-unit',scope:'documented-not-intent',recording:'not-this-passage',limit:'blank-unit-unresolved'},
  first:['t-letter',84,Q],alternative:'t-caecilia',other:['t-noorduin',84,H],
 },
};
const set=(id,d,kind,value,more={})=>update(id,d,{kind,value,...more});
function reading(id,d,slot,fields){
 for(const [i,kind] of ['source','bpm','unit'].entries())d=set(id,d,kind,fields[i],{slot});
 return d;
}
function build(id,{reversed=false,alternative=false}={}){
 const c=cases[id];let d=emptyDraft(id);
 for(const [card,role] of Object.entries(c.cards))d=set(id,d,'card',role,{card});
 for(const [kind,value] of Object.entries(c.claim))d=set(id,d,kind,value);
 const first=[...c.first];if(alternative)first[0]=c.alternative;
 return reading(id,reading(id,d,reversed?'b':'a',first),reversed?'a':'b',c.other);
}
function heard(id,d){
 return {a:recordAudition(auditionPlan(id,d,'a'),true),b:recordAudition(auditionPlan(id,d,'b'),true),
  recording:recordAudition(recordingPlan(id,d),true)};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const notes=p=>p.events.filter(e=>e.voice==='phrase'),clicks=p=>p.events.filter(e=>e.voice==='pulse');

test('signed archival material keeps same-unit conflict, explicitly missing unit, later interpretation and source locality distinct',()=>{
 const g=getStudy('guide'),t=getStudy('transfer');
 assert.equal(g.meter,'3/4');assert.equal(t.meter,'6/8');
 const marks=s=>Object.fromEntries(s.cards.map(c=>[c.id,[c.bpm,c.unit,c.passage]]));
 assert.deepEqual(marks(g),{
  'g-book':[66,H,'presto'],'g-letter':[66,H,'presto'],'g-caecilia':[96,H,'presto'],
  'g-baensch':[66,H,'presto'],'g-noorduin':[96,H,'presto'],'g-papalin':[null,null,'presto'],'g-march':[84,Q,'alla-marcia'],
 });
 assert.deepEqual(marks(t),{
  't-book':[84,null,'alla-marcia'],'t-letter':[84,Q,'alla-marcia'],'t-caecilia':[84,Q,'alla-marcia'],
  't-noorduin':[84,H,'alla-marcia'],'t-papalin':[null,null,'presto'],'t-presto':[66,H,'presto'],
 });
 assert.ok([...g.cards,...t.cards].every(c=>!Object.hasOwn(c,'role')&&c.href.startsWith('https://')));
 assert.equal(g.cards[0].date,'1826-09-27');
 assert.match(g.cards.find(c=>c.id==='g-baensch').detail,/不是已证原因/);
 assert.match(t.cards.find(c=>c.id==='t-noorduin').title,/Hermann Beck/);
});

test('same-unit digit dispute plays a fixed original sequential 12-event pattern plus two correctly timed pulses',()=>{
 const d=build('guide'),[a,b]=['a','b'].map(s=>auditionPlan('guide',d,s));
 assert.deepEqual([a.bpm,a.unitEighths,b.bpm,b.unitEighths],[66,6,96,6]);
 close(a.barMs,60000/66);close(b.barMs,625);
 close(a.durationMs,(120000/66)+100);close(b.durationMs,1350);
 for(const p of [a,b]){
  assert.deepEqual(clicks(p).map(e=>e.atEighth),[0,6]);
  close(clicks(p)[1].atMs-clicks(p)[0].atMs,p.unitMs);
 }
 assert.deepEqual(notes(a).map(e=>[e.id,e.atEighth,e.midi,e.durationEighths]),
  notes(b).map(e=>[e.id,e.atEighth,e.midi,e.durationEighths]));
 const phrase=[60,67,64,62,65,69],gates=[.72,.56,.70,.64,.53,.78];
 for(const [i,n] of notes(a).entries()){
  assert.equal(n.midi,phrase[i%6]);assert.equal(n.durationEighths,gates[i%6]);
  close(n.atMs,60000*i/(6*66));close(n.durationMs,60000*gates[i%6]/(6*66));
  close(n.atMs,notes(b)[i].atMs*96/66);
 }
});

test('same-number transfer has factor-of-two measure time and correctly different pulse density only from explicit note units',()=>{
 const d=build('transfer'),a=auditionPlan('transfer',d,'a'),b=auditionPlan('transfer',d,'b');
 assert.equal(a.bpm,b.bpm);assert.equal(a.bpm,84);
 close(a.unitMs,b.unitMs);close(a.barMs,2*b.barMs);
 assert.deepEqual([a.unitEighths,b.unitEighths],[3,6]);
 assert.deepEqual(clicks(a).map(e=>e.atEighth),[0,3,6,9]);
 assert.deepEqual(clicks(b).map(e=>e.atEighth),[0,6]);
 assert.deepEqual(clicks(a).slice(0,2).map(e=>e.atMs),clicks(b).map(e=>e.atMs));
 assert.equal(notes(a).length,12);assert.equal(notes(b).length,12);
 for(const [i,n] of notes(a).entries()){
  assert.equal(n.id,notes(b)[i].id);
  assert.equal(n.midi,notes(b)[i].midi);close(n.durationMs,2*notes(b)[i].durationMs);
  close(n.atMs,2*notes(b)[i].atMs);
 }
});

test('alternate documented witness and either reasoning order pass only after both current synths and appropriate recording scope',()=>{
 for(const id of ['guide','transfer'])for(const reversed of [false,true])for(const alternative of [false,true]){
  const d=build(id,{reversed,alternative});
  assert.equal(grade(id,d).pass,false);
  assert.equal(grade(id,d,heard(id,d)).pass,true);
  assert.equal(grade(id,d,heard(id,d)).recordingRequired,id==='guide');
 }
 const d=build('guide'),p=heard('guide',d);p.recording=null;
 assert.equal(grade('guide',d,p).heardPass,true);
 assert.equal(grade('guide',d,p).recordingPass,false);
 assert.equal(grade('guide',d,p).pass,false);
});

test('valid reconstructed clocks with wrong documentary citation cannot license either proposal as original evidence',()=>{
 for(const [id,slot,source] of [['guide','a','g-baensch'],['guide','b','g-noorduin'],['transfer','a','t-book'],['transfer','b','t-caecilia']]){
  const d=build(id),before=auditionPlan(id,d,slot),falselyCited=set(id,d,'source',source,{slot}),after=auditionPlan(id,falselyCited,slot);
  assert.deepEqual(after.events,before.events);
  const audit=grade(id,falselyCited,heard(id,falselyCited));
  assert.equal(audit.numericPass,true);assert.equal(audit.heardPass,true);
  assert.equal(audit.sourcePass,false);assert.equal(audit.pass,false);
 }
 const d=build('transfer'),bookWithNoUnit=reading('transfer',d,'a',['t-book',84,null]);
 assert.equal(auditionPlan('transfer',bookWithNoUnit,'a'),null);
 assert.equal(grade('transfer',bookWithNoUnit,heard('transfer',bookWithNoUnit)).complete,false);
});

test('misfiled missing unit, independent hypotheses, scope overreach and out-of-passage recording are distinct from true maths',()=>{
 for(const [id,card,role] of [['guide','g-noorduin','written'],['guide','g-march','written'],
  ['transfer','t-book','written'],['transfer','t-book','proposal'],['transfer','t-papalin','recording']]){
  const d=build(id),p=heard(id,d),moved=set(id,d,'card',role,{card}),g=grade(id,moved,p);
  assert.equal(g.numericPass,true);assert.equal(g.heardPass,true);
  assert.equal(g.rolesPass,false);assert.equal(g.pass,false);
 }
 const t=build('transfer'),p=heard('transfer',t);
 for(const [k,val] of [['observation','different-number'],['scope','composer-intent'],
  ['recording','this-performance-only'],['limit','absence-is-disproof']]){
  const g=grade('transfer',set('transfer',t,k,val),p);
  assert.equal(g.observations[k],false);assert.equal(g.claimPass,false);
  assert.equal(g.numericPass,true);assert.equal(g.sourcePass,true);assert.equal(g.pass,false);
 }
});

test('names/trim and separately scoped later clip do not bake in a BPM, transfer excerpt or synthetic replacement',()=>{
 const d=build('guide'),asset=recordingPlan('guide',d),r=asset.recording;
 assert.equal(asset.kind,'recording');assert.equal(asset.durationMs,8594);
 assert.deepEqual([r.trimStartMs,r.trimEndMs,r.contentDurationMs,r.containerDurationMs],[700,9260,8560,8594]);
 assert.equal(r.src,'/assets/tempo-witness-papalin-presto.mp3');
 assert.match(r.credit,/Papalin.*2011 年上传/);assert.equal(r.license,'CC BY-SA 3.0');assert.match(r.licenseHref,/by-sa\/3\.0/);
 assert.equal(Object.hasOwn(asset,'events'),false);assert.equal(Object.hasOwn(r,'bpm'),false);
 assert.equal(recordingPlan('transfer',build('transfer')),null);
 const p=heard('guide',d);
 for(const fake of [p.a,p.b,recordAudition(asset,false),recordAudition(structuredClone(asset),true),{}]){
  assert.equal(grade('guide',d,{...p,recording:fake}).recordingPass,false);
 }
 assert.equal(grade('guide',d,{...p,a:p.recording}).heardPass,false);
});

test('current independent slot proofs cannot be exchanged or recovered via change-back, while card changes do not clear recording',()=>{
 const d=build('guide'),p=heard('guide',d),late=auditionPlan('guide',d,'a');
 const noOp=set('guide',d,'bpm',66,{slot:'a'});assert.equal(grade('guide',noOp,p).pass,true);
 const change=set('guide',d,'source','g-letter',{slot:'a'}),undo=set('guide',change,'source','g-book',{slot:'a'});
 assert.deepEqual(undo,d);
 const g=grade('guide',undo,p);
 assert.equal(g.slots[0].heard,false);assert.equal(g.slots[1].heard,true);assert.equal(g.recordingHeard,true);
 assert.equal(grade('guide',undo,{...p,a:recordAudition(late,true)}).slots[0].heard,false);
 const claimEdit=set('guide',d,'scope','majority-vote');
 assert.equal(grade('guide',claimEdit,p).heardPass,true);
 assert.equal(grade('guide',claimEdit,p).recordingHeard,true);
 assert.equal(grade('guide',d,{a:p.b,b:p.a,recording:p.recording}).heardPass,false);
 assert.equal(grade('guide',build('guide'),p).recordingHeard,false);
 assert.equal(grade('transfer',build('transfer'),p).heardPass,false);
});

test('unknown numbers/units/cards cannot synthesize, and the returned models cannot mutate authentic source context',()=>{
 const d=emptyDraft('guide'),bad=reading('guide',d,'a',['not-a-source','66','whole']);
 assert.deepEqual(bad,d);
 assert.equal(auditionPlan('guide',bad,'a'),null);
 assert.equal(auditionPlan('guide',bad,'z'),null);
 assert.equal(auditionPlan('other',bad,'a'),null);
 assert.equal(emptyDraft('other'),null);
 assert.equal(update('other',bad,null),null);
 const good=build('guide'),p=auditionPlan('guide',good,'a'),publicStudy=getStudy('guide');
 publicStudy.cards[0].bpm=911;publicStudy.recording.trimEndMs=700;
 assert.equal(getStudy('guide').cards[0].bpm,66);assert.equal(getStudy('guide').recording.trimEndMs,9260);
 assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.events)&&Object.isFrozen(p.events[0]));
 assert.equal(recordAudition({...p},true),null);
 assert.equal(recordAudition(p,'true'),null);
});
