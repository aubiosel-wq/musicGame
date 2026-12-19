import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,publicMeta,newDraft,put,grade,evidenceOptions,auditionPlan,symbolicEvidence} from '../src/cadence-workshop-model.js';

const KEY={
  guide:{tickMs:240,ticks:32,meter:4,goal:16,tonic:48,later:24,
    takes:{a:{actual:16,outcome:'deceptive',grouping:'backward',dyad:[57,72]},b:{actual:24,outcome:'evaded',grouping:'forward',dyad:[57,76]}}},
  transfer:{tickMs:310,ticks:24,meter:3,goal:12,tonic:51,later:18,
    takes:{a:{actual:18,outcome:'evaded',grouping:'forward',dyad:[51,82]},b:{actual:12,outcome:'deceptive',grouping:'backward',dyad:[48,75]}}},
};
const mark=(id,d,marker,tick)=>put(id,d,{kind:'marker',marker,tick});
const bind=(id,d,voice,edge,eventId)=>put(id,d,{kind:'evidence',voice,edge,eventId});
function solve(id,take){
  const f=KEY[id],s=f.takes[take];let d=newDraft(id,take);
  d=mark(id,d,'promised',f.goal);
  d=mark(id,d,'actual',s.actual);
  d=put(id,d,{kind:'outcome',outcome:s.outcome});
  d=put(id,d,{kind:'grouping',grouping:s.grouping});
  for(const [role,prefix] of [['bass','b'],['soprano','s']]){
    d=bind(id,d,role,'before',prefix+(prefix==='b'?3:7));
    d=bind(id,d,role,'at',prefix+(prefix==='b'?4:8));
  }
  return d;
}
const frame=(id,take,part='all')=>auditionPlan(id,{take,part}).events;
const at=(events,tick)=>events.filter(n=>n.at<=tick&&n.endTick>tick);
const roleCount=(e,r)=>e.filter(x=>x.role===r).length;

