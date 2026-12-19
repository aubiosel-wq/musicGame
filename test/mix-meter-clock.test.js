import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  MIX_METER_TAU_SECONDS,MIX_METER_GUARD_TAU_COUNT,MIX_METER_FFT_SIZE,
  MIX_METER_RENDER_FRAMES,MIX_METER_WINDOW_SECONDS,mixMeterGuardSeconds,createMixMeterClock,
  beginMixMeterEpoch,closeMixMeterEpoch,observeMixMeter
} from '../src/mix-meter-clock-model.js';

const params={audioAt:3.045,sampleRate:48000,chain:'A',identity:'tracking1'};
const begin=(previous=createMixMeterClock(),p={})=>beginMixMeterEpoch(previous,{...params,...p});
const observation=(epoch,audioNow,peak,other={})=>({
  generation:epoch.generation,chain:epoch.chain,identity:epoch.identity,audioNow,peak,contextState:'running',...other
});
const see=(epoch,audioNow,peak,other)=>observeMixMeter(epoch,observation(epoch,audioNow,peak,other));
const closeEnough=(a,b)=>assert(Math.abs(a-b)<1e-12,`${a} != ${b}`);

test('guard uses authored parameter settling, 2048-frame native history and declared render allowance at actual rate',()=>{
  assert.equal(MIX_METER_TAU_SECONDS,.025);
  assert.equal(MIX_METER_GUARD_TAU_COUNT,8);
  assert.equal(MIX_METER_FFT_SIZE,2048);
  assert.equal(MIX_METER_RENDER_FRAMES,256);
  assert.equal(MIX_METER_WINDOW_SECONDS,.5);
  for(const [rate,expected] of [
    [44100,.2522448979591837],[48000,.248],[96000,.224]
  ]) {
    closeEnough(mixMeterGuardSeconds(rate),expected);
    closeEnough(mixMeterGuardSeconds(rate,128)-.2,2176/rate);
    const e=begin(createMixMeterClock(),{sampleRate:rate});
    closeEnough(e.audioAt,3.045);
    closeEnough(e.readyAt,3.045+expected);
  }
  for(const invalid of [0,-48000,Infinity,NaN,'48000'])assert.equal(mixMeterGuardSeconds(invalid),null);
  for(const n of [127,257,192.5,Infinity,'256'])assert.equal(mixMeterGuardSeconds(48000,n),null);
});

test('future BufferSource origin is honored; crossing only automation tau count cannot admit analyzer history',()=>{
  const base=begin();
  let r=see(base,3,.608);
  assert(!r.accepted&&r.reason==='before-guard'&&r.peak===null);
  r=see(r.epoch,3.045+.200,.608);
  assert(!r.accepted&&r.reason==='before-guard'&&r.epoch.samples.length===0);
  r=see(r.epoch,base.readyAt-1/48000,.608);
  assert(!r.accepted&&r.epoch.lastAcceptedAt===null&&r.peak===null);
  r=see(r.epoch,base.readyAt,.165);
  assert(r.accepted&&r.reason==='admitted');
  assert.equal(r.peak,.165);
  assert.deepEqual(r.epoch.samples,[{audioAt:base.readyAt,peak:.165}]);
  assert.equal(r.epoch.lastAcceptedAt,base.readyAt);
});

test('audio-clock order is strict; wall timestamps, suspended clock and invalid samples admit no old history',()=>{
  const base=begin();
  const one=see(base,base.readyAt+.01,.14,{wallTime:100});
  for(const a of [base.readyAt+.01,base.readyAt+.009,0]) {
    const rejected=see(one.epoch,a,100,{wallTime:999999});
    assert(!rejected.accepted&&rejected.reason==='nonmonotonic'&&rejected.epoch===one.epoch);
  }
  for(const a of [undefined,null,'6',NaN,Infinity,-1])assert.equal(see(one.epoch,a,100).reason,'invalid-clock');
  for(const contextState of ['suspended','interrupted','closed',undefined]){
    const rejected=see(one.epoch,base.readyAt+9,100,{contextState});
    assert(!rejected.accepted&&rejected.reason==='inactive'&&rejected.epoch===one.epoch);
  }
  const invalid=see(one.epoch,base.readyAt+.02,Infinity);
  assert.equal(invalid.reason,'invalid-peak');
  assert.deepEqual(invalid.epoch.samples,one.epoch.samples);
  assert.equal(invalid.epoch.lastAcceptedAt,one.epoch.lastAcceptedAt);
  assert.equal(see(invalid.epoch,base.readyAt+.02,.15).reason,'nonmonotonic');
  assert(see(invalid.epoch,base.readyAt+.03,.15,{wallTime:1}).accepted);
});

