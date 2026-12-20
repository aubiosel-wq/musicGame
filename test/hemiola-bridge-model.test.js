import assert from 'node:assert/strict';
import {test} from 'node:test';
import {auditionPlan,emptyDraft,getStudy,grade,update} from '../src/hemiola-bridge-model.js';

const truth={
  guide:{pitch:[62,65,64,67,65,64,62,60],first:1,tick:250,length:155,hemiola:'a',foil:'b',misplaced:[1,4,6]},
  transfer:{pitch:[64,65,67,69,66,74,71,69,67,66],first:-1,tick:200,length:125,hemiola:'b',foil:'a',misplaced:[1,2,5]}
};
function make(id,{take=truth[id].hemiola, marks=[1,3,5], returnBeat=7,basis='accent-placement'}={}){
  let state=emptyDraft(id);
  for(const [type,value] of [['take',take],...marks.map(b=>['toggleMark',b]),['returnBeat',returnBeat],['basis',basis]]){
    const next=update(id,state,{type,value});assert.ok(next);state=next;
  }
  return state;
}
const local=plan=>plan.events.filter(e=>e.role==='study'&&e.accent).map(e=>e.beat);

test('the two original studies share fixed written 3/4 but independently authored pacing, pitch and pickups',()=>{
  for(const [id,row] of Object.entries(truth)){
    const s=getStudy(id);
    assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.score[0])&&Object.isFrozen(s.source));
    assert.equal(s.meter,'3/4');assert.deepEqual(s.barlines,[1,4,7]);
    assert.deepEqual(s.slots,[1,2,3,4,5,6]);assert.equal(s.tickMs,row.tick);
    assert.equal(s.availableBeats[0],row.first);
    assert.deepEqual(s.pickupBeats,id==='guide'?[]:[-1,0]);
    assert.deepEqual(s.score.map(n=>n.pitch),row.pitch);
    assert.equal(s.source.url,'https://viva.pressbooks.pub/openmusictheory/chapter/metrical-dissonance/');
    assert.ok(s.takes.every(v=>Object.keys(v).sort().join(',')==='id,label'));
  }
});

test('all sources keep onsets, pitches, durations, envelopes and written barlines identical within each case',()=>{
  for(const [id,row] of Object.entries(truth)){
    const invariant=({accent,gain,...rest})=>rest;
    const fixed=auditionPlan(id,'score');
    assert.equal(fixed.sampleRate,48000);assert.equal(fixed.durationMs,2080);assert.equal(fixed.durationSamples,99840);
    for(const source of ['a','b','draft']){
      const variant=auditionPlan(id,source,make(id));
      assert.deepEqual(variant.events.map(invariant),fixed.events.map(invariant));
    }
    for(const [i,e] of fixed.events.entries()){
      assert.equal(e.atMs,80+i*row.tick);assert.equal(e.endMs-e.atMs,row.length);
      assert.equal(e.startSample,e.atMs*48);assert.equal(e.endSample,e.endMs*48);
      assert.equal(e.hz,440*2**((e.pitch-69)/12));
      assert.deepEqual([e.wave,e.attackMs,e.releaseMs],['sine',7,24]);
      assert.equal(e.gain,e.accent?.18:.07);
      assert.ok(e.endMs+1<(fixed.events[i+1]?.atMs??fixed.durationMs));
    }
    assert.equal(new Set(fixed.events.map(e=>e.id)).size,row.pitch.length);
  }
});

test('an equal-count displaced accent foil fails although the written-meter control and all notes remain unchanged',()=>{
  for(const [id,{hemiola,foil,misplaced}] of Object.entries(truth)){
    assert.deepEqual(local(auditionPlan(id,'score')),[1,4]);
    assert.deepEqual(local(auditionPlan(id,hemiola)),[1,3,5]);
    assert.deepEqual(local(auditionPlan(id,foil)),misplaced);
    assert.deepEqual(local(auditionPlan(id,'draft',make(id,{marks:misplaced}))),misplaced);
    for(const d of [make(id,{take:foil}), make(id,{marks:misplaced}), make(id,{basis:'count-only'})]){
      const result=grade(id,d);assert.equal(result.complete,true);assert.equal(result.passed,false);
    }
    assert.equal(grade(id,make(id)).passed,true);
  }
});

test('unmistakable authored return sits on performed bar 3 beat 1; pickup and next note are not accepted',()=>{
  for(const id of Object.keys(truth))for(const version of ['score','a','b','draft']){
    const plan=auditionPlan(id,version,make(id,{returnBeat:8,marks:[6]}));
    const [first,second]=plan.events.slice(-2);
    assert.deepEqual([first.beat,first.bar,first.barBeat,first.role,first.gain],[7,3,1,'return',.18]);
    assert.deepEqual([second.beat,second.bar,second.barBeat,second.role,second.gain],[8,3,2,'return',.07]);
    assert.ok(plan.events.filter(e=>e.role==='pickup').every(e=>e.gain===.07));
    assert.equal(grade(id,make(id,{returnBeat:6})).returnToBarline,false);
    assert.equal(grade(id,make(id,{returnBeat:8})).returnToBarline,false);
    assert.equal(grade(id,make(id,{returnBeat:7})).returnToBarline,true);
  }
});

test('proof edits are immutable, deterministic and case-bound; invalid data cannot bypass validation',()=>{
  const d=emptyDraft('guide');let next=update('guide',d,{type:'toggleMark',value:5});
  next=update('guide',next,{type:'toggleMark',value:2});assert.deepEqual(next.marks,[2,5]);
  const dropped=update('guide',next,{type:'toggleMark',value:5});assert.deepEqual(dropped.marks,[2]);
  assert.deepEqual(d.marks,[]);assert.ok(Object.isFrozen(next.marks)&&Object.isFrozen(next));
  assert.equal(grade('guide',d).complete,false);assert.equal(grade('guide',d).passed,false);
  assert.equal(update('transfer',next,{type:'toggleMark',value:2}),null);
  for(const marks of [[2,1],[2,2],[0],[7],['1'],Array(1),Object.assign([1],{position:2})]){
    assert.equal(grade('guide',{...d,marks}),null);
    assert.equal(auditionPlan('guide','draft',{...d,marks}),null);
  }
  for(const action of [{type:'toggleMark',value:7},{type:'toggleMark',value:-1},{type:'take',value:'score'},
    {type:'returnBeat',value:'7'},{type:'basis',value:'clicked-on-time'},{type:'clock',value:3.2},
    {type:'take',value:'a',now:3.2}]){
    assert.equal(update('guide',next,action),null);
  }
  assert.equal(auditionPlan('guide','missing'),null);assert.equal(auditionPlan('guide','draft'),null);
  assert.equal(getStudy('__proto__'),null);assert.equal(emptyDraft('invalid'),null);
});

test('exhaustively only one complete draft passes each local authored task on 64 accent maps',()=>{
  for(const id of Object.keys(truth)){
    let count=0,passed=[];
    for(let mask=0;mask<64;mask++)for(const take of ['a','b',null])for(const returnBeat of [6,7,8,null])
      for(const basis of ['accent-placement','count-only','changed-meter',null]){
        const marks=[1,2,3,4,5,6].filter((_,i)=>mask&(1<<i));
        const d=make(id,{marks,take,returnBeat,basis}),result=grade(id,d);
        count++;
        if(result.passed)passed.push(d);
      }
    assert.equal(count,3072);assert.deepEqual(passed,[make(id)]);
  }
});
