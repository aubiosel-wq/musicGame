import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrial,getStudy,emptyDraft,update,grade,auditionPlan} from '../src/compound-tide-metric-contrast-model.js';

const names=['guide','transfer'];
const takes=['a','b'];
const six=[0,3,6,9], three=[0,2,4,6,8,10];
const all=Array.from({length:12},(_,i)=>i);
const lowModes=[six,three];
const which=(order,take)=>lowModes[take==='a'?order:1-order];
const play=(trial,take='a',scope='mix')=>auditionPlan(trial,{take,scope});
const eventTuple=e=>[e.tick,e.midi,e.startMs,e.endMs];
const spec={
  guide:[[0,67,0,465],[2,69,500,715],[3,71,750,1215],[5,74,1250,1465],
         [6,72,1500,1965],[8,71,2000,2215],[9,69,2250,2715],[11,67,2750,2965]],
  transfer:[[0,64,0,215],[1,67,250,715],[3,69,750,965],[4,71,1000,1465],
            [6,72,1500,1715],[7,71,1750,2215],[9,67,2250,2465],[10,64,2500,2965]],
};
function mark(trial,draft,take,indices) {
  for(const index of indices)draft=update(trial,draft,{type:'toggle',take,index});
  return draft;
}
const commit=(trial,draft,take)=>update(trial,draft,{type:'commit',take});
function both(trial,a,b) {
  let draft=emptyDraft(trial);
  for(const [i,take] of takes.entries())draft=commit(trial,mark(trial,draft,take,i===0?a:b),take);
  return draft;
}
const mask=xs=>xs.reduce((m,n)=>m|(1<<n),0);

test('public projection and first row cannot reveal the order, counts or answer',()=>{
  for(const id of names){
    const t=createTrial(id,0), reverse=createTrial(id,1);
    const publicView=getStudy(t);
    assert.deepEqual(publicView,getStudy(reverse));
    assert.deepEqual(Object.keys(publicView).sort(),['durationMs','id','takes','tickCount','tickMs','title']);
    assert.deepEqual([publicView.tickCount,publicView.tickMs,publicView.durationMs],[12,250,3000]);
    assert.deepEqual(Reflect.ownKeys(t),[]);
    let written=mark(t,emptyDraft(t),'a',six);
    assert.deepEqual(grade(t,written),{ready:false,passed:false,takes:null});
    written=commit(t,written,'a');
    assert.deepEqual(grade(t,written),{ready:false,passed:false,takes:null});
    written=commit(t,mark(t,written,'b',three),'b');
    assert.equal(grade(t,written).passed,true);
    const edit=update(t,written,{type:'toggle',take:'b',index:11});
    assert.equal(edit.b.committed,false);
    assert.deepEqual(grade(t,edit),{ready:false,passed:false,takes:null});
    const reset=update(t,written,{type:'clear',take:'a'});
    assert.deepEqual(grade(t,reset),{ready:false,passed:false,takes:null});
    assert.equal(grade(reverse,written),null);
    assert.equal(grade(t,JSON.parse(JSON.stringify(written))),null);
    assert.equal(update(t,written,{type:'toggle',take:'a',index:12}),null);
    assert.equal(update(t,written,{type:'commit',take:'a',answer:true}),null);
  }
  assert.equal(createTrial('__proto__',0),null);
  assert.equal(createTrial('guide',2),null);
  assert.equal(getStudy({}),null);
  assert.equal(auditionPlan({}, {take:'a',scope:'mix'}),null);
});

test('both melodies have both anonymous orders; only the literal mask passes each scored take',()=>{
  let count=0;
  for(const id of names)for(const order of [0,1]){
    const trial=createTrial(id,order);
    for(const take of takes){
      const other=take==='a'?'b':'a', target=mask(which(order,take));
      let d=commit(trial,mark(trial,emptyDraft(trial),other,which(order,other)),other), prior=0, accepted=0;
      for(let i=0;i<4096;i++){
        const bits=i^(i>>1);
        if(i) d=update(trial,d,{type:'toggle',take,index:Math.log2(prior^bits)});
        d=commit(trial,d,take);
        const judged=grade(trial,d);
        assert.equal(judged.ready,true);
        assert.equal(judged.takes[other].passed,true);
        assert.equal(judged.takes[take].passed,bits===target);
        assert.equal(judged.passed,bits===target);
        if(judged.passed)accepted++;
        prior=bits;count++;
      }
      assert.equal(accepted,1);
    }
  }
  assert.equal(count,32768);
});

