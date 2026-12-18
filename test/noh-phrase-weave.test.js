import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUNDS, SOURCES, SCOPE, publicMeta, candidateActions, baselinePlan, changedPlan, draft,
  grade, textEvidence, reviewEvidence,
} from '../src/noh-phrase-weave-model.js';

const signs={
  guide:{
    seconds:6.4,bound:'A',held:'B',
    baselinePulse:[0,1.61,2.39,3.99,5.59],changedPulse:[0,1.8,2.75,3.72,5.59],pulseHz:[136,148,132,154,140],
    baseline:[.8,2,2.39,3.13,3.99,4.375,5.59],moved:[.8,2.275,2.75,3.15,3.72,4.085,5.59],
    pitch:[247,277,263,233,247,220,233],dur:[.18,.15,.21,.16,.14,.19,.15],
    witnessPulses:{2:[2,3],3:[3],5:[4],6:[4]},
  },
  transfer:{
    seconds:6.25,bound:'B',held:'A',
    baselinePulse:[0,.72,2.25,3.87,5.46],changedPulse:[0,.72,1.93,4.18,5.46],pulseHz:[152,129,162,135,150],
    baseline:[.72,1.865,2.4475,3.04,3.87,4.265,5.46],moved:[.72,1.605,2.215,3.07,4.18,4.58,5.46],
    pitch:[293,270,254,281,244,259,227],dur:[.17,.20,.16,.18,.16,.17,.19],
    witnessPulses:{2:[3],3:[3],5:[4],6:[4]},
  },
};
const lane=(plan,v)=>plan.events.filter(x=>x.voice===v);
const times=items=>items.map(e=>e.start);
const picked=(f,tm,th)=>({
  followingTake:f.bound,
  moved:{take:f.bound,token:tm,observedAt:f.moved[tm-1]},
  held:{take:f.held,token:th,observedAt:f.baseline[th-1]},
});
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);

