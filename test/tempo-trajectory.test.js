import test from 'node:test';
import assert from 'node:assert/strict';
import {MIN_BPM,MAX_BPM,makeTempoMap,makeRehearsal,tempoAudioPlan,gradeEntries} from '../src/tempo-trajectory-model.js';
import {tempoEntryTarget} from '../src/tempo-trajectory-scene.js';

test('closed-form integral equals endpoint-mean period and integrates smoothly through knots',()=>{
  const chart=[{beat:0,bpm:60},{beat:4,bpm:120},{beat:8,bpm:80}];
  const tempo=makeTempoMap(chart);
  assert.equal(tempo.timeAt(4),3);
  assert.equal(tempo.timeAt(8),5.5);
  assert.ok(Math.abs(tempo.timeAt(2)-(1.5+1/Math.PI))<1e-12);
  for(const {beat,bpm} of chart){
    assert.ok(Math.abs(tempo.bpmAt(beat)-bpm)<1e-9);
    if(beat>0&&beat<8){
      const eps=1e-5;
      const deriv=(tempo.timeAt(beat+eps)-tempo.timeAt(beat-eps))/(2*eps);
      assert.ok(Math.abs(deriv-tempo.periodAt(beat))<1e-8);
      assert.ok(Math.abs((tempo.periodAt(beat+eps)-tempo.periodAt(beat))/eps)<1e-5);
      assert.ok(Math.abs((tempo.periodAt(beat)-tempo.periodAt(beat-eps))/eps)<1e-5);
    }
  }
});
test('both real contours invert precisely and stay within declared BPM domain',()=>{
  for(const id of ['guided','transfer']){
    const {map}=makeRehearsal(id);
    assert.equal(map.beatAt(-1),0);assert.equal(map.beatAt(1e4),18);
    assert.equal(map.timeAt(-1),0);assert.equal(map.timeAt(1e4),map.duration);
    assert.ok(Number.isNaN(map.timeAt(NaN))&&Number.isNaN(map.beatAt(Infinity)));
    for(let k=0;k<=900;k++){
      const beat=k/50,bpm=map.bpmAt(beat);
      assert.ok(bpm>=MIN_BPM&&bpm<=MAX_BPM);
      assert.ok(Math.abs(beat-map.beatAt(map.timeAt(beat)))<1e-9);
    }
  }
  assert.throws(()=>makeTempoMap([{beat:0,bpm:1},{beat:6,bpm:84}]),RangeError);
  assert.throws(()=>makeTempoMap([{beat:0,bpm:92},{beat:0,bpm:84}]),RangeError);
  assert.throws(()=>makeTempoMap([{beat:0,bpm:92},{beat:19,bpm:84}]),RangeError);
});
test('guided first accelerates; the held-out first decelerates then reverses and changes target positions',()=>{
  const guide=makeRehearsal('guided'),newScene=makeRehearsal('transfer');
  const intervals=(scene)=>Array.from({length:17},(_,i)=>scene.map.timeAt(i+1)-scene.map.timeAt(i));
  const g=intervals(guide),f=intervals(newScene);
  assert.ok(g[0]>g[1]&&g[1]>g[2]&&g[2]>g[3]);
  assert.ok(f[0]<f[1]&&f[1]<f[2]&&f[2]<f[3]);
  assert.ok(f[7]>f[8]&&f[8]>f[9]);
  assert.notDeepEqual(guide.targetTimes.map(x=>x.beat),newScene.targetTimes.map(x=>x.beat));
  assert.ok(newScene.targetTimes.every(({beat},i,beats)=>i===0||beat-beats[i-1].beat>1));
});
test('audio accompaniment, half-beat cue and target pulse lie on the same analytic beat map',()=>{
  for(const id of ['guided','transfer']){
    const rehearsal=makeRehearsal(id),plan=tempoAudioPlan(rehearsal);
    assert.equal(plan.duration,rehearsal.map.timeAt(18));
    assert.equal(plan.events.filter(({kind})=>kind==='cue').length,6);
    assert.equal(plan.events.filter(({kind})=>kind==='count').length,2);
    for(const event of plan.events)assert.equal(event.at,rehearsal.map.timeAt(event.beat));
    for(const {beat,seconds} of rehearsal.targetTimes){
      assert.ok(plan.events.some(e=>e.beat===beat-1&&e.kind==='cue'));
      assert.ok(plan.events.some(e=>e.beat===beat-.5&&e.kind==='cue'));
      assert.ok(plan.events.some(e=>e.beat===beat&&['pulse','downbeat'].includes(e.kind)&&e.at===seconds));
    }
  }
});
test('phrase grading is signed; assigns once; separates duplicate/outside inputs from misses',()=>{
  const round=makeRehearsal('guided'),[a,b,c]=round.targetTimes.map(({seconds})=>seconds);
  const outcome=gradeEntries(round,[.1,a-.18,a,b+.17,b+.7,NaN]);
  assert.deepEqual(outcome.phrases.map(({state,offsetMs})=>[state,offsetMs]),[['early',-180],['late',170],['missed',null]]);
  assert.deepEqual(outcome.extras.map(({reason})=>reason),['outside','duplicate','outside']);
  assert.equal(outcome.missed,1);assert.equal(outcome.accepted,2);assert.equal(outcome.onTime,0);assert.equal(outcome.passed,false);
  const fresh=gradeEntries(round,[c-.029,a+.012,b]);
  assert.equal(fresh.passed,true);assert.equal(fresh.onTime,3);
  assert.deepEqual(fresh.phrases.map(({offsetMs})=>offsetMs),[12,0,-29]);
  const boundaries=gradeEntries(round,round.targetTimes.map(({seconds,window})=>seconds+window));
  assert.equal(boundaries.passed,true);
});
test('3D entry pad stays in bounds on narrow and wide renderers',()=>{
  for(const [w,h] of [[290,175],[365,220],[843,370]]){
    const {x,y,r,ry}=tempoEntryTarget(w,h);
    assert.ok(r>=22&&ry>=22&&x-r>=0&&x+r<=w&&y-ry>=0&&y+ry<=h);
  }
});
