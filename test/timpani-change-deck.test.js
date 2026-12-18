import test from 'node:test';
import assert from 'node:assert/strict';
import {DRUM_IDS,DRUMS,CASES,publicMeta,pitchOptions,nameOf,midiHz,emptyDraft,grade,auditionPlan}
  from '../src/timpani-change-deck-model.js';

// Independently written from the authored sheets, not hidden defaults.
const READY={
  guide:{pair:['g5','g6'],tick:28,time:14,midi:[46,49],duration:24},
  transfer:{pair:['t5','t6'],tick:40,time:16,midi:[48,51],duration:19.2},
};
const SHEETS={
  guide:[['g1',0,3,38,'strike'],['g2',4,7,43,'strike'],['g3',8,14,48,'roll'],['g4',16,18,53,'strike'],
    ['g5',28,30,46,'strike'],['g6',28,30,49,'strike'],['g7',34,37,53,'strike'],['g8',44,46,46,'strike']],
  transfer:[['t1',0,2,40,'strike'],['t2',4,7,45,'strike'],['t3',10,14,50,'roll'],['t4',18,22,55,'strike'],
    ['t5',40,43,48,'strike'],['t6',40,43,51,'strike'],['t7',44,47,40,'strike']],
};
function example(which,alternate=false){
  const g=which==='guide';
  const bowls=g?(alternate?['32','29','26','23','29','26','23','29']:['32','29','26','23','32','29','23','32']):
    (alternate?['32','29','26','23','26','23','32']:['32','29','26','23','29','26','32']);
  const specs=g?(alternate?[['29',7,17,46],['26',17,27,49]]:[['32',4,14,46],['29',17,27,49]]):
    (alternate?[['26',14,27,48],['23',27,40,51]]:[['29',7,20,48],['26',20,33,51]]);
  return {assignments:Object.fromEntries(SHEETS[which].map(([id],i)=>[id,bowls[i]])),
    changes:specs.map(([drum,start,end,midi],i)=>({id:'p'+(i+1),drum,start,end,midi}))};
}
const sourceRow=n=>[n.id,n.start,n.end,n.midi,n.kind];
const audioRow=n=>[n.id,n.startTick,n.endTick,n.midi,n.kind];
const code=(r,value)=>r.issues.some(i=>i.code===value);

test('the four named Yamaha ranges overlap in concrete octaves; no pitch class substitute',()=>{
  assert.deepEqual(DRUM_IDS,['32','29','26','23']);
  assert.deepEqual(DRUM_IDS.map(id=>[DRUMS[id].model,DRUMS[id].range]),[
    ['TP-4332R',[38,46]],['TP-4329R',[41,49]],['TP-4326R',[45,53]],['TP-4323R',[48,56]],
  ]);
  assert.equal(nameOf(38),'D2');assert.equal(nameOf(49),'D♭3');assert.equal(nameOf(56),'A♭3');
  assert.deepEqual(pitchOptions('32').at(-1),{midi:46,note:'B♭2'});
  assert.deepEqual(pitchOptions('23')[0],{midi:48,note:'C3'});
  assert.deepEqual(pitchOptions(32),[]);
  assert.ok(Math.abs(midiHz(38)-73.41619198)<1e-8);
});

test('the published part is unchanging, full score and honest guide vs novel meter map',()=>{
  for(const [k,tickMs,barTicks,meter,min,bpm] of [['guide',500,8,'4/4',10,60],['transfer',400,6,'3/4',13,75]]){
    const c=publicMeta(k);
    assert.strictEqual(publicMeta(CASES[k]),c);
    assert.equal(c.bpm,bpm);assert.equal(c.meter,meter);assert.equal(c.minRetuneMillis,5000);
    assert.equal(c.ticks,48);assert.equal(c.barTicks,barTicks);assert.equal(c.tickMillis,tickMs);assert.equal(c.minRetuneTicks,min);
    assert.equal(c.bars.length,48/barTicks);
    assert.deepEqual(c.bars.map(x=>[x.start,x.end]),Array.from({length:48/barTicks},(_,i)=>[i*barTicks,(i+1)*barTicks]));
    assert.deepEqual(c.score.map(sourceRow),SHEETS[k]);
    assert.throws(()=>{c.score[0].midi=1;},TypeError);
    assert.throws(()=>{c.initial['32']=50;},TypeError);
    assert.ok(!('expectedAssignments' in c)&&!('changes' in c)&&!('grade' in c));
    const unplayed=emptyDraft();
    assert.deepEqual(auditionPlan(c,unplayed).events,[]);
    assert.equal(grade(c,unplayed).pass,false);
    assert.equal(grade(c,unplayed).checks.positions,false);
  }
});

