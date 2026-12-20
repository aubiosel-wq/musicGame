import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,startingDraft,update,grade,auditionPlan} from '../src/clarinet-register-bridge-model.js';

const lookup=Object.freeze({'e-a':[52,71],'e-b':[52,71],'f-a':[53,72],'f-b':[53,72],'throat-a':[69,70]});
const ok={before:true,after:true,timing:true,mechanism:true,articulation:true,passed:true};
const reference=[
 {id:'guide',step:250,air:[0,4,8],written:[52,71],families:['e-a','e-b'],cue:[2250,2750,62],gaps:[0,937.5,1000,2000],cases:10800,passes:16},
 {id:'transfer',step:210,air:[1,3,6],written:[70,72],families:['f-a','f-b'],cue:[1470,1890,62],gaps:[210,577.5,630,1260],cases:3780,passes:10},
];
function changed(id,draft,action){
 const v=update(id,draft,action);assert.ok(v);return v;
}
const plan=(id,draft,scope='all',version='draft')=>auditionPlan(id,draft,{scope,version});
const reed=p=>p.events.filter(e=>e.role==='clarinet');
const steps=v=>v.steps.map(x=>[x.atMs,x.writtenMidi,x.midi]);
function solved(id,body){
 let v=startingDraft(id);
 if(id==='guide'){
  v=changed(id,v,{type:'start',body,register:false});
  return changed(id,v,{type:'register',atTick:4,active:true});
 }
 v=changed(id,v,{type:'register',atTick:null,active:null});
 return changed(id,v,{type:'body',atTick:3,body});
}
test('nominal educational key combinations use five primary-source families and written-to-concert minus two for every state',()=>{
 for(const body of getStudy('guide').bodies){
  assert.deepEqual([body.off,body.on],lookup[body.id]);
  for(const enabled of [false,true]){
   const g=changed('guide',startingDraft('guide'),{type:'start',body:body.id,register:enabled});
   for(const id of ['guide','transfer']){
    const p=plan(id,changed(id,startingDraft(id),{type:'start',body:body.id,register:enabled}),'clarinet');
    assert.equal(p.stateSteps[0].writtenMidi,lookup[body.id][Number(enabled)]);
    assert.equal(p.stateSteps[0].midi,p.stateSteps[0].writtenMidi-2);
    for(const step of reed(p).flatMap(e=>e.steps)){
     assert.equal(step.midi,step.writtenMidi-2);
     assert.equal(step.hz,440*2**((step.midi-69)/12));
    }
   }
   assert.ok(Object.isFrozen(g));
  }
 }
});
test('both supported equivalent paths in each study preserve true continuous source, exact band and immutable next cue',()=>{
 for(const {id,step,air,written,families,cue} of reference){
  const base=plan(id,null,'all','before');
  const windows=air.map(x=>x*step);
  for(const body of families){
   const d=solved(id,body),all=plan(id,d),solo=plan(id,d,'clarinet'),band=plan(id,d,'band');
   assert.deepEqual(grade(id,d),ok);
   assert.equal(all.durationMs,12*step);
   assert.equal(reed(all).length,1);
   assert.deepEqual(reed(all).map(n=>[n.startMs,n.endMs]),[[windows[0],windows[2]]]);
   assert.deepEqual(steps(reed(all)[0]),[[windows[0],written[0],written[0]-2],[windows[1],written[1],written[1]-2]]);
   assert.deepEqual(solo.events,reed(all));
   assert.deepEqual(solo.stateSteps,all.stateSteps);
   assert.deepEqual(band.events,base.events.filter(e=>e.role!=='clarinet'));
   assert.deepEqual(band.events.filter(e=>e.role==='cue').map(e=>[e.startMs,e.endMs,e.midi]),[cue]);
   assert.deepEqual(band.stateSteps,[]);
  }
 }
});
test('same endpoint late toggle, register no-op across break, losing the register and a redundant physical change are literal separate foils',()=>{
 const late=startingDraft('guide');
 assert.deepEqual(grade('guide',late),{...ok,timing:false,passed:false});
 assert.deepEqual(steps(reed(plan('guide',late))[0]),[[0,52,50],[1250,71,69]]);
 const d=solved('guide','e-a'),mixed=changed('guide',d,{type:'body',atTick:4,body:'e-b'});
 assert.deepEqual(reed(plan('guide',mixed)),reed(plan('guide',d)));
 assert.notDeepEqual(plan('guide',mixed).stateSteps,plan('guide',d).stateSteps);
 assert.deepEqual(grade('guide',mixed),{...ok,mechanism:false,passed:false});
 const noOp=startingDraft('transfer');
 assert.deepEqual(steps(reed(plan('transfer',noOp))[0]),[[210,70,68]]);
 assert.deepEqual(grade('transfer',noOp),{...ok,after:false,timing:false,mechanism:false,passed:false});
 const dropped=changed('transfer',solved('transfer','f-b'),{type:'register',atTick:3,active:false});
 assert.deepEqual(steps(reed(plan('transfer',dropped))[0]),[[210,70,68],[630,53,51]]);
 assert.deepEqual(grade('transfer',dropped),{...ok,after:false,timing:false,mechanism:false,passed:false});
});
test('split exercise emits two actual gates and silence, independently of correct nominal key changes',()=>{
 for(const {id,families,gaps,written} of reference){
  const d=changed(id,solved(id,families[0]),{type:'articulation',value:'split'});
  const p=plan(id,d);
  assert.deepEqual(grade(id,d),{...ok,articulation:false,passed:false});
  assert.deepEqual(reed(p).flatMap(e=>[e.startMs,e.endMs]),gaps);
  assert.deepEqual(reed(p).map(e=>e.steps.map(s=>s.writtenMidi)),written.map(x=>[x]));
  assert.deepEqual(p.events.filter(n=>n.role!=='clarinet'),plan(id,solved(id,families[0]),'band').events);
 }
});
test('independent tick-state truth table admits both variants and harmless no-ops but no wrong placement',()=>{
 for(const {id,air,written,cases,passes} of reference){
  const [start,seam,end]=air,ticks=Array.from({length:end-start-1},(_,i)=>start+i+1);
  const keys=Object.keys(lookup);
  const bm=[null,...ticks.flatMap(atTick=>keys.map(body=>({atTick,body})))];
  const rm=[null,...ticks.flatMap(atTick=>[false,true].map(active=>({atTick,active})))];
  let judged=0,accepted=0;
  for(const startBody of keys)for(const startRegister of [false,true])for(const bodyChange of bm)for(const registerChange of rm)
   for(const articulation of ['continuous','split']){
    const d={startBody,startRegister,bodyChange,registerChange,articulation};
    let body=startBody,r=startRegister;const states=[],pitch=[];
    for(let at=start;at<end;at++){
     if(bodyChange?.atTick===at)body=bodyChange.body;
     if(registerChange?.atTick===at)r=registerChange.active;
     states.push([body,r]);pitch.push(lookup[body][+r]);
    }
    const predicate=id==='guide'?/e-/.test(startBody)&&!startRegister&&r&&states.every(k=>k[0]===startBody):
     startBody==='throat-a'&&/f-/.test(body)&&states.every(k=>k[1]);
    const want={before:pitch[0]===written[0],after:pitch.at(-1)===written[1],timing:pitch.every((note,i)=>note===written[Number(start+i>=seam)]),
     mechanism:predicate,articulation:articulation==='continuous'};
    want.passed=Object.values(want).every(Boolean);
    assert.deepEqual(grade(id,d),want);judged++;if(want.passed)accepted++;
   }
  assert.equal(judged,cases);assert.equal(accepted,passes);
 }
});
test('malformed actions and scope substitution fail closed without rewriting the source or cue',()=>{
 const d=startingDraft('guide'),copy=structuredClone(d);
 for(const action of [{type:'body',atTick:0,body:'f-a'},{type:'body',atTick:4,body:'unknown'},
  {type:'start',body:'e-a',register:1},{type:'register',atTick:8,active:true},
  {type:'articulation',value:'legato'},{type:'register',atTick:4,active:true,overwriteCue:0},null])assert.equal(update('guide',d,action),null);
 assert.deepEqual(d,copy);assert.equal(plan('guide',d,'cue'),null);assert.equal(plan('guide',null),null);
 assert.deepEqual(plan('guide',{bad:true},'band','before'),plan('guide',null,'band','before'));
 assert.ok(Object.isFrozen(getStudy('guide').band[2]));
});
