import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/trumpet-mute-prep-model.js';

const cases={
 guide:{tick:220,start:'straight',goal:'cup',midi:65,cueMidi:57,old:[1,5],next:[12,15],
  remove:2,insert:2,clock:[9,11],desk:'desk-b',pass:[[5,7],[5,8],[5,9],[6,8],[6,9],[7,9]],
  late:[8,10],tooLate:[8,11],early:[4,7]},
 transfer:{tick:270,start:'cup',goal:'straight',midi:67,cueMidi:62,old:[2,4],next:[11,14],
  remove:1,insert:3,clock:[9,10],desk:'desk-a',pass:[[4,5],[4,6],[5,6]],
  late:[7,8],tooLate:[7,9],early:[3,6]}
};
const waves={open:[8,4,2,1,1],straight:[5,6,5,-3,2],cup:[10,3,2,1,-1]};
const norms={open:Math.sqrt(86),straight:Math.sqrt(99),cup:Math.sqrt(115)};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12);
const hz=midi=>440*2**((midi-69)/12);
const make=(id,a,b,mute=cases[id].goal,cue=cases[id].desk)=>
 Object.entries({mute,removeTick:a,insertTick:b,cue})
 .reduce((d,[type,value])=>{const n=update(id,d,{type,value});assert.ok(n);return n;},emptyDraft(id));
const other=desk=>desk==='desk-a'?'desk-b':'desk-a';
const tone=(p,id)=>p.events.find(x=>x.id===id);

test('live notes and cue roles are fixed at signed case timings with B-flat written transposition',()=>{
 for(const [id,c] of Object.entries(cases)){
  const s=getStudy(id),d=emptyDraft(id),p=auditionPlan(id,d);
  assert.equal(s.durationMs,16*c.tick);assert.equal(s.readyCue.id,c.desk);
  assert.deepEqual([s.operations.removeTicks,s.operations.insertTicks],[c.remove,c.insert]);
  assert.deepEqual(s.cues.map(x=>x.tick),c.clock);
  assert.deepEqual(s.notes.map(x=>[x.atTick,x.endTick,x.midi,x.writtenMidi]),
   [c.old,c.next].map(([a,b])=>[a,b,c.midi,c.midi+2]));
  assert.equal(s.notes[1].writtenName,id==='guide'?'G4':'A4');
  assert.equal(s.notes[1].concertName,id==='guide'?'F4':'G4');
  assert.ok(Object.isFrozen(s.readyCue)&&Object.isFrozen(s.muteOptions[0]));
  assert.equal(p.events.filter(e=>e.role==='trumpet').length,2);
  assert.deepEqual(p.events.filter(e=>e.role==='ensemble'),auditionPlan(id,null,'ensemble').events);
  for(const [i,e] of p.events.filter(e=>e.role==='ensemble').entries())
   assert.deepEqual([e.desk,e.atTick,e.atMs,e.endMs,e.midi,e.hz,e.pan,e.wave,e.gain,e.attackMs,e.releaseMs],
    [['desk-a','desk-b'][i],c.clock[i],c.clock[i]*c.tick,c.clock[i]*c.tick+100,
     c.cueMidi,hz(c.cueMidi),[-.42,.42][i],'sine',.072,6,24]);
 }
});

test('3136 ordered or contrary writes match independently enumerated operation and cue policies',()=>{
 for(const [id,c] of Object.entries(cases)){
  const actual=[];
  for(let a=0;a<16;a++)for(const mute of ['open','straight','cup'])for(const desk of ['desk-a','desk-b']){
   const possible=Array.from({length:16},(_,i)=>i);
   if(mute==='open')possible.push(null);
   for(const b of possible){
    const d=make(id,a,b,mute,desk),g=grade(id,d);
    const removeEnds=a+c.remove,entry=c.next[0],cueAt=c.clock[c.desk==='desk-a'?0:1];
    const removed=a>=c.old[1]&&removeEnds<=entry;
    const canOrder=mute==='open'?b===null:b!==null&&removeEnds<=b;
    const inserted=mute!=='open'&&canOrder&&removed&&b+c.insert<=entry;
    const ready=mute==='open'?(removed&&b===null?removeEnds:null):inserted?b+c.insert:null;
    const actualMute=inserted?mute:removed?'open':c.start;
    const correct=mute===c.goal,claimed=desk===c.desk,appropriate=actualMute===c.goal;
    assert.deepEqual([g.complete,g.identity,g.ordered,g.rest,g.readyTick,g.readyByCue,g.cue,g.atEntry,g.actualMute],
     [mute==='open'?b===null:b!==null,correct,canOrder,ready!==null,ready,ready!==null&&ready<=cueAt,claimed,appropriate,actualMute]);
    const passed=canOrder&&correct&&claimed&&appropriate&&ready!==null&&ready<=cueAt;
    assert.equal(g.passed,passed);
    if(passed)actual.push([a,b]);
   }
  }
  assert.deepEqual(actual,c.pass);
 }
});

