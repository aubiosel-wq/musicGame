import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,KEYS,publicMeta,clickPlan,beginTake,recordInput,interruptTake,finishTake,gradeTake,recordedPlan}
  from '../src/release-keys-model.js';

// Independent actual key expectations transcribed from the original score.
// Values are eighth ticks, one row per attack (not per printed tie head).
const ATTACKS={
  guide:{
    left:[[0,2,48],[2,4,55],[4,6,55],[8,10,52],[10,12,55],[14,16,48]],
    right:[[0,2,60],[4,10,64],[12,14,67],[14,16,60]],
  },
  transfer:{
    left:[[0,2,55],[4,8,50],[10,12,52],[12,14,55],[14,16,52],[16,18,55]],
    right:[[0,2,67],[2,4,64],[4,6,64],[6,8,66],[8,10,62],[12,14,60],[16,18,67]],
  },
};
const witness={
  guide:{hand:'right',midi:64,start:4,join:8,end:10,repeatHand:'left',repeatMidi:55,lateRestHand:'left',lateTick:4},
  transfer:{hand:'left',midi:50,start:4,join:6,end:8,repeatHand:'right',repeatMidi:64,lateRestHand:'right',lateTick:8},
};
function playing(id,phaseMs=0){
  const rows=[], c=CASES[id];
  for(const hand of ['left','right']){
    const side=ATTACKS[id][hand];
    for(const [i,[startTick,endTick,midi]] of side.entries()){
      const repeated=side[i+1]?.[0]===endTick&&side[i+1]?.[2]===midi;
      rows.push({hand,midi,token:hand+':'+i,keyId:hand+'-'+midi,startTick,endTick,
        down:(startTick*c.stepMs+phaseMs)/1000,up:(endTick*c.stepMs+phaseMs-(repeated?45:0))/1000});
    }
  }
  return rows;
}
function perform(id,rows=playing(id),opts={},finish=true){
  const c=CASES[id];
  let t=beginTake(c,opts);
  const inputs=rows.flatMap(n=>[{type:'down',at:n.down,token:n.token,keyId:n.keyId},
    ...(n.up===null?[]:[{type:'up',at:n.up,token:n.token}])]);
  inputs.sort((a,b)=>a.at-b.at||Number(a.type==='down')-Number(b.type==='down'));
  for(const e of inputs)t=recordInput(c,t,e).take;
  return finish?finishTake(c,t,c.finish+.003):t;
}
const find=(rows,hand,t)=>rows.find(n=>n.hand===hand&&n.startTick===t);
const did=(r,k)=>r.issues.some(i=>i.code===k);

test('exact two-staff sheet, tied notes and real rests; neutral click has no note/answer cue',()=>{
  assert.deepEqual(KEYS.filter(k=>k.hand==='left').map(k=>[k.code,k.midi]),[['KeyA',48],['KeyS',50],['KeyD',52],['KeyF',55]]);
  assert.deepEqual(KEYS.filter(k=>k.hand==='right').map(k=>[k.code,k.midi]),[['KeyH',60],['KeyJ',62],['KeyK',64],['KeyL',66],['Semicolon',67]]);
  for(const [id,count,meter,length,step,bpm,duration] of [
    ['guide',2,'4/4',16,400,75,6.4],['transfer',3,'3/4',18,300,100,5.4],
  ]){
    const c=publicMeta(id), w=witness[id];
    assert.deepEqual([c.bars.length,c.meter,c.ticks,c.stepMs,c.bpm,c.duration],[count,meter,length,step,bpm,duration]);
    const rows=c.score[w.hand];
    assert.deepEqual(rows.filter(n=>n.tieIn||n.tieOut).map(n=>[n.start,n.end,n.midi,n.tieIn,n.tieOut]),[
      [w.start,w.join,w.midi,false,true],[w.join,w.end,w.midi,true,false],
    ]);
    assert.ok(c.score.left.every(n=>n.staff==='lower'));
    assert.ok(c.score.right.every(n=>n.staff==='upper'));
    for(const hand of ['left','right']){
      let end=0;
      for(const n of c.score[hand]){
        assert.equal(n.start,end);assert.equal(n.rest,n.midi===null);end=n.end;
      }
      assert.equal(end,length);
    }
    const click=clickPlan(c);
    assert.deepEqual(click.map(e=>e.atMs),Array.from({length:length/2+2},(_,i)=>(i-2)*step*2));
    assert.ok(click.every(e=>!('midi'in e)&&!('hand'in e)));
    assert.deepEqual(click.filter(e=>e.countIn).map(e=>e.atMs),[-4*step,-2*step]);
    assert.throws(()=>{c.score.left[0].midi=0;},TypeError);
  }
});

