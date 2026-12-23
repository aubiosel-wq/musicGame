import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CASES, gradeFermata, makeFermataPlan, renderFermataPcm
} from '../src/fermata-bridge-model.js';

const right = {
  guide: {cut:3,prep:4,entry:5},
  transfer: {cut:2,prep:5,entry:6}
};
const incorrect = {pass:false,checks:{cut:false,prep:false,entry:false}};
const correct = {pass:true,checks:{cut:true,prep:true,entry:true}};
const frozenShape = c => [c.id,c.slotFrames,c.end,c.pitches];

test('authored case slots and source pitches are fixed and immutable', () => {
  assert.deepEqual(CASES.map(frozenShape), [
    ['guide',7200,9,[60,67]],['transfer',5760,10,[62,69]]
  ]);
  assert.ok(Object.isFrozen(CASES));
  for (const c of CASES) {
    assert.ok(Object.isFrozen(c));
    assert.ok(Object.isFrozen(c.pitches));
    assert.ok(c.label.length > 4 && c.brief.length > 10);
  }
});

test('cutoff, silent prep and independent restart return separate score checks', () => {
  assert.deepEqual(gradeFermata('guide',right.guide), correct);
  assert.deepEqual(gradeFermata('transfer',right.transfer), correct);
  for (const [key,input] of Object.entries({cut:2,prep:3,entry:6})) {
    const checks = {cut:true,prep:true,entry:true,[key]:false};
    assert.deepEqual(gradeFermata('guide',{...right.guide,[key]:input}), {pass:false,checks});
  }
  assert.deepEqual(gradeFermata('transfer',{cut:2,prep:5,entry:null}),
    {pass:false,checks:{cut:true,prep:true,entry:false}});
  assert.deepEqual(gradeFermata('guide',{...right.guide,entry:'5'}),
    {pass:false,checks:{cut:true,prep:true,entry:false}});
});

test('bounded exhaustive oracle finds one grading solution and ordered audio alternatives per ticket', () => {
  const input=[null,...Array.from({length:13},(_,i)=>i)];
  let graded=0;
  const counts=[];
  for (const [caseId,end,framePerSlot] of [['guide',9,7200],['transfer',10,5760]]) {
    const expected=Object.values(right[caseId]);
    let audible=0, accepted=0;
    for (const cut of input) for (const prep of input) for (const entry of input) {
      const d={cut,prep,entry};
      const result=gradeFermata(caseId,d);
      const inferred=[cut,prep,entry].map((x,i)=>x===expected[i]);
      assert.deepEqual(Object.values(result.checks), inferred);
      assert.equal(result.pass,inferred.every(Boolean));
      accepted += Number(result.pass); graded++;
      const plan=makeFermataPlan(caseId,d);
      const ordered=Object.values(d).every(Number.isInteger) && [cut,prep-cut,entry-prep,end-entry].every(x=>x>0);
      assert.equal(Boolean(plan),ordered);
      if (plan) {
        audible++;
        assert.equal(plan.events[0].endFrame,cut*framePerSlot);
        assert.equal(plan.events[1].startFrame,entry*framePerSlot);
      }
    }
    counts.push([accepted,audible]);
  }
  assert.equal(graded,5488);
  assert.deepEqual(counts,[[1,56],[1,84]]);
});

test('case outputs contain exactly two bounded half-open audio lanes and no prep event', () => {
  assert.deepEqual(makeFermataPlan('guide',right.guide),{rate:48000,frames:64800,events:[
    {startFrame:0,endFrame:21600,midi:60},
    {startFrame:36000,endFrame:64800,midi:67}
  ]});
  const plan=makeFermataPlan('transfer',right.transfer);
  assert.deepEqual(plan,{rate:48000,frames:57600,events:[
    {startFrame:0,endFrame:11520,midi:62},
    {startFrame:34560,endFrame:57600,midi:69}
  ]});
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.events) && plan.events.every(Object.isFrozen));
  // Valid but wrong timing changes only the requested physical boundary.
  assert.deepEqual(makeFermataPlan('transfer',{cut:3,prep:5,entry:6}).events[0],
    {startFrame:0,endFrame:17280,midi:62});
});