test('same-count displaced, both rows identical, blank and all-subdivision foils stay distinct',()=>{
  const trial=createTrial('transfer',1);
  const correct=grade(trial,both(trial,three,six));
  assert.deepEqual(takes.map(t=>correct.takes[t].meter),['3/4','6/8']);
  assert.equal(correct.passed,true);
  const shifted=grade(trial,both(trial,[1,3,5,7,9,11],[1,4,7,10]));
  assert.deepEqual(takes.map(t=>shifted.takes[t].bars.map(bar=>bar.code)),[
    ['placement','placement'],['placement','placement'],
  ]);
  const same=grade(trial,both(trial,six,six));
  assert.equal(same.takes.a.passed,false);
  assert.equal(same.takes.b.passed,true);
  assert.equal(same.passed,false);
  const ungrouped=grade(trial,both(trial,all,[]));
  assert.deepEqual(takes.map(t=>ungrouped.takes[t].bars.map(bar=>bar.code)),[
    ['subdivisions','subdivisions'],['unmarked','unmarked'],
  ]);
});

test('timbral material, grid, and total duration stay matched; exact upper score and effective lower accents',()=>{
  for(const id of names)for(const order of [0,1]){
    const trial=createTrial(id,order);
    const a=play(trial,'a','melody'), b=play(trial,'b','melody');
    assert.deepEqual(a.events,b.events);
    assert.deepEqual(a.events.map(eventTuple),spec[id]);
    assert.deepEqual(a.events.map(e=>[e.gain,e.wave,e.attackMs,e.releaseMs]),
      Array.from({length:8},()=>[.075,'triangle',8,22]));
    const aa=play(trial,'a','lower'), bb=play(trial,'b','lower');
    for(const [i,p] of [aa,bb].entries()){
      const targets=which(order,takes[i]);
      assert.deepEqual(p.events.map(eventTuple),all.map(t=>[t,null,t*250,t*250+90]));
      assert.deepEqual(p.events.filter(n=>n.gain===.15).map(n=>n.tick),targets);
      assert.deepEqual(p.events.filter(n=>!targets.includes(n.tick)).map(n=>n.gain),
        Array(12-targets.length).fill(targets.length===4?Math.sqrt(.0075):.05));
      assert.ok(p.events.every(n=>n.gain>0 && n.hz===180 && n.wave==='sine' && n.attackMs===6 && n.releaseMs===18));
      assert.ok(Math.abs(p.events.reduce((sum,n)=>sum+n.gain**2,0)-.15)<1e-13);
      const mix=play(trial,takes[i]);
      assert.equal(mix.durationMs,3000);
      assert.deepEqual(mix.events.filter(e=>e.role==='melody'),a.events);
      assert.deepEqual(mix.events.filter(e=>e.role==='lower'),p.events);
      assert.ok(mix.events.every(e=>e.endMs<=2965));
    }
    assert.notDeepEqual(aa.events,bb.events);
  }
  assert.notDeepEqual(play(createTrial('transfer',0),'a','melody').events,play(createTrial('guide',0),'a','melody').events);
});

function proxy(events,rate) {
  // Exact phase reset and shared gain envelope in a numerical render only.
  const signal=new Float64Array(rate*3);
  for(const e of events){
    const a=Math.round(e.startMs*rate/1000), b=Math.round(e.endMs*rate/1000);
    for(let i=a;i<b;i++){
      const ms=(i-a)*1000/rate, rem=(b-i)*1000/rate;
      const sine=Math.sin(2*Math.PI*e.hz*ms/1000);
      const wave=e.wave==='triangle'?2*Math.asin(sine)/Math.PI:sine;
      signal[i]+=e.gain*wave*Math.min(1,ms/e.attackMs,rem/e.releaseMs);
    }
  }
  return signal;
}
const energy=(signal,a=0,b=signal.length)=>signal.subarray(a,b).reduce((sum,x)=>sum+x*x,0);

test('matching integrated lower PCM energy still gives a verifiable pulse-pattern contrast',()=>{
  for(const rate of [44100,48000]){
    for(const id of names){
      const trial=createTrial(id,0);
      const a=proxy(play(trial,'a','lower').events,rate);
      const b=proxy(play(trial,'b','lower').events,rate);
      const at=(tick,ms)=>Math.round((tick*250+ms)*rate/1000);
      assert.ok(energy(a)>0);
      assert.ok(Math.abs(energy(a)-energy(b))<1e-8);
      assert.deepEqual(a.slice(at(0,0),at(0,90)),b.slice(at(0,0),at(0,90)));
      assert.ok(energy(a,at(3,0),at(3,90))>2.9*energy(b,at(3,0),at(3,90)));
      assert.ok(energy(b,at(2,0),at(2,90))>2.9*energy(a,at(2,0),at(2,90)));
      assert.ok(energy(a,at(1,0),at(1,90))>0 && energy(b,at(1,0),at(1,90))>0);
      const ma=proxy(play(trial,'a','melody').events,rate);
      const mb=proxy(play(trial,'b','melody').events,rate);
      assert.deepEqual(ma,mb);
      assert.ok(energy(ma)>0);
    }
  }
});
