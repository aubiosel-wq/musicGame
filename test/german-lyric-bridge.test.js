import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/german-lyric-bridge-model.js';

const signed={
 guide:[{ipa:'iː',carry:'continue',bridge:20},{ipa:'ɪ',carry:'continue',bridge:22}],
 transfer:[{ipa:'ʏ',carry:'continue',bridge:14},{ipa:'yː',carry:'continue',bridge:18}],
};
const solve=(id,rows=signed[id])=>rows.reduce((d,row,index)=>Object.entries(row).reduce((v,[kind,value])=>update(id,v,{index,kind,value}),d),emptyDraft(id));
test('lexical IPA answer is not serialized in public metadata, and not required to start playing',()=>{
 for(const id of Object.keys(signed)){
  const p=getStudy(id);
  assert.equal(p.parts.length,2);assert.ok(Object.isFrozen(p.parts[0]));
  assert.deepEqual(p.options,['iː','ɪ','yː','ʏ']);
  for(const row of p.parts){assert.equal(Object.hasOwn(row,'ipa'),false);assert.equal(Object.hasOwn(row,'answer'),false);}
  assert.equal(grade(id,emptyDraft(id)).pass,false);
  assert.equal(auditionPlan(id,emptyDraft(id)).events.filter(e=>e.line==='score').length,2);
 }
});
test('contrast on identical notation can pass for both distinct written nuclei',()=>{
 const [a,b]=getStudy('guide').parts;
 for(const k of ['at','tie','next','end','bridgeLo','bridgeHi','midi','nextMidi','piano'])assert.deepEqual(a[k],b[k]);
 const g=grade('guide',solve('guide'));assert.equal(g.pass,true);assert.equal(g.pronunciationMeasured,false);
 const swapped=grade('guide',solve('guide',signed.guide.map((r,i)=>({...r,ipa:signed.guide[1-i].ipa}))));
 assert.deepEqual(swapped.rows.map(r=>[r.ipa,r.carry,r.bridge]),[[false,true,true],[false,true,true]]);
});
test('held-out changes meter, clock, both lexical positions and independent windows',()=>{
 const g=getStudy('guide'),t=getStudy('transfer');
 assert.equal(t.meter,3);assert.equal(t.tickMs,157);assert.notEqual(t.tickMs,g.tickMs);
 assert.deepEqual(t.parts.map(r=>r.word),['füllen','fühlen']);
 assert.ok(t.parts[0].bridgeHi<t.parts[1].bridgeLo);
 assert.equal(grade('transfer',solve('transfer')).pass,true);
 assert.equal(grade('transfer',solve('transfer',signed.guide)).pass,false);
});
test('each example permits alternative lawful cue timings and forbids borrowing the other window',()=>{
 for(const id of Object.keys(signed)){
  const p=getStudy(id);
  for(const edge of ['bridgeLo','bridgeHi'])assert.equal(grade(id,solve(id,signed[id].map((r,i)=>({...r,bridge:p.parts[i][edge]})))).pass,true);
 }
 const p=getStudy('transfer');
 const foil=solve('transfer',signed.transfer.map((r,i)=>({...r,bridge:p.parts[1-i].bridgeLo})));
 assert.deepEqual(grade('transfer',foil).rows.map(r=>r.bridge),[false,false]);
});
test('restarting a tie, premature consonant and a next-syllable collision are independent',()=>{
 const baseline=solve('guide');
 const restarted=grade('guide',update('guide',baseline,{index:0,kind:'carry',value:'restart'}));
 assert.deepEqual(restarted.rows[0],{ipa:true,carry:false,bridge:true,beforeNext:true,afterTie:true});
 const early=grade('guide',update('guide',baseline,{index:0,kind:'bridge',value:16}));
 assert.deepEqual(early.rows[0],{ipa:true,carry:true,bridge:false,beforeNext:true,afterTie:false});
 const collision=grade('guide',update('guide',baseline,{index:0,kind:'bridge',value:24}));
 assert.deepEqual(collision.rows[0],{ipa:true,carry:true,bridge:false,beforeNext:false,afterTie:true});
});
test('a held score event crosses the real bar line without a second attack',()=>{
 for(const id of Object.keys(signed))for(const index of [0,1]){
  const p=getStudy(id).parts[index], events=auditionPlan(id,solve(id),{index}).events;
  const [one,two]=events.filter(e=>e.line==='score');
  assert.equal(one.from,p.at);assert.ok(one.from<p.tie&&one.to>p.tie);
  assert.equal(one.to,p.next);assert.equal(two.from,p.next);assert.equal(two.to,p.end);
 }
});
test('same lexical plan produces exactly the same audio and cannot masquerade as a pronunciation sample',()=>{
 const d=solve('guide'),swapped=update('guide',d,{index:0,kind:'ipa',value:'ɪ'});
 assert.deepEqual(auditionPlan('guide',d,{mode:'annotation'}),auditionPlan('guide',swapped,{mode:'annotation'}));
 assert.equal(auditionPlan('guide',d).pronunciationMeasured,false);
});
test('annotations change only deliberate proxy cues, never the original score or piano',()=>{
 const d=solve('transfer');
 const wrong=update('transfer',update('transfer',d,{index:1,kind:'carry',value:'restart'}),{index:1,kind:'bridge',value:12});
 const reference=auditionPlan('transfer',wrong,{index:1});
 const plan=auditionPlan('transfer',wrong,{index:1,mode:'annotation'});
 assert.deepEqual(plan.events.filter(e=>e.line!=='mark'),reference.events);
 const cues=plan.events.filter(e=>e.line==='mark');
 assert.deepEqual(cues.map(e=>[e.id,e.from,e.start]),[['marked-consonant',12,1.884],['marked-restart',12,1.884]]);
 assert.deepEqual(auditionPlan('transfer',d,{index:1,mode:'annotation'}).events.filter(e=>e.line==='mark').map(e=>e.from),[18]);
});
test('foreign drafts, sparse drafts, invalid values and out-of-range switches do not pass',()=>{
 const d=solve('guide');
 assert.equal(grade('transfer',d).integrity,false);
 assert.equal(grade('guide',{study:'guide',rows:Array(2)}).integrity,false);
 for(const e of [{index:2,kind:'ipa',value:'ɪ'},{index:0,kind:'bridge',value:32},{index:0,kind:'bridge',value:NaN},{index:0,kind:'ipa',value:'i'},{index:0,kind:'carry',value:'other'}])assert.equal(update('guide',d,e),d);
 assert.throws(()=>auditionPlan('guide',d,{index:2}),TypeError);
 assert.throws(()=>getStudy('toString'),TypeError);
});

