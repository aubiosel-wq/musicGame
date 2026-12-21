import test from 'node:test';
import assert from 'node:assert/strict';
import {launchJourney} from '../src/adaptive-score-audio.js';
import {BRIEFS, COMMITMENT_CASES, ZONES, barTime, beat, commitmentReady, demoPolicy, evaluateCommitment,
  hz, planCommitmentRequest} from '../src/adaptive-score-model.js';

const station=(id)=>ZONES.find((zone)=>zone.id===id);
const passed=(trace,id)=>evaluateCommitment(trace).checks.find((check)=>check.id===id)?.pass;

test('pure dispatch changes only pending intent and leaves scheduled future section intact',()=>{
  const base={anchor:.17,now:.24,barLength:2.5,next:1,currentState:'tension',pending:null,committed:null,limit:22};
  const first=planCommitmentRequest({...base,place:station('outlook')});
  assert.equal(first.pending.bar,1);
  assert.equal(first.action.replacing,false);
  const next=planCommitmentRequest({...base,now:.38,place:station('shelter'),pending:first.pending});
  assert.equal(next.pending.bar,1);
  assert.equal(next.action.replacing,true);
  assert.deepEqual(next.action.superseded,first.pending);
  assert.equal(next.pending.zone,'shelter');
  assert.equal(first.pending.zone,'outlook');
  const committed=Object.freeze({...next.pending,scheduledAt:1.78});
  const last=planCommitmentRequest({...base,next:2,now:1.83,place:station('bridge'),
    currentState:'calm',pending:null,committed});
  assert.deepEqual(last.action.committed,committed);
  assert.equal(last.action.replacing,false);
  assert.equal(last.pending.bar,2);
  assert.equal(committed.zone,'shelter');
  const already=planCommitmentRequest({...base,next:2,now:1.84,place:station('outlook'),
    currentState:'calm',pending:null,committed});
  assert.equal(already.action.kind,'same');
  assert.equal(already.action.committed.zone,'shelter');
  assert.equal(already.pending,null);
});

function fakeNativeClock(t,brief,policy=demoPolicy(),mode='full'){
  let tick,frame;
  const starts=[],stops=[],gains=[];
  const clock={destination:{},currentTime:0,
    createGain(){
      const level={value:1,setValueAtTime(v,at){gains.push(['set',v,at]);},linearRampToValueAtTime(v,at){gains.push(['ramp',v,at]);},
        exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}};
      return {gain:level,connect(next){return next;},disconnect(){}};
    },
    createOscillator(){
      return {frequency:{value:null},connect(next){return next;},disconnect(){},addEventListener(){},
        start(at){starts.push([this.type,this.frequency.value,at]);},stop(at){stops.push(at);}};
    }
  };
  t.mock.method(globalThis,'setInterval',(callback)=>{tick=callback;return 4105;});
  t.mock.method(globalThis,'clearInterval',()=>{});
  t.mock.method(globalThis,'setTimeout',()=>4106);
  const journey=launchJourney(clock,brief,policy,mode,{onFrame:(value)=>frame=value});
  const anchor=journey.record().anchor;
  const at=(bar)=>barTime(anchor,bar,4*beat(brief));
  return {journey,starts,stops,gains,at,frame:()=>frame,
    move(time){assert.ok(time>=clock.currentTime);clock.currentTime=time;tick();},
    atInput(time){assert.ok(time>=clock.currentTime);clock.currentTime=time;}};
}
const roots=(fixture,bar)=>fixture.starts.filter(([style,frequency,at])=>
  style==='triangle'&&at===fixture.at(bar)&&[34,38,41].some(midi=>frequency===hz(midi))).map(([,f])=>f);

test('cancel happens before scheduling and grader needs elapsed original boundary, not just empty log',t=>{
  const f=fakeNativeClock(t,COMMITMENT_CASES.cancel);
  f.move(.30);
  const first=f.journey.visit('bridge');
  f.move(.48);
  const cancelled=f.journey.visit('outlook');
  assert.equal(first.bar,1);
  assert.equal(cancelled.kind,'cancelled');
  assert.equal(cancelled.superseded.zone,'bridge');
  assert.equal(f.frame().pending,null);
  assert.equal(f.frame().committed,null);
  assert.equal(commitmentReady(f.frame()),false);
  f.move(f.at(1)-.28);
  assert.equal(f.frame().last.zone,'outlook');
  assert.deepEqual(roots(f,1),[hz(41)]);
  f.move(f.at(1)+.10);
  assert.equal(commitmentReady(f.frame()),false);
  f.move(f.at(1)+.17);
  const trace=f.journey.stop();
  assert.equal(commitmentReady(trace),true);
  assert.equal(trace.bars[1].section,'A');
  assert.deepEqual(trace.log,[]);
  assert.equal(evaluateCommitment(trace).passed,true);
  assert.equal(passed({...trace,log:[{zone:'bridge',bar:1,state:'tension',section:'B',at:f.at(1)}]},'witness'),false);
});

