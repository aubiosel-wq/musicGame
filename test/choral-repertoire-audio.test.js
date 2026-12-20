import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduleChoralRepertoire} from '../src/choral-repertoire-hall-audio.js';

function harness(){
 const objects=[],time={at:.02};
 const param=()=>({value:null,rows:[],setValueAtTime(v,t){this.rows.push(['set',v,t]);},
  linearRampToValueAtTime(v,t){this.rows.push(['ramp',v,t]);},cancelScheduledValues(t){this.rows.push(['cancel',t]);}});
 const n=type=>{const x={type,starts:[],stops:[],edges:[],disconnected:0,
  start(t){this.starts.push(t);},stop(t){this.stops.push(t);},
  connect(to){this.edges.push(to);},disconnect(){this.disconnected++;}};
  objects.push(x);return x;};
 return {objects,time,ctx:{get currentTime(){return time.at;},sampleRate:48000,destination:{},
  createGain:()=>Object.assign(n('gain'),{gain:param()}),
  createOscillator:()=>Object.assign(n('osc'),{frequency:param()}),
  createConstantSource:()=>Object.assign(n('mark'),{offset:param()})}};
}
const event=(voice,hz,atMs,endMs,gain)=>({voice,hz,atMs,endMs,gain,wave:'sine',attackMs:12,releaseMs:35});
const plan={durationMs:2180,events:[event('upper',440,80,590,.11),event('lower',220,250,590,.08),event('lower',247,590,930,.08)]};
test('same exact part clocks, bounded individual envelopes and silent finish marker',()=>{
 const {objects,ctx}=harness(),ends=[];
 const h=scheduleChoralRepertoire(ctx,plan,{start:.1,onEnd:r=>ends.push(r)});
 const [bus,upper,up,lower,lo,,,marker]=objects;
 assert.equal(h.start,.1);assert.equal(h.end,.1+2.18);
 assert.equal(bus.edges[0],ctx.destination);
 for(const [note,osc,env] of [[plan.events[0],upper,up],[plan.events[1],lower,lo]]){
  const on=.1+note.atMs/1000,off=.1+note.endMs/1000;
  assert.deepEqual(osc.starts,[on]);assert.deepEqual(osc.stops,[off]);assert.equal(osc.frequency.value,note.hz);
  assert.deepEqual(env.gain.rows,[['set',0,on],['ramp',note.gain,on+.012],['set',note.gain,off-.035],['ramp',0,off]]);
 }
 assert.equal(marker.offset.value,0);assert.deepEqual(marker.stops,[h.end]);
 marker.onended();assert.deepEqual(ends,['ended']);assert.equal(h.stop(),false);assert.equal(h.isActive(),false);
});
test('atomic stop of pending and active nodes prevents a later successful callback',()=>{
 const {objects,ctx,time}=harness(),ends=[];
 const h=scheduleChoralRepertoire(ctx,plan,{start:.1,onEnd:r=>ends.push(r)});
 const marker=objects.at(-1),callback=marker.onended;
 time.at=.4;assert.equal(h.stop(),true);callback();
 assert.deepEqual(ends,['stop']);assert.equal(h.isActive(),false);
 assert.ok(objects.filter(x=>x.starts.length).every(x=>x.stops.at(-1)===.4));
 assert.ok(objects.every(x=>x.disconnected===1));
});
test('rejects a fake time, voice, loud gain or overlapping polyphony within one part before allocating',()=>{
 const {ctx,objects}=harness();
 for(const change of [{atMs:-1},{endMs:3600},{gain:.5},{hz:40000},{voice:'extra'},
  {attackMs:350},{endMs:90},{releaseMs:500}]){
  assert.equal(scheduleChoralRepertoire(ctx,{...plan,events:[{...plan.events[0],...change},...plan.events.slice(1)]}),null);
 }
 assert.equal(scheduleChoralRepertoire(ctx,{...plan,events:[...plan.events,event('lower',247,400,560,.08)]}),null);
 assert.equal(scheduleChoralRepertoire(ctx,plan,{start:.01}),null);assert.deepEqual(objects,[]);
});
