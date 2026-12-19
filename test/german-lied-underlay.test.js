import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/german-lied-underlay-model.js';

const expected={
 guide:{slots:[[2,4,69],[4,6,74],[6,8,74],[8,14,66]],
  text:['du-0','holde-0','holde-1','kunst-0'],marks:[null,{syllableId:'holde-0',slotId:'n1'},null]},
 transfer:{slots:[[0,3,65],[3,4,67],[4,6,69],[6,8,67],[8,9,67],[9,11,65]],
  text:['musik-0','musik-1','klingt-0','heute-0','hold','heute-1'],marks:[{syllableId:'musik-1',slotId:'n1'},null,{syllableId:'heute-0',slotId:'n3'}]},
};
function write(study,only=null){
 let d=emptyDraft(study);const e=expected[study];
 if(only!=='stress')e.text.forEach((value,index)=>{d=update(study,d,{kind:'underlay',index,value});});
 if(only!=='underlay')e.marks.forEach((value,index)=>{d=update(study,d,{kind:'stress',index,value});});
 return d;
}
test('the pinned Peters vocal excerpt uses alla breve and begins after the quarter rest',()=>{
 const c=getStudy('guide');
 assert.deepEqual([c.firstMeasure,c.meter,c.meterDenominator,c.beatTicks,c.tickCount,c.key],[3,2,2,4,14,'D 大调']);
 assert.match(c.source.edition,/C\.F\. Peters Band I/);
 assert.equal(c.source.scoreUrl,'https://www.mutopiaproject.org/ftp/SchubertF/D547/AnDieMusik/AnDieMusik-a4.pdf');
 assert.match(c.source.location,/不含.*in/);
 assert.deepEqual(c.noteSlots.map(n=>[n.at,n.end,n.midi]),expected.guide.slots);
 assert.deepEqual(c.noteSlots.map(n=>n.attack),[true,true,true,true]);
 assert.equal(Object.isFrozen(c.noteSlots[0]),true);
});
test('scores include independently labeled authored transfer at 3/4, and never expose solution fields in study metadata',()=>{
 const c=getStudy('transfer');
 assert.deepEqual([c.meter,c.meterDenominator,c.beatTicks,c.tickMs,c.tickCount],[3,4,2,285,12]);
 assert.deepEqual(c.noteSlots.map(n=>[n.at,n.end,n.midi]),expected.transfer.slots);
 assert.equal(c.source.kind,'original-transfer');assert.equal(c.source.url,null);
 for(const s of ['guide','transfer']){
  const m=getStudy(s);
  assert.ok(m.words.every(w=>w.syllables.every(x=>!('stressed' in x)&&!('slotId' in x))));
  assert.ok(m.noteSlots.every(n=>!('syllableId' in n)&&!('stressed' in n)));
  assert.equal(grade(s,write(s)).pass,true);
 }
});
test('complete correct underlay without any lexical anchors does not pass',()=>{
 const g=grade('guide',write('guide','underlay'));
 assert.ok(g.underlay.every(Boolean));assert.equal(g.stresses[1].correct,false);assert.equal(g.pass,false);
 const t=grade('transfer',write('transfer','stress'));
 assert.ok(t.stresses.every(a=>a.correct));assert.ok(t.underlay.every(a=>!a));assert.equal(t.pass,false);
});
test('lexical identity and slot origin independently reject same-count stress foils',()=>{
 const d=write('guide');
 const a=grade('guide',update('guide',d,{kind:'stress',index:1,value:{syllableId:'holde-0',slotId:'n2'}}));
 const b=grade('guide',update('guide',d,{kind:'stress',index:1,value:{syllableId:'holde-1',slotId:'n1'}}));
 assert.ok(a.underlay.every(Boolean)&&b.underlay.every(Boolean));
 assert.deepEqual(a.stresses[1],{required:true,assigned:true,lexical:true,anchor:false,correct:false});
 assert.deepEqual(b.stresses[1],{required:true,assigned:true,lexical:false,anchor:true,correct:false});
 assert.equal(a.pass,false);assert.equal(b.pass,false);
});
test('the unstressed opening of Musik is metrically stronger and longer, and still loses a stress foil',()=>{
 const c=getStudy('transfer'),[mu,sik]=c.noteSlots;
 assert.equal(mu.at%c.beatTicks,0);assert.notEqual(sik.at%c.beatTicks,0);
 assert.ok(mu.end-mu.at>sik.end-sik.at);
 const bad=update('transfer',write('transfer'),{kind:'stress',index:0,value:{syllableId:'musik-0',slotId:'n0'}});
 assert.deepEqual(grade('transfer',bad).stresses[0],{required:true,assigned:true,lexical:false,anchor:false,correct:false});
});
test('transposition of two same-pitch syllables fails without erasing correct stress evidence',()=>{
 let d=write('guide');
 d=update('guide',d,{kind:'underlay',index:1,value:'holde-1'});
 d=update('guide',d,{kind:'underlay',index:2,value:'holde-0'});
 const g=grade('guide',d);
 assert.deepEqual(g.underlay,[true,false,false,true]);assert.equal(g.stresses[1].correct,true);assert.equal(g.pass,false);
});
test('only the actual two-note continuation is hold, never another textual onset or stress anchor',()=>{
 const d=write('transfer'),c=getStudy('transfer');
 assert.equal(c.noteSlots[4].attack,false);assert.equal(c.noteSlots[4].tieFrom,'n3');
 const overlay=grade('transfer',update('transfer',d,{kind:'underlay',index:4,value:'heute-1'}));
 assert.deepEqual(overlay.underlay,[true,true,true,true,false,true]);
 const wrong=grade('transfer',update('transfer',d,{kind:'stress',index:2,value:{syllableId:'heute-0',slotId:'n4'}}));
 assert.equal(wrong.stresses[2].lexical,true);assert.equal(wrong.stresses[2].anchor,false);assert.equal(wrong.pass,false);
});
test('monosyllabic words do not acquire a lexical-stress grade or pretend to be phrase emphasis',()=>{
 const d=write('guide');
 assert.equal(update('guide',d,{kind:'stress',index:2,value:{syllableId:'kunst-0',slotId:'n3'}}),d);
 assert.deepEqual(grade('guide',d).stresses[2],{required:false,assigned:false,lexical:true,anchor:true,correct:true});
});
test('human phrasing options are optional, clearly ungraded, do not affect scoring and select distinct prompts',()=>{
 for(const s of ['guide','transfer']){
  const d=write(s),a=update(s,d,{kind:'phrase',value:'address'}),b=update(s,d,{kind:'phrase',value:'forward'});
  assert.equal(grade(s,d).pass,true);assert.equal(grade(s,a).pass,true);assert.equal(grade(s,b).pass,true);
  assert.equal(grade(s,a).phrase.teacherOnly,true);assert.equal(grade(s,b).phrase.automaticGrade,null);
  assert.notEqual(grade(s,a).phrase.text,grade(s,b).phrase.text);
  assert.equal(grade(s,update(s,emptyDraft(s),{kind:'phrase',value:'address'})).pass,false);
  assert.deepEqual(auditionPlan(s,a,{mode:'annotation'}),auditionPlan(s,b,{mode:'annotation'}));
 }
});
test('audio plays the fixed original attacks, distinguishes same-pitch reattack from a real tied continuation',()=>{
 const signature=(s,d)=>auditionPlan(s,d).events.map(e=>[e.from,e.to,e.midi]);
 assert.deepEqual(signature('guide',write('guide')),expected.guide.slots);
 assert.deepEqual(signature('transfer',write('transfer')),[[0,3,65],[3,4,67],[4,6,69],[6,9,67],[9,11,65]]);
 for(const s of ['guide','transfer'])assert.deepEqual(signature(s,write(s)),signature(s,emptyDraft(s)));
});
test('wrong annotations change only synthetic marker cue timestamps, not the authentic fixed score',()=>{
 const d=write('transfer');
 const bad=update('transfer',update('transfer',d,{kind:'underlay',index:4,value:'heute-1'}),{kind:'stress',index:0,value:{syllableId:'musik-1',slotId:'n0'}});
 const ref=auditionPlan('transfer',d),draft=auditionPlan('transfer',bad,{mode:'annotation'});
 assert.deepEqual(draft.events.filter(e=>e.line==='score'),ref.events);
 const x=draft.events.find(e=>e.id==='underlay-n4'),y=draft.events.find(e=>e.id==='stress-musik');
 assert.deepEqual([x.from,x.midi,x.start,y.from,y.midi],[8,88,2.28,0,91]);
 assert.equal(auditionPlan('transfer',bad).pronunciationMeasured,false);
 assert.equal(grade('transfer',bad).hearingMeasured,false);
});
test('sparse or foreign drafts, unknown slots, cross-word marks and invalid phrase IDs fail closed',()=>{
 const d=write('transfer');
 assert.equal(grade('guide',d).integrity,false);
 assert.equal(grade('transfer',{...d,underlay:Array(6)}).integrity,false);
 assert.equal(update('transfer',d,{kind:'stress',index:0,value:{syllableId:'heute-0',slotId:'n1'}}),d);
 assert.equal(update('transfer',d,{kind:'stress',index:0,value:{syllableId:'musik-1',slotId:'n999'}}),d);
 assert.equal(update('transfer',d,{kind:'underlay',index:99,value:'hold'}),d);
 assert.equal(update('transfer',d,{kind:'phrase',value:'scores-perfect'}),d);
 assert.throws(()=>auditionPlan('guide',d),TypeError);
 assert.throws(()=>getStudy('toString'),TypeError);
});