test('replacement commits actual shelter, then queues bridge without rewriting prepared notes',t=>{
  const f=fakeNativeClock(t,COMMITMENT_CASES.lock,{...demoPolicy(),fade:.5});
  f.move(.25);
  f.journey.visit('outlook');
  assert.equal(f.journey.visit('shelter').replacing,true);
  assert.equal(f.frame().last.zone,'bridge');
  assert.equal(f.frame().pending.zone,'shelter');
  // No visual frame or interval tick since clicking shelter: input alone must
  // settle the scheduled boundary before accepting the new request.
  f.atInput(f.at(1)-.45);
  const queued=f.journey.visit('bridge');
  assert.equal(queued.committed.zone,'shelter');
  assert.equal(queued.committed.bar,1);
  assert.equal(queued.bar,2);
  assert.equal(f.frame().last.zone,'bridge');
  assert.equal(f.frame().pending.zone,'bridge');
  assert.equal(f.frame().committed.zone,'shelter');
  assert.deepEqual(f.frame().log,[]);
  assert.deepEqual(roots(f,1),[hz(38)]); // outgoing root is MIDI 33
  f.move(f.at(1)+.07);
  assert.equal(f.frame().last.zone,'shelter');
  assert.equal(f.frame().committed,null);
  f.move(f.at(2)-.50);
  assert.equal(f.frame().committed.zone,'bridge');
  assert.equal(commitmentReady(f.frame()),false);
  f.move(f.at(2)+.17);
  const trace=f.journey.stop();
  assert.equal(commitmentReady(trace),true);
  assert.deepEqual(trace.log.map(({zone,bar,section})=>[zone,bar,section]),[['shelter',1,'A'],['bridge',2,'B']]);
  assert.equal(evaluateCommitment(trace).passed,true);
  const foils=[
    {id:'locked',requests:[...trace.requests.slice(0,2),{...trace.requests[2],at:f.at(1)}]},
    {id:'locked',requests:[...trace.requests.slice(0,2),{...trace.requests[2],committed:null}]},
    {id:'replacement',requests:[trace.requests[0],{...trace.requests[1],replacing:false},trace.requests[2]]},
    {id:'witness',log:[{...trace.log[0],zone:'outlook'},trace.log[1]]},
  ];
  for(const {id,...foil} of foils)assert.equal(passed({...trace,...foil},id),false,id);
  assert.equal(evaluateCommitment({...trace,mode:'vertical'}).passed,false);
  assert.equal(evaluateCommitment({...trace,policy:{...trace.policy,fade:0}}).passed,false);
});

test('stop freezes the evidence horizon and cannot credit later scheduled audio as reached',t=>{
  const f=fakeNativeClock(t,COMMITMENT_CASES.lock);
  f.move(.25);
  f.journey.visit('outlook');
  f.journey.visit('shelter');
  f.move(f.at(1)-.6);
  f.journey.visit('bridge');
  const stopped=f.journey.stop();
  assert.equal(stopped.committed.zone,'shelter');
  assert.equal(stopped.pending.zone,'bridge');
  assert.equal(stopped.bars.length,1);
  assert.deepEqual(stopped.log,[]);
  f.move(f.at(2)+.17);
  assert.deepEqual(f.journey.record(),stopped);
  assert.deepEqual(f.journey.stop(),stopped);
  assert.equal(f.journey.visit('bridge'),null);
  assert.equal(commitmentReady(stopped),false);
  assert.equal(evaluateCommitment(stopped).passed,false);
});

test('ordinary task keeps its original tighter commitment lookahead and public trace shape',t=>{
  const f=fakeNativeClock(t,BRIEFS.guided);
  f.move(.06);
  f.move(.25);
  f.journey.visit('bridge');
  f.move(f.at(1)-.6);
  assert.equal(f.frame().queued,'bridge');
  assert.deepEqual(roots(f,1),[]);
  f.move(f.at(1)-.095);
  assert.deepEqual(roots(f,1),[hz(41),hz(34)]);
  f.move(f.at(1)+.03);
  const trace=f.journey.stop();
  assert.deepEqual(Object.keys(trace),['anchor','brief','policy','mode','log']);
  assert.deepEqual(Object.keys(trace.log[0]),['state','bar','at','zone','section','fadeSec']);
});
