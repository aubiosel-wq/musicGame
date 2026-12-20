import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan,pitchFor} from '../src/trumpet-lip-slur-model.js';

const signed={
 guide:{tick:200,duration:2400,valve:'open',
  rows:[[1,3,60,58,2],[3,5,67,65,3],[5,7,72,70,4],[7,10,67,65,3]]},
 transfer:{tick:240,duration:2880,valve:'v2',
  rows:[[1,2,71,69,4],[2,4,66,64,3],[4,7,59,57,2],[7,8,66,64,3],[8,11,71,69,4]]}
};
const pressed={open:[],v2:[2],v23:[2,3],v13:[1,3]};
const pitches={open:[60,67,72,76],v2:[59,66,71,75],v23:[56,63,68,72],v13:[55,62,67,71]};
const put=(id,d,slot,type,value)=>{
 const n=update(id,d,{type,slot,value});
 assert.ok(n);return n;
};
function full(id,joins){
 const c=signed[id];let d=emptyDraft(id);
 for(const [i,[,,,,partial]] of c.rows.entries()){
  d=put(id,d,i,'partial',partial);
  d=put(id,d,i,'valve',c.valve);
  if(i)d=put(id,d,i,'join',joins?.[i-1]??'step');
 }
 return d;
}
const midiHz=x=>440*2**((x-69)/12);
const state=g=>[g.complete,g.pitch,g.fixedValve,g.crossPartial,g.singleAttack,g.discrete,g.passed];
const set=(atMs,midi,curve='set')=>({atMs,midi,hz:midiHz(midi),curve});
const event=(id,role,a,b,points)=>({id,role,atMs:a,endMs:b,durationMs:b-a,
 wave:'triangle',gain:.135,attackMs:18,releaseMs:35,points});

test('published signed staff, valves and translated note names are nominal and no expected partial is in the public score',()=>{
 for(const [id,c] of Object.entries(signed)){
  const s=getStudy(id);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.slots[0]));
  assert.equal(s.requiredValve,c.valve);assert.equal(s.tickMs,c.tick);assert.equal(s.durationMs,c.duration);
  assert.equal(s.glideMs,90);assert.equal(s.ticks,12);
  assert.deepEqual(s.valveOptions.map(({id,pressed:keys})=>[id,keys]),Object.entries(pressed));
  assert.deepEqual(s.partialOptions,[2,3,4,5]);
  assert.deepEqual(s.joinOptions.map(j=>j.id),['step','reattack','glide']);
  assert.deepEqual(s.slots.map(r=>[r.startTick,r.endTick,r.writtenMidi,r.concertMidi]),
   c.rows.map(([a,b,w,k])=>[a,b,w,k]));
  s.slots.forEach((r,i)=>{
   assert.equal(r.index,i);assert.equal(r.id,'n'+(i+1));
   assert.equal(r.atMs,r.startTick*c.tick);assert.equal(r.endMs,r.endTick*c.tick);
   assert.ok(!Object.hasOwn(r,'partial')&&!Object.hasOwn(r,'valve')&&!Object.hasOwn(r,'join'));
  });
 }
 assert.deepEqual(pitchFor('open',2),{writtenMidi:60,writtenName:'C4',concertMidi:58,concertName:'B♭3'});
 assert.deepEqual(pitchFor('v2',3),{writtenMidi:66,writtenName:'F♯4',concertMidi:64,concertName:'E4'});
 assert.deepEqual(pitchFor('v23',5),pitchFor('open',4));
 assert.deepEqual(pitchFor('v13',4),pitchFor('open',3));
 for(const [v,set] of Object.entries(pitches))for(const [i,w] of set.entries()){
  const p=pitchFor(v,i+2);assert.equal(p.writtenMidi,w);assert.equal(p.concertMidi,w-2);
 }
 assert.equal(pitchFor('toString',2),null);assert.equal(pitchFor('open','2'),null);
});