test('public score clock and draft are neutral across takes and omit classification, raw pitches and hidden gold',()=>{
  for(const [id,f] of Object.entries(KEY)){
    const m=publicMeta(CASES[id]);
    assert.deepEqual([m.meter,m.barCount,m.tickCount,m.tickMs,m.seconds],[f.meter,4,f.ticks,f.tickMs,f.ticks*f.tickMs/1000]);
    assert.deepEqual(m.ticks.map(t=>[t.tick,t.startMs]),Array.from({length:f.ticks},(_,i)=>[i,i*f.tickMs]));
    assert.deepEqual(m.takes.map(t=>t.id),['a','b']);
    assert.doesNotMatch(JSON.stringify(m),/"(?:promised|actual|grouping|outcome|midi|notes?|answers?|source|evidence)":/);
    assert.equal(publicMeta(id),m);assert.ok(Object.isFrozen(m.ticks[0]));
    assert.deepEqual(Object.values(newDraft(id)).slice(2),Array(8).fill(null));
  }
});
test('all four original score timelines have equal counts, preserve score windows and validate independent absolute pitches',()=>{
  for(const [id,f] of Object.entries(KEY))for(const [take,t] of Object.entries(f.takes)){
    const e=frame(id,take);
    assert.equal(e.length,40);
    assert.deepEqual(['bass','soprano','inner'].map(role=>roleCount(e,role)),[8,16,16]);
    assert.deepEqual(at(e,f.goal).filter(n=>['bass','soprano'].includes(n.role)).map(n=>n.midi),t.dyad);
    for(const n of e){
      assert.deepEqual([n.scoreStartMs,n.scoreEndMs,n.startMs,n.endMs],[n.at*f.tickMs,n.endTick*f.tickMs,n.at*f.tickMs,n.endTick*f.tickMs]);
      assert.equal(n.hz,440*2**((n.midi-69)/12));
    }
    assert.equal(new Set(e.map(n=>n.id)).size,e.length);
  }
});
test('guide shares entire bass and inner support even though first V7→vi is grouped in opposite directions',()=>{
  const a=frame('guide','a'),b=frame('guide','b');
  assert.deepEqual(a.filter(e=>e.role!=='soprano'),b.filter(e=>e.role!=='soprano'));
  assert.deepEqual(at(a,15).map(e=>e.midi),[55,62,65,71]);
  assert.deepEqual(at(a,16).filter(e=>e.role!=='soprano').map(e=>e.midi),[57,60,64]);
  assert.deepEqual(at(b,16).filter(e=>e.role!=='soprano').map(e=>e.midi),[57,60,64]);
  const a17=at(a,17).find(n=>n.role==='soprano'),b17=at(b,17).find(n=>n.role==='soprano');
  assert.equal(a17.midi,b17.midi);assert.equal(a17.at,16);assert.equal(b17.at,17);
  assert.equal(grade('guide',solve('guide','a')).pass,true);
  assert.equal(grade('guide',solve('guide','b')).pass,true);
});
test('held-out case changes key, meter, category order and harmonic shortcut; tonic at first cue does not certify closure',()=>{
  const a=at(frame('transfer','a'),12),b=at(frame('transfer','b'),12);
  assert.deepEqual(a.filter(n=>n.role!=='soprano').map(n=>n.midi),[51,55,63]);
  assert.deepEqual(b.filter(n=>n.role!=='soprano').map(n=>n.midi),[48,56,63]);
  assert.equal(a.find(n=>n.role==='soprano').midi,82);
  assert.equal(b.find(n=>n.role==='soprano').midi,75);
  const aClosure=at(frame('transfer','a'),18),bClosure=at(frame('transfer','b'),18);
  assert.deepEqual(aClosure.map(n=>n.midi),[51,75,55,58]);
  assert.deepEqual(aClosure.map(({id,...sound})=>sound),bClosure.map(({id,...sound})=>sound));
  assert.equal(grade('transfer',solve('transfer','a')).pass,true);
  assert.equal(grade('transfer',solve('transfer','b')).pass,true);
});
test('all four signed solutions pass but the result reveals no true values and is not a hearing certificate',()=>{
  for(const [id,f] of Object.entries(KEY))for(const take of Object.keys(f.takes)){
    const d=solve(id,take),g=grade(id,d,{evidence:'playback-comparison'});
    assert.ok(g.pass);assert.equal(g.caseId,id);assert.equal(g.take,take);
    assert.equal(g.hearingVerified,false);assert.equal(g.performanceMeasured,false);assert.equal(g.evidence,'playback-comparison');
    assert.ok(Object.isFrozen(g.checks));assert.equal(Object.values(g.checks).every(v=>v===true),true);
    assert.deepEqual(Object.keys(g).sort(),['caseId','checks','evidence','hearingVerified','pass','performanceMeasured','take']);
  }
});
test('the two timeline markers can lawfully coincide without implying authentic closure or mutating the other marker',()=>{
  const trueDeception=solve('guide','a');
  assert.equal(trueDeception.promised,trueDeception.actual);assert.equal(grade('guide',trueDeception).pass,true);
  const moved=mark('guide',trueDeception,'promised',24);
  assert.equal(moved.actual,16);assert.equal(moved.promised,24);
  assert.deepEqual([grade('guide',moved).checks.promised,grade('guide',moved).checks.actual],[false,true]);
  const wrongClosure=mark('guide',solve('guide','b'),'actual',16),checked=grade('guide',wrongClosure);
  assert.deepEqual([checked.pass,checked.checks.promised,checked.checks.actual,checked.checks.grouping],[false,true,false,true]);
});
test('outcome and backward/forward observation are authored separately; correct note IDs do not repair either',()=>{
  const w=solve('guide','b');
  const wrongOutcome=put('guide',w,{kind:'outcome',outcome:'deceptive'});
  const wrongGrouping=put('guide',w,{kind:'grouping',grouping:'backward'});
  for(const [d,bad] of [[wrongOutcome,'outcome'],[wrongGrouping,'grouping']]){
    const g=grade('guide',d);
    assert.equal(g.checks[bad],false);
    assert.equal(g.checks.bassTrajectory,true);assert.equal(g.checks.sopranoTrajectory,true);assert.equal(g.pass,false);
  }
});
test('trajectory source IDs must actually straddle the promised position and preserve voice identity',()=>{
  for(const [id,f] of Object.entries(KEY))for(const take of Object.keys(f.takes)){
    const correct=solve(id,take),bad=bind(id,correct,'bass','at','b5');
    assert.equal(grade(id,bad).checks.bassTrajectory,false);
    assert.equal(grade(id,bad).checks.sopranoTrajectory,true);
    assert.strictEqual(bind(id,correct,'soprano','at','b4'),correct);
    const own=frame(id,take);
    for(const [j,role] of ['bass','soprano'].entries()){
      const start=own.find(n=>n.id===correct[role+'Before']),end=own.find(n=>n.id===correct[role+'At']);
      assert.equal(start.endTick,f.goal);assert.equal(end.at,f.goal);assert.equal(end.role,role);
      assert.equal(end.midi,f.takes[take].dyad[j]);assert.notEqual(end.id,start.id);
    }
  }
});
test('last held bass continues through the later postcadential upper sound rather than producing a generated attack',()=>{
  for(const [id,f] of Object.entries(KEY))for(const take of ['a','b']){
    const bass=frame(id,take,'bass'),later=bass.at(-1);
    assert.deepEqual([later.id,later.midi,later.at,later.endTick],['b7',f.tonic,f.later,f.ticks]);
    assert.equal(bass.filter(n=>n.at>=f.later).length,1);
    const changed=frame(id,take,'soprano').some(n=>n.at>f.later&&n.at<f.ticks); assert.ok(changed);
  }
});
test('isolated source plans preserve full original coordinates and partial clips do not forge source attacks',()=>{
  for(const [id,f] of Object.entries(KEY))for(const take of ['a','b']){
    const all=frame(id,take);
    for(const part of ['bass','soprano'])assert.deepEqual(frame(id,take,part),all.filter(n=>n.role===part));
    const startTick=f.goal-1,endTick=f.goal+2,
      clip=auditionPlan(id,{take,part:'bass',startTick,endTick});
    const fall=clip.events[0];
    assert.equal(clip.originMs,startTick*f.tickMs);assert.equal(clip.durationMs,3*f.tickMs);
    assert.equal(fall.id,'b3');assert.equal(fall.startMs,0);assert.equal(fall.scoreStartMs,fall.at*f.tickMs);
    assert.ok(fall.scoreStartMs<clip.originMs);
    const second=clip.events[1];assert.equal(second.id,'b4');assert.equal(second.startMs,f.tickMs);assert.equal(second.scoreStartMs,f.goal*f.tickMs);
    assert.ok(clip.events.every(e=>e.startMs>=0&&e.endMs<=clip.durationMs));
  }
});
test('raw score is opt-in data, event selection labels remain pitch-free, and no answer stroke is hidden in them',()=>{
  const before=evidenceOptions('guide','b','soprano');
  assert.equal(before.length,16);
  assert.ok(before.every(x=>Object.keys(x).sort().join(',')==='at,end,endMs,id,label,startMs'));
  assert.doesNotMatch(JSON.stringify(before),/E5|C5|evaded|deceptive|promised/);
  const shown=symbolicEvidence('guide','b');
  assert.equal(shown.hearingVerified,false);assert.equal(shown.evidence,'notated');
  assert.deepEqual(shown.events,frame('guide','b'));
  assert.equal(shown.events.find(n=>n.id==='s8').note,'E5');
  assert.deepEqual(Object.keys(shown).sort(),['caseId','events','evidence','hearingVerified','take']);
  assert.throws(()=>evidenceOptions('guide','a','guess'),/voice/);
});
test('sparse and forged drafts, foreign case, and invalid or empty scopes cannot supply evidence',()=>{
  const d=solve('guide','a');
  assert.equal(grade('transfer',d).checks.integrity,false);
  assert.equal(grade('guide',{...d,raw:true}).pass,false);
  assert.equal(grade('guide',put('guide',d,{kind:'marker',marker:'promised',tick:null})).checks.complete,false);
  assert.strictEqual(mark('guide',d,'promised',32),d);assert.strictEqual(bind('guide',d,'bass','at','x'),d);
  for(const range of [{startTick:0,endTick:0},{startTick:-1,endTick:8},{endTick:33},{part:'inner'}])
    assert.throws(()=>auditionPlan('guide',range),/scope/);
  assert.throws(()=>newDraft('guide','c'),/take/);
});