for(const id of Object.keys(ATTACKS))test(id+': two equivalent common offsets over actual independently held key intervals',()=>{
  for(const offset of [-60,75]){
    const t=perform(id,playing(id,offset)),r=gradeTake(id,t), w=witness[id];
    assert.equal(r.scored,true);assert.ok(r.pass,JSON.stringify(r.issues));
    assert.deepEqual(r.phase,{fitMs:offset,usedMs:offset,ok:true});
    assert.ok(Object.values(r.checks).every(Boolean));
    assert.ok(r.hands.left.rests.every(x=>x.overlapMs===0));
    assert.ok(r.hands.right.rests.every(x=>x.overlapMs===0));
    assert.deepEqual(r.hands[w.hand].ties.map(n=>[n.midi,n.joins,n.continuous,n.retriggers,n.ok]),
      [[w.midi,[w.join],true,0,true]]);
    assert.deepEqual(r.hands[w.repeatHand].reattacks.map(x=>[x.tick,x.gapMs,x.ok]),[[4,45,true]]);
    for(const hand of ['left','right'])assert.equal(r.hands[hand].notes.length,ATTACKS[id][hand].length);
    const p=recordedPlan(id,t,{hand:w.hand});
    const chain=p.events.find(n=>n.midi===w.midi&&Math.abs(n.down-(w.start*CASES[id].stepMs+offset)/1000)<1e-8);
    assert.equal(chain.up,(w.end*CASES[id].stepMs+offset)/1000);
    assert.ok(p.events.every(n=>n.hand===w.hand&&n.start>=0&&n.end>n.start));
  }
});

for(const id of Object.keys(ATTACKS))test(id+': exact same onsets and pitches, +90ms spills into its own rest but not scored as wrong onset or duration',()=>{
  const w=witness[id],a=playing(id,25),clean=perform(id,a),late=find(a,w.lateRestHand,w.lateTick);
  late.up+=.090;
  const t=perform(id,a),r=gradeTake(id,t);
  assert.deepEqual(t.intervals.map(n=>[n.hand,n.midi,n.down]),clean.intervals.map(n=>[n.hand,n.midi,n.down]));
  assert.equal(r.pass,false);
  assert.equal(r.checks.onset,true);assert.equal(r.checks.pitch,true);assert.equal(r.checks.release,true);assert.equal(r.checks.duration,true);
  assert.equal(r.checks.rests,false);assert.equal(r.checks.ties,true);
  assert.equal(r.hands[w.lateRestHand].rests.find(x=>!x.ok).overlapMs,90);
  assert.ok(r.hands[w.hand].rests.every(x=>x.ok));
  assert.deepEqual(r.issues.map(x=>x.code),['rest-occupied']);
});

for(const id of Object.keys(ATTACKS))test(id+': a genuine keyup/down at the tied crossbar sounds a second same-pitch attack and fails the tie',()=>{
  const c=CASES[id],w=witness[id],rows=playing(id);
  const tied=find(rows,w.hand,w.start),join=w.join*c.step;
  const up=tied.up;
  tied.up=join-.026;
  rows.push({...tied,down:join,up,token:'tie-retrigger'});
  const t=perform(id,rows),r=gradeTake(id,t);
  assert.equal(r.checks.onset,true);assert.equal(r.checks.pitch,true);assert.equal(r.checks.ties,false);
  assert.ok(did(r,'tie-extra-attack')&&did(r,'tie-continuity'));
  assert.equal(r.hands[w.hand].ties[0].retriggers,1);
  const audio=recordedPlan(id,t,{hand:w.hand}).events;
  assert.deepEqual(audio.filter(n=>(n.down===tied.down||n.down===join)&&n.midi===w.midi).map(n=>n.down),
    [tied.down,join]);
  assert.ok(audio.some(n=>n.down===tied.down&&n.up===join-.026));
});

test('same note pitch in an untied repetition needs its own measured release and new press',()=>{
  for(const id of Object.keys(ATTACKS)){
    const w=witness[id],a=playing(id);
    const x=find(a,w.repeatHand,2),y=find(a,w.repeatHand,4);
    x.up=y.up;
    const t=perform(id,a.filter(r=>r!==y)), q=gradeTake(id,t);
    assert.equal(q.checks.reattacks,false);
    assert.ok(did(q,'untied-repeat-needs-release'));
    assert.ok(did(q,'missing-attack'));
  }
});

test('absolute release is independent of held-length and of legal onset tolerance; excess same-hand overlap fails',()=>{
  const a=playing('guide'),x=find(a,'right',12);
  x.down+=.084;x.up+=.164;
  const r=gradeTake('guide',perform('guide',a)), row=r.hands.right.notes.find(n=>n.start===12);
  assert.equal(row.onset,true);
  assert.equal(row.duration,true);
  assert.equal(row.heldMs,880);
  assert.equal(row.release,false);
  assert.equal(row.releaseErrorMs,164);
  assert.equal(r.checks.overlap,false);
  assert.ok(r.hands.right.overlaps[0].overlapMs>45);
});

