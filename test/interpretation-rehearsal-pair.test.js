import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,recordAudition,update} from '../src/interpretation-rehearsal-pair-model.js';

const rooms=['dry','hall'],scopes=['full','control'];
const data={
 guide:{
  duration:2740,meter:'4/4',track:[60,64,67,62,65,69,64],written:[0,440,880,880,1320,1760,2200],
  focus:['n3','n4','n5'],roles:['lower','upper'],direction:'louder',quiet:[1640,1760],copies:[[65,.32],[190,.16]],
  good:[[25,70,250],[45,70,110]],alternate:[[45,80,290],[65,80,130]],controlStart:1320,controlDur:320,
  lastDry:1570,lastHall:1620,foil:210,foilLast:1720,
 },
 transfer:{
  duration:2430,meter:'3/4',track:[55,58,60,65,57,69,55],written:[0,500,1000,1000,1200,1500,1950],
  focus:['x2','x4','x5'],roles:['upper','lower'],direction:'softer',quiet:[1410,1500],copies:[[48,.30],[125,.18]],
  good:[[-25,60,165],[-45,60,75]],alternate:[[-45,50,190],[-65,50,85]],controlStart:1200,controlDur:210,
  lastDry:1365,lastHall:1400,foil:190,foilLast:1515,
 },
};
const add=(id,draft,station,kind,note,value)=>update(id,draft,{station,kind,note,value});
function reason(q,station){return station==='dry'?{
 note:q.focus[1],part:q.roles[0],window:'exchange',direction:q.direction,
 }:{note:q.focus[2],part:q.roles[1],window:'pause',direction:'clears-reflection'};}
function build(id,alternate=false){
 const q=data[id];let d=emptyDraft(id);
 for(const [i,station] of rooms.entries()){
  const values=(alternate?q.alternate:q.good)[i];
  for(const [j,kind] of ['timing','accent','gate'].entries())d=add(id,d,station,kind,q.focus[j],values[j]);
  d=add(id,d,station,'rationale',null,reason(q,station));
 }
 return d;
}
function proofs(id,d){
 return Object.fromEntries(rooms.map(station=>[station,Object.fromEntries(scopes.map(scope=>[
  scope,recordAudition(auditionPlan(id,station,d,{scope}),true),
 ]))]));
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+' != '+b);
const exact=(id,u,r,scope='full')=>auditionPlan(id,r,u,{scope});
const detail=(id,d,p,r)=>grade(id,d,p).stations.find(x=>x.id===r);

test('original scores and moved interpretation notes preserve written MIDI, part, count and future anchor across two tickets',()=>{
 for(const [id,q] of Object.entries(data)){
  const s=getStudy(id),d=build(id);
  assert.equal(s.meter,q.meter);assert.equal(s.durationMs,q.duration);
  assert.deepEqual(s.notes.map(n=>n.midi),q.track);assert.deepEqual(s.notes.map(n=>n.atMs),q.written);
  assert.equal(s.artisticMeritAssessed,false);
  assert.equal(!!s.guideBands,id==='guide');
  for(const [i,r] of rooms.entries()){
   const p=exact(id,d,r);
   assert.deepEqual(p.notes.map(n=>[n.id,n.part,n.midi]),s.notes.map(n=>[n.id,n.part,n.midi]));
   assert.equal(p.notes.length,7);assert.equal(p.metrics.firstAtMs,0);assert.equal(p.metrics.downbeatMs,q.quiet[1]);
   assert.equal(p.metrics.timing.deltaMs,q.good[i][0]);assert.equal(p.metrics.accent.level,q.good[i][1]);
   assert.equal(p.notes.find(n=>n.id===q.focus[2]).durationMs,q.good[i][2]);
  }
 }
});

test('full hall has exact direct signal plus two timed gain copies for each same pitched note; dry and direct are truly separate',()=>{
 for(const [id,q] of Object.entries(data)){
  const d=build(id),hall=exact(id,d,'hall'),direct=exact(id,d,'hall','direct'),dry=exact(id,d,'dry');
  assert.equal(dry.events.length,7);assert.equal(direct.events.length,7);assert.equal(hall.events.length,21);
  for(const n of hall.notes){
   const events=hall.events.filter(e=>e.noteId===n.id).sort((a,b)=>a.atMs-b.atMs),[first,...echoes]=events;
   assert.deepEqual(events.map(e=>[e.noteId,e.part,e.midi,e.durationMs]),Array(3).fill([n.id,n.part,n.midi,n.durationMs]));
   assert.deepEqual([first.atMs,first.voice,first.delayMs,first.reflector],[n.atMs,'direct',0,null]);
   close(first.gain,n.level/500);
   for(const [i,e] of echoes.entries()){
    const [delay,gain]=q.copies[i];
    assert.deepEqual([e.atMs,e.voice,e.delayMs,e.reflector],[n.atMs+delay,'reflection',delay,i?'long':'short']);
    close(e.gain,first.gain*gain);
   }
  }
  assert.deepEqual(hall.events.filter(e=>e.voice==='direct'),direct.events);
  assert.equal(hall.metrics.pause.directGateEndMs,direct.metrics.pause.directGateEndMs);
 }
});

