import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleOcclusion,OCCLUSION_AUDITION_SECONDS} from '../src/occlusion-routing-corridor-audio.js';

function fake(){
 const output=[],now={at:0.02};
 const param=()=>({value:null,events:[],
  setValueAtTime(v,t){this.events.push(['set',v,t]);},
  linearRampToValueAtTime(v,t){this.events.push(['ramp',v,t]);},
  cancelScheduledValues(t){this.events.push(['cancel',t]);}});
 function common(kind){
  const n={kind,attached:[],disconnects:0,connect(n){this.attached.push(n);},disconnect(){this.disconnects++;}};
  output.push(n);return n;
 }
 const triggered=kind=>Object.assign(common(kind),{starts:[],stops:[],start(t){this.starts.push(t);},stop(t){this.stops.push(t);}});
 const ctx={sampleRate:48000,destination:{}, get currentTime(){return now.at;},
  createGain(){return Object.assign(common('gain'),{gain:param()});},
  createOscillator(){return Object.assign(triggered('osc'),{frequency:param()});},
  createConstantSource(){return Object.assign(triggered('clock'),{offset:param()});}};
 return {output,now,ctx};
}
const event=(band,hz,gain)=>({band,hz,gain,wave:'sine',atMs:60,endMs:660,attackMs:30,releaseMs:50});
const normal={durationMs:720,events:[event('low',240,.75),event('high',2400,.25)]};
test('one signed clock and independent phase, amplitude and ramps per partial',()=>{
 const {ctx,output}=fake(),seen=[];
 const sound=scheduleOcclusion(ctx,normal,{start:.10,onEnd:v=>seen.push(v)});
 const [bus,a,low,b,high,clock]=output;
 assert.equal(sound.end,.10+OCCLUSION_AUDITION_SECONDS);
 assert.equal(bus.attached[0],ctx.destination);
 const on=.10+.060,off=.10+.660;
 for(const [osc,env,frequency,ratio] of [[a,low,240,.75],[b,high,2400,.25]]){
  assert.equal(osc.frequency.value,frequency);
  assert.deepEqual(osc.frequency.events,[['set',frequency,on]]);
  assert.deepEqual(osc.starts,[on]);assert.deepEqual(osc.stops,[off]);
  assert.equal(osc.attached[0],env);assert.equal(env.attached[0],bus);
  const amplitude=.12*ratio;
  assert.deepEqual(env.gain.events,[['set',0,on],['ramp',amplitude,on+.03],['set',amplitude,off-.05],['ramp',0,off]]);
 }
 assert.deepEqual(clock.stops,[sound.end]);assert.equal(clock.offset.value,0);
 clock.onended();assert.deepEqual(seen,['ended']);assert.equal(sound.stop(),false);
 assert.equal(sound.isActive(),false);assert.ok(output.every(n=>n.disconnects===1));
});
test('stop before start attenuates bus and cancels live or pending sound without replay',()=>{
 const {ctx,now,output}=fake(),seen=[];
 const sound=scheduleOcclusion(ctx,normal,{start:.10,onEnd:v=>seen.push(v)});
 now.at=.08;
 const [bus,a,,b,,clock]=output;const old=clock.onended;
 assert.equal(sound.stop(),true);
 assert.deepEqual(bus.gain.events,[['set',1,.02],['cancel',.08],['set',0,.08]]);
 for(const osc of [a,b])assert.deepEqual(osc.stops,[.10+.660,.08]);
 old();
 assert.deepEqual(seen,['stop']);assert.equal(sound.stop(),false);
});
test('invalid or unsafe calibration does not create a node',()=>{
 const {ctx,output}=fake();
 for(const changes of [{hz:NaN},{hz:7000},{gain:2},{gain:-1},{hz:2500},{hz:70},{attackMs:5}]){
  assert.equal(scheduleOcclusion(ctx,{...normal,events:[{...normal.events[0],...changes},normal.events[1]]}),null);
 }
 assert.equal(scheduleOcclusion(ctx,normal,{start:.01}),null);
 assert.deepEqual(output,[]);
});