test('verified institutional source context and neutral ruler do not expose role/tempo warp/solution or authentic performance claim',()=>{
  assert.match(SOURCES.nationalNohTheatre,/ntj\.jac\.go\.jp/);assert.match(SOURCES.geidai2026,/admissions\.geidai\.ac\.jp.*#page=40$/);
  assert.match(SCOPE.join(' '),/拍子合.*拍子不合/);
  assert.match(SCOPE.join(' '),/不是随机/);
  for (const [id,f] of Object.entries(signs)){
    const r=ROUNDS[id],pub=publicMeta(r),choices=candidateActions(r);
    assert.deepEqual(pub,{seconds:f.seconds,takes:['A','B'],phases:['before','probe'],tokenCount:7});
    assert.deepEqual(choices.tokens,[1,2,3,4,5,6,7]);
    assert.deepEqual(choices.times.slice(0,4),[0,.05,.10,.15]);
    assert.equal(choices.times.at(-1),f.seconds);
    assert.equal(choices.times.length,Math.round(f.seconds*20)+1);
    assert.ok(Object.isFrozen(choices)&&Object.isFrozen(choices.times));
    const g=grade(r,draft());assert.deepEqual(g,{pass:false,checks:{claim:false,moved:false,held:false},issues:['choose-following-take','need-truly-moved-witness','need-local-still-witness']});
  }
  assert.throws(()=>publicMeta({id:'guide',kind:'guide'}),RangeError);
});

test('baseline A/B are literally identical audio plans and the same content as independent tokens after the probe',()=>{
  for(const [id,f] of Object.entries(signs)){
    const r=ROUNDS[id],baseA=baselinePlan(r,{take:'A'}),baseB=baselinePlan(r,{take:'B'});
    assert.deepEqual(baseA,baseB);
    assert.equal(baseA.seconds,f.seconds);
    assert.equal(baseA.events.length,12);
    const first=lane(baseA,'token'),still=lane(changedPlan(r,{take:f.held}),'token');
    assert.deepEqual(first,still);
    assert.deepEqual(times(still),f.baseline);
    assert.deepEqual(still.map(x=>x.id),[1,2,3,4,5,6,7]);
    assert.deepEqual(still.map(x=>x.hz),f.pitch);
    assert.deepEqual(still.map(x=>x.duration),f.dur);
    assert.ok(still.every(x=>x.level===.14&&x.kind==='token'));
    assert.deepEqual(grade(r,{followingTake:'B'}).checks.moved,false);
  }
});

test('exact shared perturbed percussive evidence: same striking clock in both takes, internal shifts not fixed offset, endpoints unaffected',()=>{
  for(const [id,f] of Object.entries(signs)){
    const r=ROUNDS[id],base=baselinePlan(r,{voice:'pulse'}),a=changedPlan(r,{take:'A',voice:'pulse'}),b=changedPlan(r,{take:'B',voice:'pulse'});
    assert.deepEqual(a,b);
    assert.equal(a.events.length,5);
    assert.deepEqual(times(base.events),f.baselinePulse);
    assert.deepEqual(times(a.events),f.changedPulse);
    assert.deepEqual(a.events.map(x=>x.id),[1,2,3,4,5]);
    assert.deepEqual(a.events.map(x=>x.hz),f.pulseHz);
    assert.ok(a.events.every(x=>x.level===.12&&x.duration===.11&&x.kind==='knock'));
    const shift=a.events.map((e,i)=>e.start-base.events[i].start);
    assert.equal(shift[0],0); assert.equal(shift.at(-1),0);
    assert.ok(Math.max(...shift)>.18&&Math.min(...shift)<-.18);
    assert.equal(base.seconds,a.seconds);
  }
});

test('original bounded A/B changed windows retain event count, gains, pitches and authored note lengths; only intended token onsets move',()=>{
  for(const [id,f] of Object.entries(signs)){
    const r=ROUNDS[id],before=baselinePlan(r,{take:f.bound}),a=changedPlan(r,{take:f.bound}),b=changedPlan(r,{take:f.held});
    assert.equal(a.seconds,b.seconds);assert.equal(a.events.length,b.events.length);
    const pa=lane(a,'token'),pb=lane(b,'token'),p0=lane(before,'token');
    assert.deepEqual(pa.map(x=>x.start),f.moved);
    assert.deepEqual(pb.map(x=>x.start),f.baseline);
    for(const [i,n] of pa.entries()){
      assert.equal(n.hz,p0[i].hz);assert.equal(n.id,p0[i].id);assert.equal(n.level,p0[i].level);
      assert.equal(n.duration,p0[i].duration);approx(n.end-n.start,p0[i].duration);
    }
    assert.deepEqual(lane(a,'pulse'),lane(b,'pulse'));
    for(const take of [a,b,before]){
      assert.ok(take.events.every(x=>x.end<=take.seconds&&x.start>=0&&x.end>x.start));
      for(const n of ['pulse','token'])
        assert.ok(lane(take,n).every((x,i,ls)=>!i||x.start>=ls[i-1].end));
    }
    const diff=pa.map((x,i)=>x.start-pb[i].start);
    assert.ok(diff.some(n=>n>.2)&&diff.some(n=>n<-.2));
  }
  assert.notEqual(signs.guide.bound,signs.transfer.bound);
  assert.notDeepEqual(signs.guide.moved,signs.transfer.moved);
  assert.notDeepEqual(signs.guide.pitch,signs.transfer.pitch);
  assert.ok(signs.guide.moved[1]>signs.guide.baseline[1]);
  assert.ok(signs.transfer.moved[1]<signs.transfer.baseline[1]);
});

test('can independently substantiate a real moved and a real held witness, same token or different, at audible shifted cues',()=>{
  for(const [id,f] of Object.entries(signs)){
    const round=ROUNDS[id], review=reviewEvidence(round);
    const {followingTake,heldTake,movementMinimum,tolerance,witnesses}=review;
    assert.deepEqual([followingTake,heldTake,movementMinimum,tolerance],[f.bound,f.held,.18,.09]);
    assert.deepEqual(witnesses.map(w=>w.token),[2,3,5,6]);
    for(const w of witnesses){
      assert.equal(w.movedAt,f.moved[w.token-1]);assert.equal(w.heldAt,f.baseline[w.token-1]);
      assert.equal(w.before,w.heldAt);approx(w.movedAt-w.heldAt,w.delta);
      assert.ok(Math.abs(w.delta)>=.18);
      assert.deepEqual(w.audiblePulses.map(x=>x.pulse),f.witnessPulses[w.token]);
      for(const p of w.audiblePulses){
        assert.equal(p.before,f.baselinePulse[p.pulse-1]);assert.equal(p.after,f.changedPulse[p.pulse-1]);
        assert.ok(Math.abs(p.after-p.before)>=.18);
      }
    }
    for(const [i,j] of [[2,2],[3,5],[5,6],[6,6]]){
      const g=grade(round,picked(f,i,j));assert.equal(g.pass,true,JSON.stringify(g));
    }
    const f0=picked(f,2,5);
    f0.moved.observedAt=Math.round(f0.moved.observedAt*20)/20;
    f0.held.observedAt=Math.round(f0.held.observedAt*20)/20;
    assert.ok(grade(round,f0).pass,'ordinary 50 ms ruler must allow accurate witnesses');
  }
});

test('same timing magnitude on wrong take, outer coincidence, or correct token with stale time are not equivalent evidence',()=>{
  for(const [ids,f] of Object.entries(signs)){
    const r=ROUNDS[ids],yes=picked(f,2,5);
    const wrongClaim=grade(r,{...yes,followingTake:f.held});
    assert.deepEqual(wrongClaim.checks,{claim:false,moved:true,held:true});
    const swapArms=grade(r,{...yes,moved:{...yes.moved,take:f.held},held:{...yes.held,take:f.bound}});
    assert.deepEqual(swapArms.checks,{claim:true,moved:false,held:false}); // identical magnitude/positions, only arm changed
    const ineffective=grade(r,{...yes,held:{take:f.held,token:4,observedAt:f.baseline[3]}});
    assert.deepEqual(ineffective.checks,{claim:true,moved:true,held:false}); // easy unchanged position, not a moving measured region
    const edge=grade(r,{...yes,held:{take:f.held,token:7,observedAt:f.baseline[6]}});
    assert.equal(edge.checks.held,false);
    const stale=grade(r,{...yes,moved:{...yes.moved,observedAt:f.baseline[1]}});
    assert.deepEqual(stale.checks,{claim:true,moved:false,held:true});
    const over=grade(r,{...yes,moved:{...yes.moved,observedAt:yes.moved.observedAt+.091}});
    assert.equal(over.checks.moved,false);
    const inside=grade(r,{...yes,moved:{...yes.moved,observedAt:yes.moved.observedAt+.09}});
    assert.equal(inside.pass,true);
    for(const bad of [null,NaN,Infinity,"2",f.seconds]){
      assert.equal(grade(r,{...yes,moved:{...yes.moved,observedAt:bad}}).checks.moved,false);
    }
  }
  assert.equal(grade(ROUNDS.transfer,picked(signs.guide,2,5)).pass,false);
});

test('separately invited unscored text evidence is raw anonymous timing only; exact solo slice preserves absolute starts',()=>{
  for(const r of Object.values(ROUNDS)){
    const text=textEvidence(r);
    assert.deepEqual(Object.keys(text),['seconds','takes']);
    assert.deepEqual(text.takes.map(x=>x.take),['A','B']);
    for(const x of text.takes){
      assert.deepEqual(Object.keys(x),['take','before','probe']);
      for(const [symbol,planMaker] of [['before',baselinePlan],['probe',changedPlan]])for(const v of ['pulse','token']){
        const p=planMaker(r,{take:x.take});
        assert.deepEqual(x[symbol][v==='token'?'tokens':'pulse'],lane(p,v).map(z=>({id:z.id,at:z.start})));
        assert.deepEqual(planMaker(r,{take:x.take,voice:v}).events,lane(p,v));
      }
    }
    const raw=JSON.stringify(text);
    for(const blocked of ['followingTake','score','witnesses','qualifies','answer','hz','level'])assert.equal(raw.includes(blocked),false);
    assert.throws(()=>changedPlan(r,{take:'reference-answer'}),RangeError);
    assert.throws(()=>baselinePlan(r,{voice:'unknown'}),RangeError);
  }
});

test('first/last actual vocal token attack and release and all prefix/suffix source events are identical in every arm',()=>{
  for(const [id,f] of Object.entries(signs)){
    const r=ROUNDS[id],orig=baselinePlan(r,{take:'A'}), ref=lane(orig,'token');
    const expected= id==='guide' ? [.80,.98,5.59,5.74] : [.72,.89,5.46,5.65];
    assert.deepEqual([ref[0].start,ref[0].end,ref.at(-1).start,ref.at(-1).end],expected);
    const fixed=p=>p.events.filter(x=>x.start<1.25||x.start>=5.0);
    for(const a of [baselinePlan(r,{take:'B'}),changedPlan(r,{take:'A'}),changedPlan(r,{take:'B'})]){
      const voice=lane(a,'token');
      assert.deepEqual(voice[0],ref[0]);
      assert.deepEqual(voice.at(-1),ref.at(-1));
      assert.deepEqual(fixed(a),fixed(orig));
    }
    const solved=picked(f,2,3);
    for(const i of [1,7]){
      assert.equal(grade(r,{...solved,moved:{take:f.bound,token:i,observedAt:f.moved[i-1]}}).checks.moved,false);
      assert.equal(grade(r,{...solved,held:{take:f.held,token:i,observedAt:f.baseline[i-1]}}).checks.held,false);
    }
  }
});