test('each same-station targeted control restores exactly its named level or held note length, not another parameter',()=>{
 for(const [id,q] of Object.entries(data)){
  const d=build(id),s=getStudy(id);
  const dry=exact(id,d,'dry'),dryControl=exact(id,d,'dry','control');
  const hall=exact(id,d,'hall'),hallControl=exact(id,d,'hall','control');
  const dryDiff=dry.notes.filter((n,i)=>JSON.stringify(n)!==JSON.stringify(dryControl.notes[i]));
  assert.deepEqual(dryDiff.map(n=>n.id),[q.focus[1]]);
  const target=s.notes.find(n=>n.id===q.focus[1]);
  assert.deepEqual(dryControl.notes.find(n=>n.id===target.id),{...dryDiff[0],level:target.level});
  assert.equal(dryControl.metrics.accent.compareLevel,dry.metrics.accent.compareLevel);
  const hallDiff=hall.notes.filter((n,i)=>JSON.stringify(n)!==JSON.stringify(hallControl.notes[i]));
  assert.deepEqual(hallDiff.map(n=>n.id),[q.focus[2]]);
  assert.equal(hallControl.notes.find(n=>n.id===q.focus[2]).durationMs,q.controlDur);
  assert.equal(hallControl.metrics.pause.directGateEndMs,q.quiet[0]);
  assert.equal(hallControl.metrics.pause.dryClear,true);
  assert.deepEqual(hallControl.metrics.pause.occupied.map(p=>[p.noteId,p.voice,p.reflector]),[
   [q.focus[2],'reflection','short'],[q.focus[2],'reflection','long'],
  ]);
  assert.equal(hall.metrics.pause.reflectedGateEndMs,q.lastHall);
  assert.equal(dry.metrics.pause.directGateEndMs,q.lastDry);
 }
});

test('two different authored realizations per ticket pass only the explicitly completed control and full per station',()=>{
 for(const [id,q] of Object.entries(data)){
  const a=build(id),b=build(id,true);
  assert.equal(grade(id,a).pass,false);
  assert.equal(grade(id,b,proofs(id,b)).pass,true);
  assert.equal(grade(id,a,proofs(id,a)).pass,true);
  assert.equal(exact(id,b,'hall').metrics.pause.reflectedGateEndMs,q.quiet[0]); // exactly half-open.
  const partial=proofs(id,a);partial.hall.control=null;
  const g=grade(id,a,partial);
  assert.equal(g.stations[0].pass,true);assert.equal(g.stations[1].comparisonPass,true);
  assert.equal(g.stations[1].fullHeard,true);assert.equal(g.stations[1].controlHeard,false);
  assert.equal(g.pass,false);
 }
});

test('unchanged outer duration and plausible sound do not justify mislocated timing edit or wrong-voice accent',()=>{
 const q=data.guide,d=build('guide');
 const wrongTime=add('guide',d,'dry','timing','n2',25),a=exact('guide',wrongTime,'dry');
 assert.equal(a.durationMs,q.duration);assert.equal(a.metrics.downbeatMs,q.quiet[1]);
 assert.equal(a.notes.find(n=>n.id==='n2').atMs,465);
 assert.equal(a.notes.find(n=>n.id==='n3').atMs,880);
 const notTarget=detail('guide',wrongTime,proofs('guide',wrongTime),'dry');
 assert.equal(notTarget.timingPass,false);assert.equal(notTarget.accentPass,true);assert.equal(notTarget.rationalePass,true);
 const wrongVoice=add('guide',d,'dry','accent','n3',40),b=exact('guide',wrongVoice,'dry');
 assert.equal(b.metrics.accent.deltaLevel,10);
 const notVoice=detail('guide',wrongVoice,proofs('guide',wrongVoice),'dry');
 assert.equal(notVoice.accentPass,false);assert.equal(notVoice.comparisonPass,false);assert.equal(notVoice.rationalePass,false);
});

test('a dry gap can be filled by actual reflected samples, even from a different scored note',()=>{
 for(const [id,q] of Object.entries(data)){
  const bad=add(id,build(id),'hall','gate',q.focus[2],q.foil);
  const direct=exact(id,bad,'hall','direct'),wet=exact(id,bad,'hall'),g=detail(id,bad,proofs(id,bad),'hall');
  assert.equal(direct.metrics.pause.soundedClear,true);
  assert.equal(wet.metrics.pause.dryClear,true);assert.equal(wet.metrics.pause.soundedClear,false);
  assert.equal(wet.metrics.pause.reflectedGateEndMs,q.foilLast);
  assert.ok(wet.metrics.pause.occupied.every(p=>p.noteId===q.focus[2]&&p.voice==='reflection'));
  assert.equal(g.pausePass,false);assert.equal(g.rationalePass,false);
 }
 const bad=add('transfer',build('transfer'),'hall','timing','x3',85),p=exact('transfer',bad,'hall'),
  g=detail('transfer',bad,proofs('transfer',bad),'hall');
 assert.equal(g.gatePass,true);assert.equal(p.metrics.pause.reflectedGateEndMs,1400);
 assert.ok(p.metrics.pause.occupied.some(e=>e.noteId==='x3'&&e.voice==='reflection'));
 assert.equal(g.pausePass,false);assert.equal(g.rationalePass,false);
});