for(const which of Object.keys(READY))test(which+': two genuinely different feasible allocations produce the same written pitches/onsets',()=>{
  const target=READY[which],a=example(which),b=example(which,true);
  const x=grade(which,a),y=grade(which,b);
  assert.ok(x.pass&&y.pass);
  assert.deepEqual(x.checks,{input:true,pitches:true,positions:true,resources:true});
  assert.deepEqual(x.issues,[]);assert.deepEqual(y.issues,[]);
  assert.notDeepEqual(target.pair.map(id=>a.assignments[id]),target.pair.map(id=>b.assignments[id]));
  const [first,second]=[a,b].map(d=>auditionPlan(which,d));
  assert.equal(first.seconds,target.duration);
  for(const v of [first,second]){
    assert.equal(v.mode,'draft');assert.deepEqual(v.omissions,[]);
    assert.deepEqual(v.events.map(audioRow),SHEETS[which]);
    const pair=v.events.filter(n=>target.pair.includes(n.id));
    assert.deepEqual(pair.map(n=>n.start),[target.time,target.time]);
    assert.deepEqual(pair.map(n=>n.startTick),[target.tick,target.tick]);
    assert.deepEqual(pair.map(n=>n.midi),target.midi);
    assert.notEqual(pair[0].drum,pair[1].drum);
  }
  assert.notDeepEqual(first.events.map(n=>n.drum),second.events.map(n=>n.drum));
});

test('reference audio is centered unassigned score; empty and adversarial drafts cannot change one sample event',()=>{
  for(const which of Object.keys(READY)){
    const r=auditionPlan(which,null,{mode:'reference'});
    const invalid={assignments:{t5:'32',unexpected:'29'},changes:[{id:'invent',drum:'23',start:0,end:48,midi:56}]};
    assert.equal(r.mode,'reference');assert.deepEqual(r, auditionPlan(which,invalid,{mode:'reference'}));
    assert.deepEqual(r.events.map(audioRow),SHEETS[which]);assert.deepEqual(r.omissions,[]);
    for(const n of r.events)assert.equal(n.drum,null);
    assert.throws(()=>auditionPlan(which,null,{mode:'reference',drum:'29'}),/no bowl assignment/);
    const d=example(which),all=auditionPlan(which,d);
    const one=auditionPlan(which,d,{drum:'29'});
    assert.equal(one.seconds,r.seconds);
    assert.deepEqual(one.events,all.events.filter(n=>n.drum==='29'));
    assert.deepEqual(one.omissions,[]);
  }
});

test('an equal-length, equal-attack semitone mistake changes only one source event',()=>{
  const d=example('guide'),clean=auditionPlan('guide',d);
  d.changes[1].midi=48;
  const result=grade('guide',d),played=auditionPlan('guide',d);
  assert.deepEqual(result.checks,{input:true,pitches:false,positions:true,resources:true});
  assert.equal(result.end,undefined);
  assert.deepEqual(result.issues.map(i=>i.code),['meeting-pitch']);
  assert.equal(result.notes.find(n=>n.id==='g6').actualMidi,48);
  assert.equal(played.events.length,clean.events.length);
  const wrong=played.events.find(n=>n.id==='g6'),good=clean.events.find(n=>n.id==='g6');
  assert.ok(Math.abs(wrong.hz-130.812783)<.000001);
  assert.ok(Math.abs(good.hz-138.591315)<.000001);
  assert.deepEqual({...wrong,midi:good.midi,hz:good.hz,note:good.note},good);
  assert.deepEqual(played.events.filter(n=>n.id!=='g6'),clean.events.filter(n=>n.id!=='g6'));
});