import {sceneLayout} from '../src/german-lyric-bridge-scene.js';
test('the artwork projects both true tie and independent learner markers on the written clock',()=>{
 const id='transfer',meta=getStudy(id),draft=solve(id);
 const layout=sceneLayout(289,538,{meta,index:1,kind:'bridge',draft,pending:16});
 assert.equal(layout.lanes[0].tieX,layout.lanes[1].tieX);
 assert.ok(layout.lanes[0].nextX<layout.lanes[1].nextX);
 for(const [i,mark] of signed.transfer.entries()){
  const r=layout.lanes[i],position=t=>35+t/meta.tickCount*(289-22-35);
  assert.ok(r.atX<r.tieX&&r.tieX<r.bridgeX&&r.bridgeX<r.nextX);
  assert.equal(r.bridgeX,position(mark.bridge));
 }
 assert.equal(draft.rows[1].bridge,18); // visual preview must not overwrite a committed bridge.
});
test('for compact and wide courts all selectable rectangles are separate 44px+ targets',()=>{
 for(const width of [245,289,320,420,600,920])for(const height of [450,475,538,565])
  for(const id of ['guide','transfer'])for(const index of [0,1])for(const kind of ['ipa','carry','bridge']){
   const meta=getStudy(id),draft=emptyDraft(id),l=sceneLayout(width,height,{meta,index,kind,draft,pending:null});
   for(const [i,a] of l.targets.entries()){
    assert.ok(a.left>=0&&a.top>=0&&a.right<=width&&a.bottom<=height);
    assert.ok(a.w>=44&&a.h>=44);
    for(const b of l.targets.slice(i+1))assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top);
   }
  }
});