test('wrong bank cannot replace the required note, and a pitch mistake does not change a correct onset',()=>{
  let a=playing('transfer'),x=find(a,'right',6);
  x.keyId='left-52'; // real other bank terminal; cannot compensate for right's F#4
  let r=gradeTake('transfer',perform('transfer',a));
  assert.equal(r.pass,false);
  assert.ok(r.hands.left.extras.some(n=>n.midi===52));
  assert.equal(r.hands.right.notes.find(n=>n.start===6).onset,false);
  a=playing('guide');x=find(a,'right',12);x.keyId='right-60';
  r=gradeTake('guide',perform('guide',a));
  const row=r.hands.right.notes.find(n=>n.start===12);
  assert.equal(row.take.midi,60);
  assert.equal(row.onset,true);assert.equal(row.pitch,false);
  assert.ok(r.checks.onset&&!r.checks.pitch);
});

test('no per-hand clock fitting and a constant phase outside the declared range cannot pass',()=>{
  let r=gradeTake('guide',perform('guide',playing('guide',125)));
  assert.equal(r.pass,false);assert.deepEqual(r.phase,{fitMs:125,usedMs:80,ok:false});
  const a=playing('transfer');
  for(const n of a){const d=n.hand==='left'?-.065:.065;n.down+=d;n.up+=d;}
  r=gradeTake('transfer',perform('transfer',a));
  assert.equal(r.pass,false);assert.equal(r.checks.ensemble,false);
  assert.equal(r.meetings[0].separationMs,130);
});

test('forced mute, visibility, invalid device edge and unfinished recording are unscored; an ordinary held ending really fails',()=>{
  const a=playing('guide');
  const active=perform('guide',a,{inputMode:'sticky',clockMode:'visual',audioMode:'silent'},false);
  assert.equal(finishTake('guide',active,6.4),active);
  assert.equal(gradeTake('guide',active).pass,null);
  for(const reason of ['forced-mute','visibility','pointer-cancel','blur']){
    const canceled=interruptTake(active,reason);
    const r=gradeTake('guide',canceled);
    assert.deepEqual([r.scored,r.status,r.pass,r.reason],[false,'interrupted',null,reason]);
    assert.deepEqual(canceled.held,[]);
    assert.deepEqual(recordedPlan('guide',canceled).events,[]);
    assert.equal(finishTake('guide',canceled,7),canceled);
  }
  const same=finishTake('guide',active,7),r=gradeTake('guide',same);
  assert.equal(r.pass,true);
  assert.deepEqual(r.evidence,{inputMode:'sticky',clockMode:'visual',audioMode:'silent'});
  find(a,'right',14).up=null;
  const finished=perform('guide',a);const failed=gradeTake('guide',finished);
  assert.equal(failed.scored,true);assert.equal(failed.pass,false);
  assert.ok(did(failed,'unreleased'));
  assert.equal(recordedPlan('guide',finished).omitted,1);
});

test('uniquely held keys cannot be ghost-retriggered; valid release must be explicit and chronological',()=>{
  let t=beginTake('guide');
  const held=recordInput('guide',t,{type:'down',keyId:'left-48',token:'key:A',at:0});
  assert.deepEqual([held.action,held.interval.down,held.interval.up],['start',0,null]);
  t=held.take;
  assert.equal(recordInput('guide',t,{type:'down',keyId:'left-48',token:'key:A',at:.05,repeat:true}).action,'ignored');
  const shadow=recordInput('guide',t,{type:'down',keyId:'left-48',token:'touch:1',at:.1});
  assert.equal(shadow.reason,'same-key-occupied');
  assert.equal(shadow.take.intervals.length,1);
  assert.equal(recordInput('guide',shadow.take,{type:'up',token:'touch:1',at:.2}).reason,'not-held');
  const up=recordInput('guide',shadow.take,{type:'up',token:'key:A',at:.8});
  assert.deepEqual([up.action,up.interval.down,up.interval.up],['release',0,.8]);
  assert.equal(recordInput('guide',t,{type:'up',token:'key:A',at:-.01}).take.status,'interrupted');
  const tooEarly=recordInput('guide',beginTake('guide'),{type:'down',keyId:'left-48',token:'key:A',at:-.181});
  assert.equal(tooEarly.reason,'press-outside-window');
  assert.equal(tooEarly.take.intervals.length,0);
  assert.ok(did(gradeTake('guide',finishTake('guide',tooEarly.take,7)),'press-outside-window'));
});