test('generation/key/chain fence old callbacks after edits, rapid switching and restarting transport',()=>{
  const b=begin(createMixMeterClock(),{chain:'B',identity:'tracking-other'});
  const b1=see(b,b.readyAt,.732).epoch;
  const a=begin(b1,{chain:'A',audioAt:b.readyAt+.04});
  assert(a.generation>b.generation&&a.samples.length===0&&a.peak===null);
  for(const wrong of [{generation:b.generation},{chain:'B'},{identity:'tracking-other'}]) {
    const r=see(a,a.readyAt+.1,.732,wrong);
    assert(r.reason==='stale'&&!r.accepted&&r.epoch===a);
  }
  const edit=begin(a,{chain:'A',audioAt:a.audioAt+.025});
  const stale=observeMixMeter(edit,observation(a,edit.readyAt+.1,.608));
  assert(!stale.accepted&&stale.reason==='stale');
  assert.equal(edit.peak,null);
  const first=see(edit,edit.readyAt,.16);
  assert(first.accepted&&first.peak===.16);
  const closed=closeMixMeterEpoch(first.epoch);
  assert(closed.status==='closed'&&closed.generation>edit.generation&&closed.peak===null&&closed.samples.length===0);
  assert.equal(see(closed,100,1).reason,'closed');
  const restart=begin(closed,{chain:'A',audioAt:9,identity:'tracking1'});
  assert(restart.generation>closed.generation&&restart.peak===null);
  assert.equal(see(restart,10,1,{generation:edit.generation}).reason,'stale');
});

test('strict trailing audio half-second peak expires its exact left edge; values remain unclamped',()=>{
  const a=begin(createMixMeterClock(),{audioAt:9});
  let r=see(a,10,1.8);
  assert(r.accepted&&r.peak===1.8);
  r=see(r.epoch,10.2,.2);
  assert(r.accepted&&r.peak===1.8);
  r=see(r.epoch,10.499999,.1);
  assert(r.accepted&&r.peak===1.8);
  r=see(r.epoch,10.5,0);
  assert(r.accepted&&r.peak===.2);
  assert.deepEqual(r.epoch.samples.map(s=>s.audioAt),[10.2,10.499999,10.5]);
  r=see(r.epoch,11,0);
  assert(r.accepted&&r.peak===0);
  assert.deepEqual(r.epoch.samples,[{audioAt:11,peak:0}]);
});

test('zero is an observation, not a fabricated value for a missing or invalid native window',()=>{
  const z=begin();
  for(const x of [-.1,undefined,null,'0',NaN,Infinity]) {
    const result=see(z,z.readyAt,x);
    assert(!result.accepted&&result.reason==='invalid-peak'&&result.peak===null&&result.epoch.samples.length===0);
  }
  const result=see(z,z.readyAt+.05,0);
  assert(result.accepted&&result.peak===0);
  assert.deepEqual(result.epoch.samples,[{audioAt:z.readyAt+.05,peak:0}]);
});

test('closed or malformed model cannot carry stale result into new epochs; native sample histories are immutable',()=>{
  const started=begin();
  for(const malformed of [
    {chain:'AB'},{audioAt:undefined},{audioAt:-1},{audioAt:1e300},{sampleRate:0},
    {identity:null},{identity:'x'.repeat(129)},{identity:{}},{identity:-1},
  ]){
    const c=begin(started,malformed);
    assert(c.status==='closed'&&c.peak===null&&c.generation>started.generation);
  }
  const a=see(started,started.readyAt,1.2);
  assert(Object.isFrozen(a.epoch)&&Object.isFrozen(a.epoch.samples)&&Object.isFrozen(a.epoch.samples[0]));
  assert.throws(()=>{a.epoch.samples[0].peak=0;},TypeError);
  assert.throws(()=>{a.epoch.samples.push({audioAt:10,peak:500});},TypeError);
  assert.deepEqual(started.samples,[]);
  assert.equal(observeMixMeter(null,{}).reason,'closed');
});
