'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {BUDGET_MS,TimingUnavailable,neutralLeadMs,observedErrorMs,timingWithinBudget,waitForDispatch}=require('../qa/first-player-native-driver.cjs');

test('timing gate keeps the original absolute 22 ms boundary and rejects unobserved stamps',()=>{
 assert.equal(BUDGET_MS,22);
 for(const t of [.022,-.022,.021999,-.021999])assert.equal(timingWithinBudget(0,t),true);
 for(const t of [.022001,-.022001,null,NaN,Infinity])assert.equal(timingWithinBudget(0,t),false);
 assert.equal(observedErrorMs(0,.022001),22.001);
 assert.equal(observedErrorMs(4,null),null);
});
test('lead is independently estimated as the median of five trusted neutral observations, bounded',()=>{
 assert.equal(neutralLeadMs([900,5,-50,4,6]),5);
 assert.equal(neutralLeadMs([90,70,80,150,110]),50);
 assert.equal(neutralLeadMs([-90,-70,-80,-150,110]),0);
 assert.throws(()=>neutralLeadMs([1,2,3,4]),TimingUnavailable);
 assert.throws(()=>neutralLeadMs([1,2,3,null,5]),TimingUnavailable);
});
function fixture({origin=15,rtt=4}={}){
 let now=0,calls=0;
 const sleep=async ms=>{now+=Math.ceil(ms);};
 const read=async()=>{calls++;now+=rtt;return origin+(now-rtt/2)/1000;};
 return {opts:{now:()=>now,sleep},read,get calls(){return calls;}};
}
test('bridge brackets sample time halfway through the round-trip and resamples near the action',async()=>{
 const f=fixture({rtt:12});
 const result=await waitForDispatch(f.read,15.440,5,f.opts);
 assert.ok(f.calls>1);
 assert.equal(result.clockRttMs,12);
 assert.ok(Math.abs(f.opts.now()-435)<=1.01);
 assert.ok(Math.abs(result.dispatchDriftMs)<=1.01);
});
test('bridge does not stall indefinitely if the native audio clock cannot be sampled',async()=>{
 const f=fixture();
 await assert.rejects(()=>waitForDispatch(async()=>null,15.4,5,f.opts),TimingUnavailable);
 assert.ok(f.opts.now()>=5500&&f.opts.now()<=5504);
});

function steppedClock(samples){
 let tick=0,index=0;
 const opts={now:()=>tick,sleep:async ms=>{tick+=Math.ceil(ms);}};
 const read=async()=>{
  const spec=samples[Math.min(index++,samples.length-1)],before=tick;
  tick+=spec.rtt;
  return spec.suspended?null:15+(before+(spec.at??spec.rtt/2)+(spec.shift??0))/1000;
 };
 return {opts,read,get count(){return index;}};
}
test('late asymmetric 42 ms round-trip cannot replace a recent tight bracket',async()=>{
 const clock=steppedClock([{rtt:2},{rtt:42,at:0}]);
 const result=await waitForDispatch(clock.read,15.160,0,clock.opts);
 assert.equal(clock.count,2);
 assert.equal(result.clockRttMs,2);
 assert.equal(result.lastClockRttMs,42);
 assert.ok(result.anchorAgeMs<=180);
 assert.ok(Math.abs(clock.opts.now()-160)<=1.01);
});
test('a wide read beyond the freshness bound cannot revive a stale tight bracket',async()=>{
 const clock=steppedClock([{rtt:2},{rtt:210,at:0},{rtt:42,at:0}]);
 await assert.rejects(()=>waitForDispatch(clock.read,15.165,0,clock.opts),TimingUnavailable);
});
test('a stopped clock clears old anchors and a new narrow phase can be used after resume',async()=>{
 const clock=steppedClock([{rtt:2},{rtt:12,suspended:true},{rtt:4,shift:-50}]);
 const result=await waitForDispatch(clock.read,15.160,0,clock.opts);
 assert.ok(clock.count>=3);
 assert.equal(result.clockRttMs,4);
 assert.ok(Math.abs(clock.opts.now()-210)<=1.01);
});
test('a narrow measurement showing an actual time discontinuity supersedes older clock offset',async()=>{
 const clock=steppedClock([{rtt:2},{rtt:4,shift:-50}]);
 const result=await waitForDispatch(clock.read,15.160,0,clock.opts);
 assert.equal(result.clockRttMs,4);
 assert.ok(Math.abs(clock.opts.now()-210)<=1.01);
});
test('opt-in prewake absorbs a coarse timer overrun and yields until the unchanged deadline',async()=>{
 async function run(cooperativeFinalWake){
  let tick=0;
  const sleeps=[], yields=[];
  const result=await waitForDispatch(async()=>{
   tick+=4;
   return 15+(tick-2)/1000;
  },15.044,4,{
   cooperativeFinalWake,now:()=>tick,
   sleep:async ms=>{sleeps.push(ms);tick+=ms+10;},
   yieldTurn:async()=>{yields.push(tick);tick+=1;},
  });
  return {result,sleeps,yields,tick};
 }
 const legacy=await run(false),cooperative=await run(true);
 assert.ok(Math.abs(legacy.result.dispatchDriftMs-8)<.001);
 assert.deepEqual(legacy.yields,[]);
 assert.equal(cooperative.sleeps.length,1);
 assert.ok(Math.abs(cooperative.sleeps[0]-24)<.001);
 assert.equal(cooperative.yields.length,2);
 assert.ok(Math.abs(cooperative.yields[0]-38)<.001);
 assert.ok(cooperative.result.dispatchDriftMs>=0 && cooperative.result.dispatchDriftMs<=1);
 assert.ok(Math.abs(cooperative.tick-40)<.001);
});
test('opt-in yielding neither conceals a live stall nor rescues an expired clock bracket',async()=>{
 async function run(stall){
  let tick=0,n=0;
  return waitForDispatch(async()=>{tick+=4;return 15+(tick-2)/1000;},15.042,0,{
   cooperativeFinalWake:true,now:()=>tick,
   sleep:async ms=>{tick+=ms;},
   yieldTurn:async()=>{tick+=n++===0?stall:1;},
  });
 }
 const result=await run(40);
 assert.ok(Math.abs(result.dispatchDriftMs-28)<.001);
 assert.equal(timingWithinBudget(0,result.dispatchDriftMs/1000),false);
 await assert.rejects(()=>run(200),/bracket expired/);
});
