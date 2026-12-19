import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,grade,update} from '../src/violin-unison-handoff-model.js';
import {makeViolinUnisonReplay as replay} from '../src/violin-unison-replay-model.js';

const chairs=['p1','p2','p3','p4'];
const exactGuide=()=>auditionPlan('guide','fixed'),exactTransfer=()=>auditionPlan('transfer','fixed');
const config=(plan=exactGuide(),rest={})=>({completed:true,plan,mode:plan.mode==='fixed'?'fixed':'b',
 scope:'all',seamMs:plan.id==='guide'?2080:1380,...rest});
const get=(plan=exactGuide(),rest={})=>replay(config(plan,rest));
const signed=receipt=>receipt.rows.map(r=>[r.player,r.kind,r.eventId,r.startMs,r.endMs,r.offsetMs]);
const scoped=(plan,keep)=>({...plan,events:plan.events.filter(keep)});
function guideDraft({carrier='p2',fresh={p1:8,p2:8,p3:8,p4:8},cue=6}={}){
 let draft=emptyDraft('guide');
 for(const [i,player] of chairs.entries()){
  const write=(kind,value)=>{draft=update('guide',draft,{kind,player,value});};
  write('split',i<2?'low':'high');
  write('entry',player===carrier?'carry':'fresh');
  if(player!==carrier)write('onset',fresh[player]);
 }
 return update('guide',draft,{kind:'cue',value:cue});
}

test('completed guide retains exact original held start/end and three actual seam attack times',()=>{
 const r=get();
 assert.deepEqual({study:r.study,mode:r.mode,scope:r.scope,player:r.player,desk:r.desk,seamMs:r.seamMs,durationMs:r.durationMs},
  {study:'guide',mode:'fixed',scope:'all',player:null,desk:null,seamMs:2080,durationMs:4340});
 assert.deepEqual(signed(r),[
  ['p1','exact','unis-p1',2080,3120,0],['p2','held','pre-low-2-p2',1560,3120,-520],
  ['p3','exact','unis-p3',2080,3120,0],['p4','exact','unis-p4',2080,3120,0],
 ]);
 assert.deepEqual(r.rows[1].spans.map(s=>[s.midi,s.startMs,s.endMs,s.tiedAcross]),[
  [55,0,1040,false],[62,1560,3120,true],[64,3120,3640,false],
 ]);
 assert.equal(r.rows.flatMap(row=>row.spans).length,15);
});

test('held-out timeline is based on actual changed meter/clock and p3 held role, never guide defaults',()=>{
 const r=get(exactTransfer());
 assert.equal(r.seamMs,1380);
 assert.equal(r.durationMs,2940);
 assert.deepEqual(signed(r),[
  ['p1','exact','unis-p1',1380,2300,0],['p2','exact','unis-p2',1380,2300,0],
  ['p3','held','pre-high-2-p3',920,2300,-460],['p4','exact','unis-p4',1380,2300,0],
 ]);
 assert.deepEqual(r.rows[2].spans.map(s=>[s.midi,s.startMs,s.endMs,s.tiedAcross]),[
  [76,0,460,false],[69,920,2300,true],[67,2300,2760,false],
 ]);
});

test('wrong held chair and all fresh remain real observations, even with identical combined note times',()=>{
 const trueDraft=guideDraft(),wrongDraft=guideDraft({carrier:'p1'}),allFresh=guideDraft({carrier:null});
 const truePlan=auditionPlan('guide','draft',trueDraft),wrongPlan=auditionPlan('guide','draft',wrongDraft);
 assert.equal(grade('guide',trueDraft).pass,true);
 assert.equal(grade('guide',wrongDraft).pass,false);
 const notes=p=>p.events.map(e=>[e.midi,e.atMs,e.durationMs].join('/')).sort();
 assert.deepEqual(notes(truePlan),notes(wrongPlan));
 assert.deepEqual(signed(get(wrongPlan,{mode:'a'})).slice(0,2),[
  ['p1','held','pre-low-2-p1',1560,3120,-520],['p2','exact','unis-p2',2080,3120,0],
 ]);
 const r=get(auditionPlan('guide','draft',allFresh));
 assert.equal(r.mode,'b');
 assert.deepEqual(r.rows.map(row=>row.kind),['exact','exact','exact','exact']);
});

test('early, late and omitted report the exact separate starts, original clipped early sound and unaffected tail',()=>{
 const draft=guideDraft({fresh:{p1:7,p3:9,p4:null}}),plan=auditionPlan('guide','draft',draft);
 const r=get(plan);
 assert.deepEqual(signed(r),[
  ['p1','early','unis-p1',1820,3120,-260],['p2','held','pre-low-2-p2',1560,3120,-520],
  ['p3','late','unis-p3',2340,3120,260],['p4','omitted',null,null,null,null],
 ]);
 assert.deepEqual(r.rows[0].spans.slice(1,3).map(s=>[s.eventId,s.startMs,s.endMs]),[
  ['pre-low-2-p1',1560,1820],['unis-p1',1820,3120],
 ]);
 assert.deepEqual(r.rows[3].spans.map(s=>[s.phase,s.startMs,s.endMs]),[
  ['pre',0,780],['pre',1040,1820],['tail',3120,3640],
 ]);
});

