import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,startingDraft,update,grade,auditionPlan} from '../src/opera-pit-handoff-model.js';
const parts=['support1','support2','prep','launch'];
const cfg={
 guide:[['line1',0],['line2',1],['ready',1],['ready',4]],
 transfer:[['pit1',0],['pit2',0],['ready',1],['number',0]],
};
function written(id,rows){
 let d=emptyDraft(id);
 for(const [i,[anchor,offset]] of rows.entries()){
  d=update(id,d,{type:'bind',slot:parts[i],anchor,offset});assert.ok(d);
 }
 return d;
}
const play=(id,d,take='a',scope='all',version='draft')=>auditionPlan(id,d,{take,scope,version});
const onset=(p,k)=>p.events.find(x=>x.id===k)?.atTick??null;
const clean=(id)=>({id,first:true,second:true,preparation:true,launchWindow:true,clear:true,passed:true});
const ledger=[
 ['guide','a',31,62,73,76,74,19900],['guide','b',37,70,81,84,82,20700],
 ['transfer','a',30,55,81,90,88,21300],['transfer','b',30,55,85,90,88,21300],['transfer','c',34,59,89,94,92,21700],
];

test('public intro offers binding names but never private release/beat coordinates or an authored answer',()=>{
 for(const id of ['guide','transfer']){
  const s=getStudy(id),d=emptyDraft(id);
  assert.equal(s.numberTicks,120);
  assert.equal(Object.hasOwn(s,'details'),false);
  assert.equal(Object.hasOwn(s,'number'),false);
  assert.ok(s.takes.every(x=>Object.keys(x).length===2));assert.ok(s.anchors.every(x=>Object.keys(x).length===2));
  assert.equal(grade(id,d).complete,false);assert.equal(grade(id,d).passed,false);
  const p=play(id,d);
  assert.equal(p.events.some(e=>e.id.startsWith('support')||e.id.startsWith('number')),false);
  assert.deepEqual(p.signals.map(x=>x.role),['ready']);
 }
 assert.equal(getStudy('__proto__'),null);
 assert.equal(auditionPlan('guide',null,{take:'a',scope:'all',version:'draft'}),null);
});
test('actual cue-led schedules preserve authored all/solo clocks and independent fixed voices and pit',()=>{
 for(const [id,take,a,b,prep,launch,pickup,duration] of ledger){
  const d=written(id,cfg[id]),p=play(id,d,take),stage=play(id,d,take,'stage'),pit=play(id,d,take,'pit');
  const base=play(id,null,take,'all','before');
  assert.equal(p.durationMs,duration);assert.equal(stage.durationMs,duration);assert.equal(pit.durationMs,duration);
  assert.equal(onset(p,'support1:0'),a);assert.equal(onset(p,'support2:0'),b);assert.equal(onset(p,'number-pickup'),pickup);
  assert.deepEqual(p.signals.filter(x=>x.role!=='ready').map(x=>[x.role,x.atTick]),[['prep',prep],['launch',launch]]);
  assert.equal(onset(p,'number-melody:0:0'),launch);
  assert.deepEqual(p.events.filter(e=>e.role==='voice'||e.role==='pit-fixed'),base.events.filter(e=>e.role==='voice'||e.role==='pit-fixed'));
  assert.deepEqual(stage.events,p.events.filter(e=>e.role==='voice'||e.role==='number-melody'));
  assert.deepEqual(pit.events,p.events.filter(e=>e.role!=='voice'&&e.role!=='number-melody'));
  assert.deepEqual(stage.signals,pit.signals);
  assert.equal(p.events.some(e=>['ready','prep','launch'].includes(e.role)),false);
  const score=grade(id,d);
  assert.equal(score.passed,true);assert.deepEqual(score.takes.find(x=>x.id===take),clean(take));
 }
});
test('absolute guide transport copies a working A but genuinely runs before the voice and ready state in B',()=>{
 const d=startingDraft('guide'),score=grade('guide',d),p=play('guide',d,'b');
 assert.deepEqual(score.takes[0],clean('a'));
 assert.deepEqual(score.takes[1],{id:'b',first:false,second:false,preparation:false,launchWindow:false,clear:false,passed:false});
 assert.equal(score.authority,false);
 assert.equal(onset(p,'support1:0'),31);assert.equal(onset(p,'support2:0'),62);
 assert.equal(onset(p,'number-pickup'),74);assert.equal(p.signals.find(s=>s.role==='ready').atTick,80);
 const voice=p.events.filter(e=>e.role==='voice');
 assert.ok(voice.some(n=>n.atTick<=31&&31<n.endTick));
 const jump=written('guide',[['line1',0],['line2',1],['ready',2],['ready',4]]);
 for(const row of grade('guide',jump).takes)assert.deepEqual(row,{...clean(row.id),preparation:false,passed:false});
});
test('the held-out pit leads, and fixed timings copied across A/B fail in actual C even independently of authority',()=>{
 const after=startingDraft('transfer'),copied=written('transfer',[['absolute',30],['absolute',55],['ready',1],['absolute',90]]);
 const anchored=written('transfer',cfg.transfer);
 for(const [id,a,b] of [['a',40,71],['b',42,75],['c',45,79]]){
  const late=play('transfer',after,id),source=play('transfer',anchored,id),row=grade('transfer',after).takes.find(x=>x.id===id);
  assert.equal(onset(late,'support1:0'),a);assert.equal(onset(late,'support2:0'),b);
  assert.ok(onset(source,'support1:0')<onset(source,'voice:0'));
  assert.ok(onset(source,'support2:0')<onset(source,'voice:2'));
  assert.equal(row.first,false);assert.equal(row.second,false);assert.equal(row.launchWindow,false);
 }
 assert.deepEqual(grade('transfer',copied).takes.slice(0,2),[clean('a'),clean('b')]);
 const c=grade('transfer',copied).takes[2];
 assert.deepEqual(c,{id:'c',first:false,second:false,preparation:false,launchWindow:false,clear:true,passed:false});
 assert.equal(grade('transfer',copied).authority,false);
 const p=play('transfer',anchored,'c'),a=play('transfer',anchored,'a');
 assert.deepEqual(p.events.filter(n=>n.role==='pit-fixed').map(n=>n.atTick),[39,65]);
 assert.deepEqual(p.events.filter(n=>n.role.startsWith('number')).map(n=>[n.id,n.atTick-4,n.endTick-4,n.midi]),
  a.events.filter(n=>n.role.startsWith('number')).map(n=>[n.id,n.atTick,n.endTick,n.midi]));
});
test('distinct safe cue recipes exist; malformed edits and scopes never mutate another take',()=>{
 let guides=0,held=0;
 for(const offset1 of [0,1])for(const offset2 of [0,1])for(const go of [4,5])for(const prep of [1,2]){
  const d=written('guide',[['line1',offset1],['line2',offset2],['ready',prep],['ready',go]]);
  assert.equal(grade('guide',d).passed,prep<go-2);
  if(grade('guide',d).passed)guides++;
 }
 for(const prep of [1,2]){
  const d=written('transfer',[['pit1',0],['pit2',0],['ready',prep],['number',0]]);
  assert.equal(grade('transfer',d).passed,true);held++;
 }
 assert.equal(guides,12);assert.equal(held,2);
 const d=written('guide',cfg.guide),copy=structuredClone(d);
 for(const a of [{type:'bind',slot:'launch',anchor:'absolute',offset:1},{type:'bind',slot:'launch',anchor:'number',offset:0},
  {type:'bind',slot:'support1',anchor:'line1',offset:9},{type:'bind',slot:'cue',anchor:'ready',offset:4},null])assert.equal(update('guide',d,a),null);
 assert.deepEqual(d,copy);
 assert.equal(play('guide',d,'c'),null);assert.equal(play('transfer',startingDraft('transfer'),'a','audience'),null);
 assert.equal(play('guide',d,'a','stage','solved'),null);
 assert.deepEqual(play('guide',null,'a','pit','before'),play('guide',d,'a','pit','before'));
});