test('public transfer clues and ungraded interpretation prompts do not reveal either word-stress answer',()=>{
 const meta=getStudy('transfer');
 const supplied=JSON.stringify({source:meta.source,choices:meta.phraseChoices});
 assert.match(meta.source.location,/独立判断词重音与谱面时值/);
 assert.match(meta.phraseChoices[1].text,/保留该词的常规词重音/);
 assert.doesNotMatch(supplied,/轻音节较长|重音节落在弱细分|词重音留在|更长的 Mu|重音落在|[-·]sik|musik-1|heute-0/i);
 assert.ok(meta.words.every(w=>w.syllables.every(token=>!Object.hasOwn(token,'stressed')&&!Object.hasOwn(token,'slotId'))));
 const studied=write('transfer');
 assert.equal(grade('transfer',studied).pass,true);
});

import {renderCadence} from '../src/cadence-workshop-audio.js';
test('reference and both distinct cue fundamentals fit the actual shared 2D-audio renderer contract',()=>{
 const role={score:'soprano',mark:'inner'};
 for(const s of ['guide','transfer']){
  const raw=auditionPlan(s,write(s),{mode:'annotation'});
  const marks=raw.events.filter(e=>e.line==='mark');
  assert.deepEqual([...new Set(marks.map(e=>e.midi))].sort((a,b)=>a-b),[88,91]);
  for(const e of raw.events)assert.ok(e.hz>=32&&e.hz<=1600);
  // Minimal Web Audio shape to exercise the production graph's real input
  // validation without creating a browser/device or observing a hardware signal.
  const make=()=>({connect(other){return other;},disconnect(){},start(){},stop(){},addEventListener(){},
   gain:{setValueAtTime(){},linearRampToValueAtTime(){}},frequency:{setValueAtTime(){}}});
  const ctx={currentTime:0,destination:{},createGain:make,createOscillator:make};
  const graph=renderCadence(ctx,{...raw,events:raw.events.map(e=>({...e,role:role[e.line]}))},0);
  graph.release(true);
 }
});
