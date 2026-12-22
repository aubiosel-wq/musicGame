import test from 'node:test';
import assert from 'node:assert/strict';
import {AXES,VOICES,CASES,getCase,emptyDraft,grade,makePlan,makePivotPlan,renderPcm} from '../src/enharmonic-pivot-model.js';

const answer={spelling:'dominant-seventh',path:'turn',confirmation:'new-cadence'};
const correct={spelling:true,path:true,confirmation:true};
const clocks={guide:[0,640,1060,1440,1960,2380,2800,3480],transfer:[0,720,1180,1560,2120,2580,3040,3800]};
const frame=ms=>48*ms;
const names=['pivot','path-a','path-b','arrival','confirm-a','confirm-b','close'];
const noteMidi={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function decode(note){
 const [,letter,symbol,octave]=note.match(/^([A-G])([♯♭]?)(\d)$/u);
 return 12*(+octave+1)+noteMidi[letter]+(symbol==='♭'?-1:symbol==='♯'?1:0);
}
const stages=plan=>plan.stages.map(stage=>stage.notes.map(n=>n.midi));
const data=pcm=>Buffer.from(pcm.buffer,pcm.byteOffset,pcm.byteLength);
const matches=(a,b)=>assert.equal(data(a).equals(data(b)),true);
const differs=(a,b)=>assert.equal(data(a).equals(data(b)),false);

test('pivot work orders have an independent three-axis gate across all 24 offered drafts',()=>{
 let visited=0;
 for(const c of CASES){
  let passed=0;
  for(const s of c.choices.spelling)for(const p of c.choices.path)for(const q of c.choices.confirmation){
   const d={spelling:s.id,path:p.id,confirmation:q.id};
   const result=grade(c.id,d);
   const expected=Object.fromEntries(AXES.map(axis=>[axis,answer[axis]===d[axis]]));
   assert.equal(result.ready,true);
   assert.deepEqual(result.axes,expected);
   assert.equal(result.passed,AXES.every(axis=>expected[axis]));
   assert.equal(AXES.every(axis=>result.feedback[axis].length>12),true);
   passed+=Number(result.passed);visited++;
   assert.equal(makePlan(c.id,d).id,c.id);
  }
  assert.equal(passed,1);
 }
 assert.equal(visited,24);
 assert.notDeepEqual(CASES[0].choices.path.map(o=>o.id),CASES[1].choices.path.map(o=>o.id));
 assert.notDeepEqual(CASES[0].choices.spelling.map(o=>o.id),CASES[1].choices.spelling.map(o=>o.id));
 assert.notDeepEqual(CASES[0].choices.confirmation.map(o=>o.id),CASES[1].choices.confirmation.map(o=>o.id));
});

test('malformed or incomplete pivot papers never render, grade, or leak an answer',()=>{
 assert.deepEqual(emptyDraft(),{spelling:null,path:null,confirmation:null});
 for(const input of [null,[],{},emptyDraft(),{...answer,extra:'turn'},{...answer,path:'missing'},
  Object.create(answer)]){
  assert.equal(makePlan('guide',input),null);
  const report=grade('guide',input);
  assert.equal(report.ready,false);assert.equal(report.passed,false);assert.deepEqual(report.feedback,{});
 }
 assert.equal(getCase('not-a-case'),null);
 assert.equal(makePlan('not-a-case',answer),null);
 assert.equal(makePivotPlan('not-a-case'),null);
 assert.equal(grade('not-a-case',answer).ready,false);
 assert.equal(renderPcm(null).length,0);
 assert.throws(()=>renderPcm(makePivotPlan('guide'),47999.5),RangeError);
 assert.throws(()=>renderPcm(makePivotPlan('guide'),48000,'wrong'),RangeError);
 assert.throws(()=>renderPcm({id:'guide',durationMs:30,events:[]}),TypeError);
});

test('guide and transfer lock voicing, orthography, and half-open clocks',()=>{
 const spelledPivots=[
  {guide:['A♭2','E♭3','C4','F♯4'],transfer:['B♭2','F3','D4','G♯4']},
  {guide:['A♭2','E♭3','C4','G♭4'],transfer:['B♭2','F3','D4','A♭4']},
 ];
 const pitches={guide:[44,51,60,66],transfer:[46,53,62,68]};
 for(const {id} of CASES){
  for(const [i,spelling] of ['augmented-sixth','dominant-seventh'].entries()){
   const p=makePlan(id,{...answer,spelling});
   assert.equal(p.durationMs,clocks[id].at(-1));
   assert.deepEqual(p.stages.map(s=>s.id),names);
   assert.deepEqual(p.stages.map(s=>s.startMs),clocks[id].slice(0,-1));
   assert.deepEqual(p.stages.map(s=>s.endMs),clocks[id].slice(1));
   assert.deepEqual(p.stages[0].notes.map(n=>n.note),spelledPivots[i][id]);
   assert.deepEqual(p.stages[0].notes.map(n=>n.midi),pitches[id]);
   assert.deepEqual(p.stages[0].notes.map(n=>n.voice),VOICES);
   for(const stage of p.stages)for(const note of stage.notes)assert.equal(decode(note.note),note.midi);
   assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.stages[0].notes[0]));
  }
  const p=makePivotPlan(id);
  assert.equal(p.durationMs,clocks[id][1]);
  assert.equal(p.stages.length,1);
  assert.equal(p.events.length,4);
 }
});

