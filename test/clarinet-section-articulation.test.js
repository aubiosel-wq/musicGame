import test from 'node:test';
import assert from 'node:assert/strict';
import {TICK_MS, getStudy, emptyDraft, update, grade, auditionPlan} from '../src/clarinet-section-articulation-model.js';

const row=(anchor,headGate,runGate,shift=0)=>({anchor,headGate,runGate,shift});
const guide=[row('flute',2,3),row('principal',6,2)];
const transfer=[row('principal',4,1),row('flute',6,3)];
const origins=[0,8,12,16,20,24,32,36,40,44];
const fixed={
  guide:{
    flute:[[75,75,75,75,75,76,79,80,79,78],[2,3,3,3,3,2,3,3,3,3],[.16,.062]],
    principal:[[64,67,68,67,66,65,67,65,63,62],[6,2,2,2,2,6,2,2,2,2],[.062,.16]],
  },
  transfer:{
    flute:[[76,79,80,79,78,77,77,79,77,75],[6,2,2,2,2,6,3,3,3,3],[.105,.086]],
    principal:[[69,67,69,70,67,64,67,68,67,66],[4,1,1,1,1,2,3,3,3,3],[.105,.17]],
  },
};
const allowed=[
  {id:'guide',pair:guide,head:[[1,3],[5,7]],self:[63,63,63,63,63,65,67,65,63,62],ends:[2,11,15,19,23,30,34,38,42,46]},
  {id:'transfer',pair:transfer,head:[[3,5],[5,7]],self:[69,67,69,70,67,65,65,67,65,63],ends:[4,9,13,17,21,30,35,39,43,47]},
];

test('public score does not declare the leading seat; incomplete drafts schedule no ghost notes',()=>{
  for(const {id,self} of allowed){
    const s=getStudy(id), blank=emptyDraft(id);
    assert.deepEqual(Object.keys(s).sort(),['barTicks','durationMs','id','meter','scopes','startTicks','tickMs','title','written']);
    assert.deepEqual([s.meter,s.tickMs,s.barTicks,s.durationMs],['3/8',31.25,24,1500]);
    assert.deepEqual(s.written.flat().map(n=>n-2),self);
    assert.equal(auditionPlan(id,blank,'self').events.length,0);
    assert.equal(auditionPlan(id,blank,'all').events.length,20);
    assert.equal(grade(id,blank).passed,false);
  }
  assert.equal(getStudy('__proto__'),null);
  assert.equal(emptyDraft('whole-orchestra'),null);
  const draft=emptyDraft('guide');
  const edited=update('guide',draft,{bar:0,field:'headGate',value:3});
  assert.equal(draft[0].headGate,null);
  assert.deepEqual(auditionPlan('guide',edited,'self').events.map(e=>e.startTick),[0]);
  assert.equal(auditionPlan('guide',edited,'unknown'),null);
  assert.equal(update('guide',draft,{bar:0,field:'shift',value:2}),null);
  assert.equal(update('guide',draft,{bar:0,field:'headGate',value:3,data:'unexpected'}),null);
  assert.equal(grade('guide',new Array(2)),null);
  assert.equal(grade('guide',[{...guide[0],passed:true},guide[1]]),null);
  assert.equal(grade('guide',Object.assign(guide.slice(),{receipt:true})),null);
});

test('independent exhaustive oracle: exactly nine solutions per excerpt',()=>{
  const domain=[];
  for(const anchor of ['flute','principal'])for(let h=1;h<=7;h++)
    for(let g=1;g<=3;g++)for(let tick=-1;tick<=1;tick++)domain.push(row(anchor,h,g,tick));
  for(const {id,pair,head} of allowed){
    let count=0;
    const correct=(r,i)=>r.anchor===pair[i].anchor && r.headGate>=head[i][0] && r.headGate<=head[i][1] &&
      r.runGate===pair[i].runGate && r.shift===0;
    for(const a of domain)for(const b of domain){
      const observed=grade(id,[a,b]);
      assert.equal(observed.rows[0].passed,correct(a,0));
      assert.equal(observed.rows[1].passed,correct(b,1));
      assert.equal(observed.passed,correct(a,0)&&correct(b,1));
      if(observed.passed)count++;
    }
    assert.equal(domain.length**2,15876);
    assert.equal(count,9);
  }
});

test('actual reference contours and cutoffs by seat, common transport, exact source decomposition',()=>{
  for(const {id,pair,self,ends} of allowed){
    const full=auditionPlan(id,pair);
    const child=auditionPlan(id,pair,'self');
    assert.equal(full.durationMs,1500);
    assert.equal(full.events.length,30);
    assert.deepEqual(full.events.filter(n=>n.role==='self'),child.events);
    assert.deepEqual(full.events.filter(n=>n.role!=='self'),auditionPlan(id,pair,'guides').events);
    assert.deepEqual(child.events.map(n=>n.midi),self);
    assert.deepEqual(child.events.map(n=>n.startTick),origins);
    assert.deepEqual(child.events.map(n=>n.endTick),ends);
    assert.ok(child.events.every((event,i)=>i===0||child.events[i-1].endTick<=event.startTick));
    if(id==='transfer'){
      assert.ok(Math.abs(child.events[0].hz-440)<1e-9);
      assert.ok(Math.abs(child.events[3].hz-466.1637615180899)<1e-9);
    }
    for(const role of ['flute','principal']){
      const solo=auditionPlan(id,pair,role);
      const [midi,gates,gains]=fixed[id][role];
      assert.deepEqual(full.events.filter(n=>n.role===role),solo.events);
      assert.equal(solo.durationMs,full.durationMs);
      assert.deepEqual(solo.events.map(n=>n.midi),midi);
      assert.deepEqual(solo.events.map(n=>n.startTick),origins);
      assert.deepEqual(solo.events.map(n=>n.endTick-n.startTick),gates);
      assert.deepEqual(solo.events.map(n=>n.gain),gains.flatMap(g=>Array(5).fill(g)));
      assert.deepEqual(auditionPlan(id,emptyDraft(id),role),solo);
      const contour=list=>list.slice(1).map((n,i)=>n-list[i]);
      for(let bar=0;bar<2;bar++){
        const start=5*bar;
        const match=JSON.stringify(contour(midi.slice(start,start+5)))===
          JSON.stringify(contour(self.slice(start,start+5)));
        assert.equal(match,pair[bar].anchor===role);
      }
    }
  }
  assert.equal(TICK_MS,31.25);
});

