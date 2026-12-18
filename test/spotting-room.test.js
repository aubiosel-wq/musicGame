import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS,draftFor,guidedVersion,renderPlan,evaluate,seconds,shotAt} from '../src/spotting-room-model.js';
import {waveBytes} from '../src/spotting-room-audio.js';
const {guide,transfer}=ROOMS;
const held=n=>n?[{start:0,end:6,hit:3,fade:1,palette:'lift'},{start:24,end:33,hit:28,fade:1,palette:'weave'}]:[{start:0,end:9,hit:3,fade:2,palette:'dusk'},{start:21,end:36,hit:28,fade:2,palette:'glass'}];
const rule=(room,d,id)=>evaluate(room,d).rules.find(r=>r.id===id).pass;
test('new stack changes original scene, meter, title, tempo, frame, placement and arrangement brief',()=>{
  assert.notEqual(guide.visual,transfer.visual);
  assert.notEqual(guide.tempo,transfer.tempo);assert.notEqual(guide.meter,transfer.meter);
  assert.notDeepEqual(guide.events,transfer.events);
  assert.notDeepEqual(guide.dialogue,transfer.dialogue);
  assert.equal(guidedVersion(transfer,'wide'),null);
  for(const room of [guide,transfer])assert.deepEqual([0,room.events[0].tick,room.dialogue.start,room.dialogue.end,room.events[1].tick].map(t=>shotAt(room,t)),[0,1,2,3,4]);
});
test('two valid arrangements per scene with audible accents and cue-local rhythmic offsets',()=>{
  for(const [room,d1,d2] of [[guide,guidedVersion(guide,'wide'),guidedVersion(guide,'tight')],[transfer,held(0),held(1)]]){
    const variants=[d1,d2].map(d=>{
      assert.equal(evaluate(room,d).pass,true);
      const plan=renderPlan(room,d);
      assert.equal(plan.events.filter(e=>e.role==='bed').length,2);
      for(const e of plan.events){
        assert.ok(Math.abs(e.at-seconds(room,e.begin))<1e-9);
        assert.ok(e.end<=room.dialogue.start||e.begin>=room.dialogue.end);
        assert.equal(e.at+e.duration<=plan.duration+1e-9,true);
      }
      assert.deepEqual(plan.events.filter(e=>e.role==='hit').map(e=>e.begin),d.map(c=>c.hit));
      return plan.events.map(({midi,begin,end})=>[midi,begin,end]);
    });
    assert.notDeepEqual(...variants);
  }
});
test('silence, spotting, fade boundaries and arrangement are independent',()=>{
  const valid=held(0),mutate=(i,ch)=>valid.map((c,j)=>j===i?{...c,...ch}:c);
  assert.equal(rule(transfer,mutate(0,{hit:4}),'spot'),false);
  assert.equal(rule(transfer,mutate(0,{hit:4}),'silence'),true);
  assert.equal(rule(transfer,mutate(0,{end:12}),'silence'),false);
  assert.equal(rule(transfer,mutate(0,{end:12}),'spot'),true);
  assert.equal(rule(transfer,mutate(1,{start:22}),'boundary'),false);
  assert.equal(rule(transfer,mutate(1,{start:22}),'silence'),true);
  assert.equal(rule(transfer,mutate(1,{fade:0}),'boundary'),false);
  assert.equal(rule(transfer,mutate(1,{palette:'lift'}),'arrange'),false);
  assert.equal(rule(transfer,mutate(1,{palette:'lift'}),'spot'),true);
  assert.equal(evaluate(guide,draftFor(guide)).pass,false);
});
test('a claimed spot masked by its own fade does not pass',()=>{
  const d=guidedVersion(guide,'wide').map(c=>({...c}));d[0].start=4;
  assert.equal(rule(guide,d,'spot'),false);
});
test('PCM writer interleaves exactly two channels with a valid little-endian RIFF header',()=>{
  const bytes=waveBytes({numberOfChannels:2,length:2,sampleRate:32000,getChannelData:i=>i?[.5,-.5]:[1,-1]});
  const dv=new DataView(bytes.buffer);
  assert.equal(Buffer.from(bytes.subarray(0,4)).toString(),'RIFF');assert.equal(dv.getUint32(4,true),44);
  assert.equal(dv.getUint16(22,true),2);assert.equal(dv.getUint32(24,true),32000);assert.equal(dv.getUint32(40,true),8);
  assert.deepEqual([44,46,48,50].map(o=>dv.getInt16(o,true)),[32767,16384,-32768,-16384]);
});