test('counterfactual rationale is venue-, note-, part-, window-, and direction-specific without discarding a current performance',()=>{
 for(const [id,q] of Object.entries(data)){
  const d=build(id),p=proofs(id,d);
  for(const bad of [reason(q,'dry'),{...reason(q,'hall'),note:q.focus[1]},
   {...reason(q,'hall'),part:q.roles[0]},{...reason(q,'hall'),window:'exchange'},{...reason(q,'hall'),direction:'louder'}]){
   const wrong=add(id,d,'hall','rationale',null,bad),g=detail(id,wrong,p,'hall');
   assert.equal(g.heardPass,true);assert.equal(g.comparisonPass,true);assert.equal(g.rationalePass,false);
  }
  const edit=add(id,d,'dry','rationale',null,null);
  assert.equal(detail(id,edit,p,'dry').heardPass,true);
  assert.equal(grade(id,add(id,edit,'dry','rationale',null,reason(q,'dry')),p).pass,true);
 }
});

test('records accept only an actual branded finished full and causal control, never direct/fixed/incomplete, wrong room or forged structures',()=>{
 const id='guide',d=build(id),p=proofs(id,d),q=data[id];
 assert.equal(recordAudition(exact(id,d,'hall'),false),null);
 assert.equal(recordAudition(exact(id,d,'hall'),1),null);
 assert.equal(recordAudition(exact(id,d,'hall','direct'),true),null);
 assert.equal(recordAudition(exact(id,d,'hall','fixed'),true),null);
 assert.equal(recordAudition(exact(id,emptyDraft(id),'hall'),true),null);
 assert.equal(recordAudition(structuredClone(exact(id,d,'hall')),true),null);
 assert.equal(grade(id,d,{dry:p.hall,hall:p.dry}).pass,false);
 assert.equal(grade(id,d,{dry:{full:p.dry.control,control:p.dry.full},hall:p.hall}).pass,false);
 assert.equal(grade(id,d,proofs('transfer',build('transfer'))).pass,false);
 assert.equal(grade(id,d,{dry:{full:{},control:{}},hall:p.hall}).pass,false);
 assert.equal(grade(id,structuredClone(d),p).pass,false);
 assert.equal(add(id,d,'dry','timing','n1',25).stations[0].timing.note,q.focus[0]);
 assert.equal(add(id,d,'dry','timing','n6',25).stations[0].timing.note,q.focus[0]);
});

test('effective audio change, change back, and stale in-flight completion invalidate only its room revision',()=>{
 const id='guide',d=build(id),p=proofs(id,d);
 const inFlight=exact(id,d,'dry','control'),noOp=add(id,d,'dry','timing','n3',25),invalid=add(id,d,'dry','gate','n5',199);
 assert.equal(grade(id,noOp,p).pass,true);assert.equal(grade(id,invalid,p).pass,true);
 const newDraft=add(id,d,'dry','timing','n3',45),again=add(id,newDraft,'dry','timing','n3',25);
 assert.deepEqual(again,d);assert.equal(grade(id,newDraft,p).stations[1].pass,true);
 assert.equal(grade(id,again,p).stations[0].heardPass,false);
 const fresh=proofs(id,again);
 fresh.dry.control=recordAudition(inFlight,true);
 assert.equal(grade(id,again,fresh).stations[0].fullHeard,true);
 assert.equal(grade(id,again,fresh).stations[0].controlHeard,false);
 assert.equal(grade(id,again,proofs(id,again)).pass,true);
 const cleared=add(id,again,'dry','timing',null,null);
 assert.equal(grade(id,cleared).complete,false);
});

test('stored planning snapshots are detached and exact without retaining hidden transfer thresholds or a merit score',()=>{
 const id='transfer',d=build(id),p=exact(id,d,'hall'),s=getStudy(id);
 s.anchors.downbeatMs=1;s.notes[0].midi=0;s.stations[1].reflections[0].factor=.99;
 assert.equal(getStudy(id).anchors.downbeatMs,1500);
 assert.equal(getStudy(id).notes[0].midi,55);
 assert.equal(getStudy(id).stations[1].reflections[0].factor,.30);
 assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.events[0])&&Object.isFrozen(p.metrics.pause.occupied));
 assert.equal(getStudy(id).guideBands,null);
 assert.equal(Object.hasOwn(grade(id,d,proofs(id,d)),'qualityScore'),false);
});
