import test from 'node:test';
import assert from 'node:assert/strict';
import {AXES,CASES,VOICES,emptyDraft,getCase,grade,makePlan,renderPcm} from '../src/neapolitan-bridge-model.js';

const guide={structure:'flat-major',seat:'third',path:'direct'};
const transfer={structure:'flat-major',seat:'third',path:'six-four'};
const at=(plan,id,voice)=>plan.stages.find(x=>x.id===id).notes.find(x=>x.voice===voice);
const voiceEvents=(plan,voice)=>plan.events.filter(x=>x.voice===voice);
const frames48=ms=>48*ms;

test('all 24 offered drafts grade three independent dimensions and have exactly one acceptance per case',()=>{
 assert.deepEqual(AXES,['structure','seat','path']);
 assert.deepEqual(CASES.map(x=>x.id),['guide','transfer']);
 for(const [id,answer] of [['guide',guide],['transfer',transfer]]){
  const row=getCase(id),accepted=[];
  assert.ok(row);
  assert.deepEqual(Object.keys(row),['id','title','key','task','choices']);
  for(const {id:structure} of row.choices.structure)
   for(const {id:seat} of row.choices.seat)
    for(const {id:path} of row.choices.path){
     const draft={structure,seat,path},result=grade(id,draft);
     assert.ok(result.ready);
     assert.deepEqual(result.axes,{structure:structure===answer.structure,seat:seat===answer.seat,path:path===answer.path});
     assert.ok(Object.values(result.feedback).every(v=>typeof v==='string'&&v.trim()));
     if(result.passed)accepted.push(draft);
     const plan=makePlan(id,draft);
     assert.equal(plan.stages.length,5);
     assert.equal(plan.stages.at(-1).endMs,plan.durationMs);
     for(const voice of VOICES){
      let cursor=0;
      for(const e of voiceEvents(plan,voice)){
       assert.equal(e.startMs,cursor);
       assert.ok(e.endMs>e.startMs);
       cursor=e.endMs;
      }
      assert.equal(cursor,plan.durationMs);
     }
    }
  assert.deepEqual(accepted,[answer]);
 }
});

test('blank and malformed drafts cannot obtain a preview, answer key or grade',()=>{
 const empty=emptyDraft();assert.deepEqual(empty,{structure:null,seat:null,path:null});
 const forged=[
  empty,{...guide,structure:'major'},{...guide,extra:true},Object.create(guide),
  {structure:'flat-major',seat:'third'},['flat-major','third','direct'],null,
 ];
 for(const draft of forged){
  assert.equal(makePlan('guide',draft),null);
  assert.deepEqual(grade('guide',draft),{ready:false,passed:false,axes:{structure:false,seat:false,path:false},feedback:{}});
 }
 assert.equal(makePlan('unregistered',guide),null);
 assert.equal(renderPcm(makePlan('guide',empty)).length,0);
 assert.notEqual(emptyDraft(),empty);
});

test('root-position and diatonic foils change the actual assembled notes and not the later harmonic ending',()=>{
 for(const [id,answer,expected] of [['guide',guide,[41,37,38,73,74]],['transfer',transfer,[38,46,47,70,71]]]){
  const [third,flatRoot,naturalRoot,flatLead,naturalLead]=expected;
  const want=makePlan(id,answer);
  const root=makePlan(id,{...answer,seat:'root'});
  const wrong=makePlan(id,{...answer,structure:'diatonic'});
  const wrongRoot=makePlan(id,{...answer,structure:'diatonic',seat:'root'});
  assert.deepEqual([want,root,wrong,wrongRoot].map(x=>at(x,'arrangement','bass').midi),
   [third,flatRoot,third,naturalRoot]);
  assert.deepEqual([want,root,wrong,wrongRoot].map(x=>at(x,'arrangement','soprano').midi),
   [flatLead,flatLead,naturalLead,naturalLead]);
  assert.deepEqual([root,wrong,wrongRoot].map(x=>x.stages.slice(-2)),[want.stages.slice(-2),want.stages.slice(-2),want.stages.slice(-2)]);
 }
});

test('the guide spelling descends a diminished third directly into V and does not reattack at the empty intermediate slot',()=>{
 const p=makePlan('guide',guide),sop=voiceEvents(p,'soprano');
 assert.deepEqual(p.stages.map(x=>x.endMs),[480,1200,1680,2160,2880]);
 assert.deepEqual(sop.map(({note,midi,startMs,endMs})=>[note,midi,startMs,endMs]),[
  ['C5',72,0,480],['D♭5',73,480,1200],['B4',71,1200,2160],['C5',72,2160,2880],
 ]);
 for(const v of VOICES)assert.ok(voiceEvents(p,v).some(x=>x.startMs===1200&&x.endMs>=2160));
});