test('right timbre can sound identically after the true cue; wrong source can sound identical even when early',()=>{
 for(const [id,c] of Object.entries(cases)){
  const good=make(id,...c.pass[0]),late=make(id,...c.late),wrongDesk=make(id,...c.pass[0],c.goal,other(c.desk));
  const base=auditionPlan(id,good);
  assert.deepEqual(auditionPlan(id,late).events,base.events);
  assert.deepEqual(auditionPlan(id,wrongDesk).events,base.events);
  const z=grade(id,late),w=grade(id,wrongDesk);
  assert.equal(z.readyByCue,false);assert.equal(z.cue,true);assert.equal(z.atEntry,true);assert.equal(z.passed,false);
  assert.equal(w.readyByCue,true);assert.equal(w.cue,false);assert.equal(w.atEntry,true);assert.equal(w.passed,false);
  const wrongMute=make(id,...c.pass[0],c.start),otherPlan=auditionPlan(id,wrongMute);
  assert.equal(grade(id,wrongMute).readyByCue,true);assert.equal(grade(id,wrongMute).identity,false);
  assert.equal(otherPlan.entry.mute,c.start);
  assert.equal(tone(otherPlan,'reentry').atMs,tone(base,'reentry').atMs);
  assert.notDeepEqual(tone(otherPlan,'reentry').harmonics,tone(base,'reentry').harmonics);
 }
});

test('notes never follow failed movement; strict actual hand order and inclusive boundary are literal',()=>{
 for(const [id,c] of Object.entries(cases)){
  const forbidden=auditionPlan(id,make(id,...c.early)),late=auditionPlan(id,make(id,...c.tooLate));
  const overlap=make(id,c.old[1],c.old[1]),reversed=auditionPlan(id,overlap);
  assert.equal(grade(id,overlap).ordered,false);
  assert.equal(forbidden.entry.mute,c.start);assert.equal(late.entry.mute,'open');assert.equal(reversed.entry.mute,'open');
  for(const [p,flags] of [[forbidden,[false,false]],[late,[true,false]],[reversed,[true,false]]]){
   assert.deepEqual(p.actions.map(x=>x.applied),flags);
   assert.deepEqual(p.actions.map(x=>x.endTick-x.atTick),[c.remove,c.insert]);
   assert.deepEqual([tone(p,'outgoing').atMs,tone(p,'outgoing').endMs,tone(p,'reentry').atMs,tone(p,'reentry').endMs],
    [...c.old,...c.next].map(x=>x*c.tick));
  }
  const exact=c.pass.at(-1),p=auditionPlan(id,make(id,...exact));
  assert.equal(grade(id,make(id,...exact)).passed,true);
  assert.equal(p.readyTick,getStudy(id).readyCue.tick);
  const openOnly=auditionPlan(id,make(id,c.old[1],null,'open'));
  assert.equal(openOnly.entry.mute,'open');assert.equal(openOnly.actions.length,1);
 }
});

test('literal signed equal-energy spectrum at one pitch; reducing open gain never becomes a different mute',()=>{
 for(const [id,c] of Object.entries(cases)){
  const source=auditionPlan(id,null,'sample-open').events[0];
  for(const [mute,coeffs] of Object.entries(waves)){
   const [e]=auditionPlan(id,null,'sample-'+mute).events;
   assert.deepEqual([e.atMs,e.endMs,e.midi,e.hz,e.wave,e.attackMs,e.releaseMs,e.gain,e.mute],
    [c.next[0]*c.tick,c.next[1]*c.tick,c.midi,hz(c.midi),'periodic',24,50,.105,mute]);
   e.harmonics.forEach((x,i)=>close(x,coeffs[i]/norms[mute]));
   close(e.harmonics.reduce((sum,x)=>sum+x*x,0),1);
   assert.ok(Object.isFrozen(e.harmonics));
   if(mute!=='open')assert.notEqual(e.harmonics[1]/e.harmonics[0],source.harmonics[1]/source.harmonics[0]);
  }
  const [quiet]=auditionPlan(id,null,'sample-quiet-open').events;
  assert.deepEqual(quiet,{...source,gain:source.gain*.5});
  assert.equal(auditionPlan(id,null,'target').events.length,1);
  assert.equal(auditionPlan(id,null,'trumpet').events.length,2);
 }
});

test('invalid drafts and noncanonical scopes cannot fake a new score event or proof',()=>{
 const id='guide',d=emptyDraft(id);assert.ok(Object.isFrozen(d));
 assert.equal(getStudy('constructor'),null);assert.equal(emptyDraft('missing'),null);
 assert.equal(grade('transfer',d),null);assert.equal(grade(id,{...d}),null);
 assert.equal(auditionPlan(id,d,'sample-harmon'),null);
 assert.equal(grade(id,d).complete,false);
 assert.equal(update(id,d,{type:'mute',value:null}),d);
 for(const a of [null,{type:'mute',value:'harmon'},{type:'cue',value:'desk-c'},
  {type:'removeTick',value:-1},{type:'removeTick',value:'5'},{type:'insertTick',value:16},
  {type:'cue',value:'desk-b',proof:true},[1,2]])assert.equal(update(id,d,a),null);
 const p=auditionPlan(id,d);
 assert.equal(p.entry.mute,'straight');assert.deepEqual(p.actions,[]);
 assert.equal(p.events.length,4);
});
