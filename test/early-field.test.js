import test from 'node:test';
import assert from 'node:assert/strict';
import { LABS, WALLS, TREATMENTS, startDraft, calculate, grade, listenPlan, SOUND_SPEED } from '../src/early-field-model.js';
import { excitation } from '../src/early-field-audio.js';
const {guide,transfer}=LABS;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
const goodG={seat:1,wall:{west:'felt',east:'hard',near:'panel',far:'hard'}};
const goodT={seat:0,wall:{west:'hard',east:'hard',near:'hard',far:'felt'}};
test('direct and image distances agree with every reflected two-leg route',()=>{
  for(const lab of [guide,transfer]){
    const s=calculate(lab,startDraft(lab));
    close(s.direct.range,1.5);close(s.direct.arrival,1.5/SOUND_SPEED);
    for(const e of s.echoes){
      assert.ok(e.arrival>s.direct.arrival);
      const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
      close(e.range,distance(e.origin,e.touch)+distance(e.touch,e.seat));
      close(e.gain/s.direct.gain,e.relative);close(e.delay,e.arrival-s.direct.arrival);
    }
    close(s.wet,Math.sqrt(s.echoes.reduce((n,e)=>n+e.relative**2,0)));
  }
  assert.deepEqual([guide,transfer].map(l=>calculate(l,startDraft(l)).echoes[0].id),['west','far']);
});
test('exhaustive authored grid admits genuinely different accepted plans in each room',()=>{
  const success=[];
  for(const lab of [guide,transfer]){
    let passed=[];
    for(const seat of lab.seats.keys())for(const a of Object.keys(TREATMENTS))for(const b of Object.keys(TREATMENTS))for(const c of Object.keys(TREATMENTS))for(const d of Object.keys(TREATMENTS)){
      const wall=Object.fromEntries(WALLS.map((k,i)=>[k,[a,b,c,d][i]])),q=grade(lab,{seat,wall});
      if(q.pass)passed.push({seat,wall});
    }
    assert.ok(new Set(passed.map(x=>x.seat)).size>=3);success.push(passed.length);
    assert.equal(grade(lab,startDraft(lab)).pass,false);
  }
  assert.deepEqual(success,[4,14]);
});
test('independent range continuity, early return, wet bound and budget checks reject meaningful counterexamples',()=>{
  const choice=(lab,d,rule)=>grade(lab,d).rules.find(r=>r.id===rule).pass;
  assert.equal(grade(guide,goodG).pass,true);assert.equal(grade(transfer,goodT).pass,true);
  assert.equal(choice(transfer,{...goodT,seat:3},'direct'),false);
  assert.equal(choice(transfer,{...goodT,wall:{...goodT.wall,far:'hard'}},'early'),false);
  assert.equal(choice(guide,{seat:0,wall:{west:'felt',east:'hard',near:'hard',far:'hard'}},'early'),true);
  assert.equal(choice(guide,{seat:0,wall:{west:'felt',east:'hard',near:'hard',far:'hard'}},'wet'),false);
  assert.equal(choice(transfer,{seat:0,wall:{...goodT.wall,east:'felt'}},'budget'),false);
});
test('mode and time expansion never alter gain, pan or the preserved direct arrival path',()=>{
  for(const [lab,d] of [[guide,goodG],[transfer,goodT]]){
    const dry=listenPlan(lab,d,'direct'),wet=listenPlan(lab,d,'wet'),mix=listenPlan(lab,d,'mix'),slowed=listenPlan(lab,d,'mix',true);
    assert.deepEqual([dry.events.length,wet.events.length,mix.events.length],[3,12,15]);
    assert.deepEqual(mix.events.filter(e=>e.id==='direct'),dry.events);assert.deepEqual(mix.events.filter(e=>e.id!=='direct'),wet.events);
    for(const e of slowed.events){const parent=mix.events.find(k=>k.id===e.id&&k.repetition===e.repetition),offset=e.repetition*.45;
      close((e.at-offset)/8,parent.at-offset);close(e.gain,parent.gain);close(e.pan,parent.pan);
    }
    close(dry.events[0].at,listenPlan(lab,startDraft(lab),'direct').events[0].at);
  }
});
test('excitation is one original, finite, safely bounded digital pulse, not an SPL calibration',()=>{
  const wave=excitation();
  assert.equal(wave.length,1488);assert.equal(wave[0],0);assert.equal(wave.at(-1),0);
  assert.ok(wave.some(v=>Math.abs(v)>.1));assert.ok(wave.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
  assert.deepEqual(excitation(),wave);
});