test('the transfer preserves E bass while both higher voices resolve from a true cadential six-four',()=>{
 const p=makePlan('transfer',transfer);
 assert.deepEqual(p.stages.map(x=>x.endMs),[520,1220,1660,2220,3040]);
 assert.deepEqual(p.stages.map(x=>x.notes.map(({midi})=>midi)),[
  [45,52,60,69],[38,53,62,70],[40,52,60,69],[40,52,59,68],[45,52,60,69],
 ]);
 assert.deepEqual(voiceEvents(p,'bass').find(x=>x.note==='E2'),{
  voice:'bass',midi:40,note:'E2',startMs:1220,endMs:2220,amp:.108,
 });
 assert.deepEqual(voiceEvents(p,'soprano').slice(1,4).map(x=>x.note),['B♭4','A4','G♯4']);
 const approach=p.stages[2].notes,dominant=p.stages[3].notes;
 assert.deepEqual([approach,dominant].map(x=>x.slice(2).map(note=>(note.midi-x[0].midi)%12)),[[8,5],[7,4]],
  'minor sixth→fifth and perfect fourth→major third over the same bass');
});

test('held foil shares the final destination but really sustains its original high note over the first dominant-bass slot',()=>{
 const p=makePlan('transfer',{...transfer,path:'held'}),q=makePlan('transfer',transfer);
 assert.deepEqual(p.stages.slice(-2),q.stages.slice(-2));
 assert.deepEqual(voiceEvents(p,'soprano').map(({note,startMs,endMs})=>[note,startMs,endMs]),[
  ['A4',0,520],['B♭4',520,1660],['G♯4',1660,2220],['A4',2220,3040],
 ]);
 assert.equal(at(p,'approach','bass').midi,at(q,'approach','bass').midi);
 assert.equal(at(p,'approach','soprano').note,'B♭4');
 const wrong=makePlan('transfer',{...transfer,path:'held',structure:'diatonic'});
 assert.equal(at(wrong,'approach','soprano').note,'B4');
 assert.ok(grade('transfer',{...transfer,path:'held'}).feedback.path.includes('B♭4'));
});

test('48 kHz PCM physically changes the independently edited path and bass without changing the final upper tail',()=>{
 const p=makePlan('transfer',transfer);
 const d=makePlan('transfer',{...transfer,path:'direct'});
 const h=makePlan('transfer',{...transfer,path:'held'});
 const r=makePlan('transfer',{...transfer,seat:'root'});
 const s=[p,d,h].map(x=>renderPcm(x,48000,'soprano'));
 assert.deepEqual(s.map(x=>x.length),[145920,145920,145920]);
 const midpoint=frames48(1400),stop=frames48(1560);
 assert.notDeepEqual(s[0].slice(midpoint,stop),s[1].slice(midpoint,stop));
 assert.notDeepEqual(s[0].slice(midpoint,stop),s[2].slice(midpoint,stop));
 assert.notDeepEqual(s[1].slice(midpoint,stop),s[2].slice(midpoint,stop));
 const afterFinal=frames48(2220);
 assert.deepEqual(s[0].slice(afterFinal),s[1].slice(afterFinal));
 assert.deepEqual(s[0].slice(afterFinal),s[2].slice(afterFinal));
 assert.deepEqual(renderPcm(p,48000,'soprano'),renderPcm(r,48000,'soprano'));
 assert.notDeepEqual(renderPcm(p,48000,'bass'),renderPcm(r,48000,'bass'));
 const whole=renderPcm(p),voices=VOICES.map(v=>renderPcm(p,48000,v));
 let peak=0,residual=0;
 for(let i=0;i<whole.length;i++){
  peak=Math.max(peak,Math.abs(whole[i]));
  residual=Math.max(residual,Math.abs(whole[i]-voices.reduce((sum,x)=>sum+x[i],0)));
 }
 assert.ok(peak>.10&&peak<.65);
 assert.ok(residual<=5.5e-8,`difference ${residual}`);
 assert.equal(whole[0],0);assert.equal(whole.at(-1),0);
});

test('plans and grading are immutable, and authoring inputs cannot change a completed plan retroactively',()=>{
 const input={...guide},p=makePlan('guide',input),result=grade('guide',input);
 input.path='held';
 assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.events)&&Object.isFrozen(p.events[0]));
 assert.ok(Object.isFrozen(p.stages)&&Object.isFrozen(p.stages[0].notes)&&Object.isFrozen(p.stages[0].notes[0]));
 assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.axes)&&Object.isFrozen(result.feedback));
 assert.equal(p.stages[2].notes[3].note,'B4');
 assert.notEqual(makePlan('guide',input).stages[2].notes[3].note,'B4');
 assert.throws(()=>renderPcm(p,100),RangeError);
 assert.throws(()=>renderPcm(p,48000,'fabricated-voice'),RangeError);
 assert.throws(()=>renderPcm({...p,durationMs:100000}),TypeError);
});