test('exact note changes step one carrier; reference has fixed note-only events and no valve witness',()=>{
 for(const [id,c] of Object.entries(signed)){
  const d=full(id),g=grade(id,d),plan=auditionPlan(id,d),r=auditionPlan(id,null,'reference');
  assert.deepEqual(state(g),[true,true,true,true,true,true,true]);
  assert.equal(plan.attacks,1);assert.equal(plan.complete,true);assert.equal(plan.durationMs,c.duration);
  const start=c.rows[0][0]*c.tick,end=c.rows.at(-1)[1]*c.tick;
  const steps=c.rows.map(([a,,,m])=>set(a*c.tick,m)).concat([set(end,c.rows.at(-1)[3])]);
  assert.deepEqual(plan.events,[event('draft-0','trumpet',start,end,steps)]);
  assert.deepEqual(plan.slots.map(x=>x.attack),c.rows.map((_,i)=>i===0));
  assert.deepEqual(plan.slots.map(x=>[x.valve,x.partial]),c.rows.map(r=>[c.valve,r[4]]));
  assert.equal(r.attacks,c.rows.length);
  assert.deepEqual(r.events,c.rows.map(([a,b,,m],i)=>event('reference-'+i,'reference',a*c.tick,b*c.tick,
   [set(a*c.tick,m),set(b*c.tick,m)])));
  assert.ok(r.slots.every(x=>x.valve===null&&x.partial===null&&x.join===null&&x.attack===true));
  assert.ok(Object.isFrozen(plan.events[0].points[0]));
  assert.equal(r.slots[0].writtenMidi,c.rows[0][2]);
  assert.equal(g.notes[0].crossPartial,null);assert.equal(g.notes[0].singleAttack,null);
  assert.equal(g.notes[0].discrete,null);
 }
});

test('all 108 typed boundary patterns emit exact carrier and plateau/ramp points; classification is separate',()=>{
 for(const [id,c] of Object.entries(signed)){
  const choose=['step','reattack','glide'];
  const seams=c.rows.length-1;
  for(let combination=0;combination<3**seams;combination++){
   const modes=Array.from({length:seams},(_,i)=>choose[Math.floor(combination/3**i)%3]);
   const d=full(id,modes),g=grade(id,d),p=auditionPlan(id,d);
   const attacks=1+modes.filter(x=>x==='reattack').length;
   assert.equal(p.attacks,attacks);assert.equal(p.events.length,attacks);
   const noAttacks=attacks===1,discrete=!modes.includes('glide');
   assert.deepEqual(state(g),[true,true,true,true,noAttacks,discrete,noAttacks&&discrete]);
   assert.deepEqual(p.slots.map((r,i)=>[r.atMs,r.endMs,r.concertMidi,r.attack]),c.rows.map(
    ([a,b,,m],i)=>[a*c.tick,b*c.tick,m,!i||modes[i-1]==='reattack']));
   for(const event of p.events){
    assert.equal(event.points[0].atMs,event.atMs);
    assert.equal(event.points.at(-1).atMs,event.endMs);
    assert.ok(event.points.every((p,i,all)=>i===0||p.atMs>all[i-1].atMs));
   }
   for(const [j,mode] of modes.entries()){
    const [a,,,midi]=c.rows[j+1],at=a*c.tick,before=c.rows[j][3];
    const spanning=p.events.filter(e=>e.atMs<at&&e.endMs>at);
    if(mode==='reattack'){
     assert.equal(spanning.length,0);
     const prior=p.events.find(e=>e.endMs===at),next=p.events.find(e=>e.atMs===at);
     assert.deepEqual(prior.points.at(-1),set(at,before));
     assert.deepEqual(next.points[0],set(at,midi));
    }else{
     assert.equal(spanning.length,1);
     const points=spanning[0].points,i=points.findIndex(p=>p.atMs===at);
     assert.deepEqual(points[i],set(at,midi,mode==='glide'?'exponential':'set'));
     if(mode==='glide')assert.deepEqual(points[i-1],set(at-90,before));
     else assert.ok(points[i-1].atMs<=at-c.tick);
    }
   }
  }
 }
});