test('different functional paths reach different roots without changing the pivot',()=>{
 const expected={
  guide:{stay:[[43,51,60,67],[43,50,59,67],[48,51,60,67]],turn:[37,56,61,65]},
  transfer:{stay:[[45,53,62,69],[45,52,61,69],[50,53,62,69]],turn:[39,58,63,67]},
 };
 for(const {id} of CASES){
  const local=makePlan(id,{spelling:'augmented-sixth',path:'stay',confirmation:'local-cadence'});
  const remote=makePlan(id,answer);
  assert.deepEqual(stages(local)[0],stages(remote)[0]);
  assert.deepEqual(stages(local).slice(1,4),expected[id].stay);
  assert.deepEqual(stages(remote).slice(1,4),Array(3).fill(expected[id].turn));
  assert.deepEqual([0,3].map(k=>stages(local)[1][k]-stages(local)[0][k]),[-1,1]);
  assert.equal(stages(remote)[1][3]-stages(remote)[0][3],-1);
  assert.equal(stages(remote)[1][2]-stages(remote)[0][2],1);
  assert.equal(local.events.filter(e=>e.startMs===clocks[id][1]).length,4);
  assert.equal(remote.events.filter(e=>e.startMs===clocks[id][1]&&e.endMs===clocks[id][4]).length,4);
 }
});

test('a new-key arrival alone or followed by the wrong cadence remains a foil',()=>{
 const newCadences=[
  [[42,58,63,66],[44,56,60,66],[37,56,61,65]],
  [[44,60,65,68],[46,58,62,68],[39,58,63,67]],
 ];
 const oldCadences=[
  [[41,50,56,65],[43,55,59,65],[48,55,60,63]],
  [[43,52,58,67],[45,57,61,67],[50,57,62,65]],
 ];
 for(const [i,{id}] of CASES.entries()){
  const plan=makePlan(id,answer);
  const missing=makePlan(id,{...answer,confirmation:'arrival-only'});
  const old=makePlan(id,{...answer,confirmation:'local-cadence'});
  assert.deepEqual(stages(plan).slice(4),newCadences[i]);
  assert.deepEqual(stages(old).slice(4),oldCadences[i]);
  assert.deepEqual(stages(missing).slice(4),[[],[],[]]);
  assert.deepEqual(stages(missing).slice(0,4),stages(plan).slice(0,4));
  const [,dominant,tonic]=stages(plan).slice(4);
  assert.deepEqual([tonic[2]-dominant[2],tonic[3]-dominant[3]],[1,-1]);
  assert.deepEqual(grade(id,answer).axes,correct);
  for(const confirmation of ['local-cadence','arrival-only'])assert.deepEqual(grade(id,{...answer,confirmation}).axes,{...correct,confirmation:false});
 }
});

test('only the chosen audible window changes, while either enharmonic spelling stays bit-identical',()=>{
 for(const {id} of CASES){
  const pivotEnd=frame(clocks[id][1]),confirm=frame(clocks[id][4]);
  const good=renderPcm(makePlan(id,answer));
  const respell=renderPcm(makePlan(id,{...answer,spelling:'augmented-sixth'}));
  const stay=renderPcm(makePlan(id,{...answer,path:'stay'}));
  const old=renderPcm(makePlan(id,{...answer,confirmation:'local-cadence'}));
  const noConfirmation=renderPcm(makePlan(id,{...answer,confirmation:'arrival-only'}));
  const isolated=renderPcm(makePivotPlan(id));
  assert.equal(good.length,frame(clocks[id].at(-1)));
  assert.equal(isolated.length,pivotEnd);
  matches(good,respell);
  for(const signal of [good,stay,old,noConfirmation])matches(signal.subarray(0,pivotEnd),isolated);
  matches(good.subarray(confirm),stay.subarray(confirm));
  differs(good.subarray(pivotEnd,confirm),stay.subarray(pivotEnd,confirm));
  for(const signal of [old,noConfirmation])matches(good.subarray(0,confirm),signal.subarray(0,confirm));
  differs(good.subarray(confirm),old.subarray(confirm));
  assert.ok(noConfirmation.subarray(confirm).every(x=>x===0));
  assert.ok(isolated.some(x=>Math.abs(x)>.10));
  assert.equal(good[0],0);assert.equal(good[pivotEnd-1],0);assert.equal(good[confirm-1],0);
 }
});

test('isolating native voice tracks preserves the exact clock and reconstructs the mix',()=>{
 for(const {id} of CASES){
  const p=makePivotPlan(id), mix=renderPcm(p,44100);
  const tracks=VOICES.map(v=>renderPcm(p,44100,v));
  const expected=Math.round(p.durationMs*44.1);
  assert.equal(mix.length,expected);
  for(const x of tracks)assert.equal(x.length,expected);
  let residual=0,peak=0;
  for(let i=0;i<mix.length;i++){
   residual=Math.max(residual,Math.abs(mix[i]-tracks.reduce((sum,x)=>sum+x[i],0)));
   peak=Math.max(peak,Math.abs(mix[i]));
  }
  assert.ok(residual<5e-8);assert.ok(peak>.1&&peak<.45);
 }
});
