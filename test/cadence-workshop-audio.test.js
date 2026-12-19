import test from 'node:test';
import assert from 'node:assert/strict';
import {renderCadence} from '../src/cadence-workshop-audio.js';

function graphFixture(){
  const log={made:[],osc:[]};
  const param=()=>({value:0,calls:[],setValueAtTime(v,t){this.calls.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.calls.push(['ramp',v,t]);}});
  const node=(properties={})=>{
    const result={connected:null,disconnects:0,connect(b){this.connected=b;return b;},disconnect(){this.disconnects++;},...properties};
    log.made.push(result);return result;
  };
  const ctx={
    currentTime:0,destination:{},
    createGain:()=>node({gain:param()}),
    createStereoPanner:()=>node({pan:param()}),
    createOscillator(){
      const osc=node({frequency:param(),starts:[],stops:[],start(a){this.starts.push(a);},stop(a){this.stops.push(a);},
        addEventListener(name,cb){assert.equal(name,'ended');this.finish=cb;}});
      log.osc.push(osc);return osc;
    },
  };
  return {ctx,log};
}
const event=(role='bass',patch={})=>({role,hz:110,start:.1,end:.72,gain:.13,...patch});

test('one score event owns a single start/stop per harmonic through its full duration',()=>{
  const {ctx,log}=graphFixture();
  const g=renderCadence(ctx,{seconds:1,events:[event(),event('soprano',{hz:330,start:.4,end:.99})]},10);
  assert.equal(g.end,11);
  assert.deepEqual(log.osc.map(o=>o.starts[0]),[10.1,10.1,10.1,10.4,10.4,10.4]);
  assert.deepEqual(log.osc.map(o=>o.frequency.calls[0][1]),[110,220,330,330,660,990]);
  for(const o of log.osc.slice(0,3))assert.ok(Math.abs(o.stops[0]-10.721)<1e-10);
  assert.ok(log.osc[0].stops[0]>log.osc[3].starts[0]); // soprano enters during sustained bass
  assert.deepEqual(log.made.filter(n=>n.pan).map(n=>n.pan.value),[-.18,.18]);
});

test('rearticulated matching MIDI is a new event, not a deduplicated tie',()=>{
  const {ctx,log}=graphFixture();
  renderCadence(ctx,{seconds:1,events:[event('bass',{start:0,end:.4}),event('bass',{start:.4,end:.8})]},3);
  assert.deepEqual(log.osc.map(o=>o.starts[0]),[3,3,3,3.4,3.4,3.4]);
  assert.equal(log.osc[0].frequency.calls[0][1],log.osc[3].frequency.calls[0][1]);
  assert.ok(Math.abs(log.osc[0].connected.gain.calls.at(-1)[2]-3.4)<1e-10);
  assert.equal(log.osc[3].connected.gain.calls[0][2],3.4);
});

test('invalid event or clipped mix aborts before allocating any graph',()=>{
  for(const events of [
    [event('unowned')],[event('bass',{hz:NaN})],[event('bass',{end:2})],
    [event('bass',{start:.71})],[event('bass',{gain:0})],
    [event('bass',{gain:.26}),event('soprano',{gain:.26}),event('inner',{gain:.26})],
  ]){
    const {ctx,log}=graphFixture();
    assert.throws(()=>renderCadence(ctx,{seconds:1,events}),RangeError);
    assert.equal(log.made.length,0);
  }
});

test('cut releases each live or future source once, excluding already ended sources',()=>{
  const {ctx,log}=graphFixture();
  const g=renderCadence(ctx,{seconds:1,events:[event(),event('soprano',{start:.75,end:.95})]},0);
  log.osc[0].finish();
  g.release(true);g.release(true);
  assert.equal(log.osc[0].stops.length,1);
  for(const o of log.osc.slice(1))assert.deepEqual(o.stops,[o.stops[0],undefined]);
  assert.ok(log.made.every(n=>n.disconnects===1));
});