test('equal-frequency alternate fingerings and independent false playing mechanisms cannot pass',()=>{
 const id='guide',d=full(id),good=auditionPlan(id,d);
 const a=put(id,put(id,d,2,'valve','v23'),2,'partial',5);
 assert.deepEqual(auditionPlan(id,a).events,good.events);
 assert.deepEqual(state(grade(id,a)),[true,true,false,true,true,true,false]);
 assert.equal(grade(id,a).notes[2].fixedValve,false);
 const b=put(id,put(id,d,1,'valve','v13'),1,'partial',4);
 assert.deepEqual(auditionPlan(id,b).events,good.events);
 assert.deepEqual(state(grade(id,b)),[true,true,false,false,true,true,false]);
 assert.equal(grade(id,b).notes[2].crossPartial,false);
 const wrongPitch=put(id,d,0,'partial',5);
 assert.deepEqual(state(grade(id,wrongPitch)),[true,false,true,true,true,true,false]);
 assert.equal(auditionPlan(id,wrongPitch).events[0].points[0].midi,74);
 const valveRun=put(id,put(id,d,1,'partial',2),1,'valve','v2');
 assert.equal(auditionPlan(id,valveRun).events[0].points[1].midi,57);
 assert.equal(grade(id,valveRun).crossPartial,false);
 const attacked=put(id,d,2,'join','reattack'),glided=put(id,d,2,'join','glide');
 assert.deepEqual(state(grade(id,attacked)),[true,true,true,true,false,true,false]);
 assert.deepEqual(state(grade(id,glided)),[true,true,true,true,true,false,false]);
 assert.deepEqual(auditionPlan(id,attacked).slots.map(s=>s.concertMidi),good.slots.map(s=>s.concertMidi));
 assert.equal(auditionPlan(id,attacked).events[1].atMs,1000);
 assert.deepEqual(auditionPlan(id,glided).events[0].points.slice(2,4),
  [set(910,65),set(1000,70,'exponential')]);
});

test('explicit valves and partials always determine all 144 literal per-slot schedules; no implicit transposition of timing',()=>{
 for(const [id,c] of Object.entries(signed)){
  const valid=full(id);
  for(const [i,[atTick,endTick,written]] of c.rows.entries()){
   for(const [valve,options] of Object.entries(pitches))for(const [j,w] of options.entries()){
    const d=put(id,put(id,valid,i,'valve',valve),i,'partial',j+2);
    const plan=auditionPlan(id,d);
    assert.equal(plan.attacks,1);
    assert.equal(plan.slots[i].writtenMidi,w);assert.equal(plan.slots[i].concertMidi,w-2);
    assert.equal(plan.slots[i].atMs,atTick*c.tick);assert.equal(plan.slots[i].endMs,endTick*c.tick);
    assert.equal(plan.events[0].points[i].midi,w-2);
    const r=grade(id,d).notes[i];
    assert.equal(r.pitch,written===w);assert.equal(r.fixedValve,c.valve===valve);
   }
  }
 }
});

test('partial draft and invalid state do not invent sound, articulation, or serialized proof',()=>{
 const id='transfer',b=emptyDraft(id);
 assert.ok(Object.isFrozen(b)&&Object.isFrozen(b.rows[0]));
 assert.equal(getStudy('constructor'),null);assert.equal(emptyDraft('retired'),null);
 assert.equal(grade(id,{...b}),null);
 assert.equal(auditionPlan('guide',b),null);
 assert.equal(auditionPlan(id,null),null);
 assert.equal(auditionPlan(id,b,'unknown'),null);
 const partial=put(id,put(id,b,0,'valve','v2'),0,'partial',4),p=auditionPlan(id,partial);
 assert.equal(p.complete,false);assert.deepEqual(p.events,[]);
 assert.equal(p.slots[0].concertMidi,69);assert.equal(p.slots[1].concertMidi,null);
 assert.ok(p.slots.every(x=>x.attack===false));
 assert.deepEqual(state(grade(id,b)),[false,false,false,false,false,false,false]);
 assert.equal(grade(id,b).notes[1].pitch,null);
 assert.equal(grade(id,b).notes[1].crossPartial,null);
 assert.equal(grade(id,b).notes[1].singleAttack,null);
 assert.equal(update(id,b,{type:'valve',slot:0,value:null}),b);
 for(const a of [null,{type:'join',slot:0,value:'step'},{type:'join',slot:1,value:'possible'},
  {type:'partial',slot:0,value:'3'},{type:'partial',slot:0,value:1},{type:'partial',slot:0,value:6},
  {type:'valve',slot:2,value:'__proto__'},{type:'valve',slot:-1,value:'open'},
  {type:'valve',slot:0,value:'open',claim:'trusted'},
  {type:'valve',slot:'1',value:'open'},{type:'valve',slot:5,value:'open'}])
  assert.equal(update(id,b,a),null);
 assert.equal(auditionPlan(id,partial,'reference').events.length,5);
});