test('equal audible evidence cannot validate hidden early preparation', () => {
  const reference = renderFermataPcm(makeFermataPlan('transfer',right.transfer));
  for (const early of [3,4]) {
    const d = {...right.transfer,prep:early};
    assert.deepEqual(gradeFermata('transfer',d),{pass:false,checks:{cut:true,prep:false,entry:true}});
    const foil = renderFermataPcm(makeFermataPlan('transfer',d));
    assert.deepEqual(foil,reference);
    assert.notEqual(foil,reference);
  }
});

test('sample oracle checks bounded envelope and complete silence through cut, prep and restart boundary', () => {
  let checked=0;
  for (const [caseId,frames,cut,entry,hz1,hz2] of [
    ['guide',64800,21600,36000,261.6255653005986,391.99543598174927],
    ['transfer',57600,11520,34560,293.6647679174076,440]
  ]) {
    const pcm = renderFermataPcm(makeFermataPlan(caseId,right[caseId]));
    assert.ok(pcm instanceof Float32Array);
    assert.equal(pcm.length,frames);
    for (let j=0; j<frames; j++) {
      const start=j<cut?0:entry, end=j<cut?cut:frames;
      const expected=j>=cut&&j<entry?0:
        0.16*Math.min(1,(j-start)/96,(end-j-1)/96)*
        Math.sin((j-start)/(48000/(j<cut?hz1:hz2))*Math.PI*2);
      assert.ok(Math.abs(pcm[j]-expected)<9e-9, `${caseId} frame ${j}`);
      checked++;
    }
    assert.equal(pcm[cut-1],0);
    assert.equal(pcm[cut],0);
    assert.equal(pcm[entry-1],0);
    assert.equal(pcm[entry],0);
    assert.ok(pcm[entry+1]>0);
    assert.equal(pcm[frames-1],0);
    assert.ok(pcm.slice(cut,entry).every(v=>Object.is(v,0)));
    assert.ok(pcm.slice(0,cut).some(v=>v<-.15));
    assert.ok(pcm.slice(entry).some(v=>v>.15));
  }
  assert.equal(checked,122400);
});

test('unbounded buffers, non-owned/accessor fields and malformed or unordered drafts are rejected', () => {
  const trap=()=>{throw new Error('getter should not be read');};
  const accessor={...right.guide};
  Object.defineProperty(accessor,'cut',{get:trap,enumerable:true});
  for (const d of [undefined,null,{},[3,4,5],{...right.guide,other:1},
    Object.create(right.guide),accessor]) {
    assert.deepEqual(gradeFermata('guide',d),incorrect);
    assert.equal(makeFermataPlan('guide',d),null);
  }
  assert.deepEqual(gradeFermata('constructor',right.guide),incorrect);
  assert.equal(makeFermataPlan('unknown',right.guide),null);
  for (const draft of [
    {...right.guide,cut:0},{...right.guide,cut:4},{...right.guide,prep:5},
    {...right.guide,entry:9},{...right.guide,entry:4.5},
    {...right.guide,prep:Infinity},{...right.guide,entry:Number.MAX_SAFE_INTEGER},
    {...right.guide,entry:'5'}
  ]) assert.equal(makeFermataPlan('guide',draft),null);
  const plan=makeFermataPlan('guide',right.guide);
  for (const forged of [null,{...plan,frames:2**31},{...plan,rate:44100},
    {...plan,events:[{...plan.events[0],midi:65},plan.events[1]]},
    {...plan,events:[plan.events[0],{...plan.events[1],startFrame:22000}]},
    {...plan,events:[{...plan.events[0],endFrame:22290},plan.events[1]]}
  ]) assert.equal(renderFermataPcm(forged),null);
  const events=[...plan.events];
  Object.defineProperty(events,'1',{get:trap});
  assert.equal(renderFermataPcm({...plan,events}),null);
});