test('correct intended pitches and attack count cannot offset a global station conflict',()=>{
  const d=example('transfer');d.changes[1].start=19; // exactly one .4s tick overlaps
  const r=grade('transfer',d),p=auditionPlan('transfer',d),valid=auditionPlan('transfer',example('transfer'));
  assert.equal(r.pass,false);
  assert.deepEqual(r.checks,{input:true,pitches:true,positions:true,resources:false});
  assert.equal(r.issues.length,2);
  assert.ok(r.issues.every(i=>i.code==='retune-concurrency'&&i.other));
  assert.deepEqual(r.changes.map(x=>x.status),['applied','blocked']);
  assert.equal(r.notes.find(n=>n.id==='t6').plannedMidi,51);
  assert.equal(r.notes.find(n=>n.id==='t6').actualMidi,50);
  assert.deepEqual(p.events.filter(n=>n.id!=='t6'),valid.events.filter(n=>n.id!=='t6'));
  assert.equal(p.events.length,valid.events.length);
});

test('a ready edge touches a stable-roll release or next attack legally; a one-tick intrusion does not',()=>{
  const d=example('transfer',true);
  assert.equal(d.changes[0].start,14);
  assert.equal(d.changes[1].end,40);
  assert.ok(grade('transfer',d).pass);
  const before=auditionPlan('transfer',d);
  d.changes[0].start=13;
  let r=grade('transfer',d);
  let changed=auditionPlan('transfer',d);
  assert.equal(r.pass,false);assert.ok(code(r,'protected-retune'));assert.equal(code(r,'attack-unready'),false);
  assert.deepEqual(changed.events.find(n=>n.id==='t3'),before.events.find(n=>n.id==='t3'));
  assert.deepEqual(changed.events.filter(n=>n.id!=='t5'),before.events.filter(n=>n.id!=='t5'));
  d.changes[0].start=14;d.changes[1].end=41;
  r=grade('transfer',d);changed=auditionPlan('transfer',d);
  assert.ok(code(r,'attack-unready'));assert.ok(code(r,'protected-retune'));
  assert.equal(r.notes.find(n=>n.id==='t6').positionOk,false);
  assert.deepEqual(changed.events.filter(n=>n.id!=='t6'),before.events.filter(n=>n.id!=='t6'));
});

test('10 guide ticks or 12 apparent transfer ticks cannot impersonate five seconds',()=>{
  const d=example('transfer');
  for(const length of [10,12]){
    d.changes[1].end=d.changes[1].start+length;
    const r=grade('transfer',d);
    assert.equal(r.pass,false);
    assert.equal(r.issues.find(x=>x.code==='retune-too-short').durationMillis,length*400);
    assert.equal(r.changes[1].status,'blocked');
  }
  d.changes[1].end=d.changes[1].start+13;
  assert.ok(grade('transfer',d).pass);
});

test('valid range alone is insufficient for two notes on one bowl; invalid assignments omit only one attack',()=>{
  const d=example('transfer',true),reference=auditionPlan('transfer',d);
  d.assignments.t6='26'; // both target pitches are in this bowl's static range
  const r=grade('transfer',d),played=auditionPlan('transfer',d);
  assert.equal(r.pass,false);assert.ok(code(r,'simultaneous-bowl'));assert.ok(code(r,'meeting-pitch'));
  assert.equal(code(r,'score-range'),false);
  assert.equal(r.notes.find(n=>n.id==='t5').positionOk,false);
  assert.equal(r.notes.find(n=>n.id==='t6').positionOk,false);
  assert.deepEqual(played.omissions,[{id:'t6',code:'busy-drum',other:'t5'}]);
  assert.deepEqual(played.events,reference.events.filter(n=>n.id!=='t6'));
});

test('same pitch-class an octave away, extra IDs and nonfinite, duplicate or backwards changes fail',()=>{
  const d=example('transfer');
  d.changes[1].midi=39;
  assert.ok(code(grade('transfer',d),'retune-range'));
  assert.ok(code(grade('transfer',d),'meeting-pitch'));
  d.changes[1].midi=51;
  d.changes[1].id='p1';
  d.changes.push({id:'nan',drum:'26',start:Infinity,end:23,midi:51},
    {id:'reverse',drum:'26',start:30,end:20,midi:51});
  d.assignments.notInPart='23';
  const r=grade('transfer',d);
  for(const label of ['retune-duplicate','retune-clock','assignment-unknown'])assert.ok(code(r,label));
  assert.equal(r.pass,false);
  assert.equal(auditionPlan('transfer',d).seconds,19.2);
});