test('actual single chair or desk scope exposes no evidence even about omitted entries of other chairs',()=>{
 const draft=guideDraft({fresh:{p1:7,p3:9,p4:null}}),plan=auditionPlan('guide','draft',draft);
 const player=get(scoped(plan,e=>e.player==='p4'),{scope:'player',player:'p4'});
 assert.deepEqual(signed(player),[['p4','omitted',null,null,null,null]]);
 const desk=get(scoped(plan,e=>e.desk===1),{scope:'desk',desk:1});
 assert.deepEqual(desk.rows.map(row=>[row.player,row.kind]),[['p1','early'],['p2','held']]);
 const secondDesk=get(scoped(exactTransfer(),e=>e.desk===2),{scope:'desk',desk:2});
 assert.deepEqual(secondDesk.rows.map(row=>row.player),['p3','p4']);
 assert.equal(get(plan,{scope:'desk',desk:1}),null);
 assert.equal(get(plan,{scope:'player',player:'p2'}),null);
 assert.equal(get(scoped(plan,e=>e.player==='p2'),{scope:'player',player:'p1'}),null);
 assert.equal(get(scoped(plan,e=>e.player==='p2'),{scope:'player',player:'p2',desk:1}),null);
 assert.equal(get(plan,{scope:'all',player:'p1'}),null);
 assert.equal(get(plan,{scope:'desk',desk:'1'}),null);
 assert.equal(get(plan,{scope:'other'}),null);
});

test('strict completed flag, presentation mode, actual playability and public clock; no synthetic/evidence bypass',()=>{
 const plan=exactGuide();
 for(const completed of [false,'true',1,undefined,null])assert.equal(get(plan,{completed}),null);
 assert.equal(replay(null),null);
 assert.equal(get(plan,{mode:'guide'}),null);
 assert.equal(get(plan,{mode:'a'}),null);
 assert.equal(get(plan,{mode:'b'}),null);
 assert.equal(get(exactTransfer(),{seamMs:2080}),null);
 assert.equal(get(plan,{seamMs:2081}),null);
 assert.equal(get({...plan,durationMs:4400}),null);
 assert.equal(get({...plan,id:'constructor'}),null);
 assert.equal(get({...plan,events:[]}),null);
 assert.equal(get({...plan,events:Array(41).fill(plan.events[0])}),null);
 assert.equal(get({...plan,events:Array(4)}),null);
});

test('malformed, unaudible or ambiguous payload cannot add cue/identity/coverage/onset evidence',()=>{
 const p=exactGuide(),o=p.events[0],tie=p.events.find(e=>e.tiedAcross),fresh=p.events.find(e=>e.id==='unis-p1');
 function change(base,ev,patch){return {...base,events:base.events.map(e=>e.id===ev.id?{...e,...patch}:e)};}
 for(const m of [
  change(p,o,{phase:'cue',id:'false-cue-p1'}),change(p,o,{voice:'violin'}),
  change(p,o,{desk:2}),change(p,o,{player:'p9'}),change(p,o,{midi:51}),change(p,o,{id:'fraudulent'}),
  change(p,o,{startTick:-1}),change(p,o,{atMs:12}),change(p,o,{durationMs:0}),change(p,o,{endTick:Infinity}),
  change(p,tie,{tiedAcross:false}),change(p,tie,{endTick:8,durationMs:520}),
  change(p,fresh,{tiedAcross:true}),change(p,fresh,{part:'low'}),
  {...p,events:[...p.events,{...o}]},  // duplicate identity
  {...p,events:[...p.events,{...fresh,id:'unis-duplicate-p1'}]}, // same-chair overlap
 ])assert.equal(get(m),null);
});

test('silent cue changes do not affect copied evidence; result is fully detached and immutable',()=>{
 const first=guideDraft({cue:6}),last=guideDraft({cue:7}),a=auditionPlan('guide','draft',first),b=auditionPlan('guide','draft',last);
 const print=get(a,{cueTick:6,heard:true,pass:true}),change=get(b,{cueTick:7,heard:false,pass:false});
 assert.deepEqual(print,change);
 assert.deepEqual(Object.keys(print),['study','mode','scope','player','desk','seamMs','durationMs','rows']);
 assert.deepEqual(Object.keys(print.rows[0]),['player','desk','kind','eventId','startMs','endMs','offsetMs','spans']);
 assert.ok(Object.isFrozen(print)&&Object.isFrozen(print.rows)&&Object.isFrozen(print.rows[0])&&
  Object.isFrozen(print.rows[0].spans)&&Object.isFrozen(print.rows[0].spans[0]));
 const copy=structuredClone(print);
 a.events[0].midi=87;a.events.reverse();
 assert.deepEqual(print,copy);
 assert.deepEqual(print.rows[0].spans.map(s=>s.midi),[55,62,62,64]);
});