function offline(p){
  // Independent deterministic mono proxy. This is not a browser/acoustic recording.
  const signal=new Float32Array(Math.round(48*p.durationMs));
  for(const e of p.events){
    const a=Math.round(e.startMs*48), b=Math.round(e.endMs*48);
    for(let i=a;i<b;i++){
      const x=i-a, y=b-i;
      const sine=Math.sin(2*Math.PI*e.hz*x/48000);
      const carrier=e.wave==='triangle' ? 2*Math.asin(sine)/Math.PI : sine;
      const envelope=Math.min(1,x/192,y/288); // 4 ms rise/6 ms fall, inside the declared gate.
      signal[i]+=e.gain*carrier*envelope;
    }
  }
  return signal;
}
function rms(signal,a,b){
  let energy=0;
  for(let i=48*a;i<48*b;i++)energy+=signal[i]**2;
  return Math.sqrt(energy/(48*(b-a)));
}

test('wrong named reference gives identical PCM but fails only the anchor axis',()=>{
  const foil=[row('principal',2,3),guide[1]];
  const good=auditionPlan('guide',guide), bad=auditionPlan('guide',foil);
  assert.deepEqual(good.events,bad.events);
  assert.deepEqual(offline(good),offline(bad));
  assert.deepEqual(grade('guide',foil).rows[0],{anchor:false,head:true,run:true,phase:true,complete:true,passed:false});
  const memorized=[row('principal',6,2),row('flute',2,3)];
  assert.deepEqual(grade('transfer',memorized).rows.map(r=>[r.anchor,r.head,r.run,r.phase]),
    [[true,false,false,true],[true,false,true,true]]);
});

test('correct lengths with an early start, and correct starts with equal-total wrong lengths, are audible independent foils',()=>{
  const started=auditionPlan('guide',guide,'self');
  const rush=[row('flute',2,3,-1),guide[1]];
  const wrongGates=[row('flute',6,2),guide[1]];
  const fast=auditionPlan('guide',rush,'self'), clipped=auditionPlan('guide',wrongGates,'self');
  const expected=offline(started), early=offline(fast), altered=offline(clipped);
  assert.deepEqual(fast.events.slice(0,5).map(n=>n.startTick),[0,7,11,15,19]);
  assert.deepEqual(fast.events.map(n=>n.durationMs),started.events.map(n=>n.durationMs));
  assert.deepEqual(grade('guide',rush).rows[0],{anchor:true,head:true,run:true,phase:false,complete:true,passed:false});
  assert.equal(rms(expected,230,240),0);
  assert.ok(rms(early,230,240)>.03);
  assert.deepEqual(clipped.events.map(n=>n.startTick),started.events.map(n=>n.startTick));
  const sumFirst=p=>p.events.filter(n=>n.bar===0).reduce((n,e)=>n+e.durationMs,0);
  assert.equal(sumFirst(clipped),sumFirst(started));
  assert.deepEqual(grade('guide',wrongGates).rows[0],{anchor:true,head:false,run:false,phase:true,complete:true,passed:false});
  assert.equal(rms(expected,80,90),0);
  assert.ok(rms(altered,80,90)>.03);
});

test('guided foreground changes seat; choosing the loudest source fails in the held-out take',()=>{
  for(const {id,pair} of allowed){
    const plans=Object.fromEntries(['flute','principal','guides','all','self'].map(scope=>[
      scope,offline(auditionPlan(id,pair,scope)),
    ]));
    for(const [bar,want] of pair.entries()){
      const alternate=want.anchor==='flute'?'principal':'flute';
      const t0=bar*750+20,t1=t0+24;
      if(id==='guide') assert.ok(rms(plans[want.anchor],t0,t1)>1.7*rms(plans[alternate],t0,t1));
      if(id==='transfer' && bar===0){
        const score=auditionPlan(id,pair,'guides').events;
        assert.deepEqual([...new Set(score.filter(n=>n.bar===0).map(n=>n.gain))],[.105]);
      }
      if(id==='transfer' && bar===1) assert.ok(rms(plans[alternate],t0,t1)>1.3*rms(plans[want.anchor],t0,t1));
    }
    for(let i=0;i<plans.all.length;i++){
      assert.ok(Math.abs(plans.guides[i]-plans.flute[i]-plans.principal[i])<4e-8);
      assert.ok(Math.abs(plans.all[i]-plans.guides[i]-plans.self[i])<4e-8);
    }
  }
});
