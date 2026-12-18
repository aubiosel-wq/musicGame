import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {ROOMS,RATE,FRAMES,WINDOWS,WINDOW_SECONDS,decodePCM16,exportWave,distort,restore,evaluateRestoration,spot} from '../src/restoration-bench-model.js';
import {repairTargets} from '../src/restoration-bench-scene.js';

const asset=(room)=>readFileSync(new URL('..'+room.asset,import.meta.url));
const picks=(room)=>room.clicks.map(c=>Math.floor(c.time/WINDOW_SECONDS));
const benchmark=(room)=>{const clean=decodePCM16(asset(room)).channels,raw=distort(clean,room);return {clean,raw};};
const scenarios=Object.values(ROOMS);
test('the exact bundled CC0 archive derivatives are independently hashed stereo piano fixtures',()=>{
  const expected=['0fb0f1bde671d9d49d4ab8357c221386d04b776488397f706b005464a7986979','ba74957586463412b6d3af8a5489c6b58ac3bc1e7da95bdd6480e7c80bf58c49'];
  for(const [i,room] of scenarios.entries()){
    const bytes=asset(room);
    assert.equal(bytes.byteLength,720044);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expected[i]);
    assert.equal(room.sha256,expected[i]);
    const decoded=decodePCM16(bytes);
    assert.deepEqual([decoded.frames,decoded.sampleRate,decoded.channelCount,decoded.bits,decoded.duration],[180000,24000,2,16,7.5]);
    assert.notDeepEqual(decoded.channels[0],decoded.channels[1]);
  }
  assert.notEqual(ROOMS.guided.asset,ROOMS.transfer.asset);
});
test('fault injections and independent held-out settings deterministically differ',()=>{
  for(const room of scenarios){
    const {clean,raw}=benchmark(room);
    assert.deepEqual(raw,distort(clean,room));assert.notDeepEqual(clean,raw);
    assert.ok(picks(room).every((i,j)=>Math.abs(spot(raw,i).frame-room.clicks[j].time*RATE)<=2));
  }
  assert.deepEqual(picks(ROOMS.guided),[2,6,11]);assert.deepEqual(picks(ROOMS.transfer),[1,5,9,10]);
  assert.deepEqual(scenarios.map(r=>r.hum),[50,60]);
});
test('processing succeeds on both actual recordings without needing clean PCM as input',()=>{
  for(const room of scenarios){
    const {clean,raw}=benchmark(room),{audio,patched}=restore(raw,{frequency:room.hum,windows:picks(room)});
    assert.equal(patched.length,room.clicks.length);
    const report=evaluateRestoration(room,clean,raw,audio);
    assert.equal(report.passed,true);
    assert.deepEqual(report.checks,{hum:true,click:true,music:true,attack:true,peak:true});
    assert.equal(audio[0].length,raw[0].length);
  }
});
test('wrong notch, missed click, wide erasure, lowpass dulling, and silence cannot pass',()=>{
  for(const room of scenarios){
    const {clean,raw}=benchmark(room),base={frequency:room.hum,windows:picks(room)};
    const grade=(input)=>evaluateRestoration(room,clean,raw,input);
    const score=(options)=>grade(restore(raw,{...base,...options}).audio);
    const wrong=score({frequency:room.hum===50?60:50});
    assert.equal(wrong.checks.hum,false);
    const missed=score({windows:picks(room).slice(1)});
    assert.equal(missed.checks.click,false);assert.equal(missed.checks.hum,true);
    const broad=score({patch:'wide'}),dull=score({lowpass:true});
    assert.equal(broad.checks.music,false);assert.equal(broad.checks.attack,false);
    assert.equal(dull.checks.music,false);assert.equal(dull.checks.attack,false);
    assert.equal(grade([new Float32Array(FRAMES),new Float32Array(FRAMES)]).passed,false);
    assert.equal(grade(raw).passed,false);
  }
});
test('PCM encoder round trip preserves restored samples and grading, and rejects malformed inputs',()=>{
  for(const room of scenarios){
    const {clean,raw}=benchmark(room),wet=restore(raw,{frequency:room.hum,windows:picks(room)}).audio,bytes=exportWave(wet);
    assert.equal(bytes.byteLength,720044);
    const file=decodePCM16(bytes);
    assert.equal(evaluateRestoration(room,clean,raw,file.channels).passed,true);
    for(const c of [0,1])for(let i=0;i<FRAMES;i+=231)assert.ok(Math.abs(wet[c][i]-file.channels[c][i])<=.5001/32768);
  }
  const broken=asset(ROOMS.guided).slice(0,-1);assert.throws(()=>decodePCM16(broken));
  const wrong=Buffer.from(asset(ROOMS.guided));wrong.writeUint32LE(48000,24);assert.throws(()=>decodePCM16(wrong));
  const {clean}=benchmark(ROOMS.guided);clean[0][0]=NaN;assert.throws(()=>exportWave(clean));
});
test('all fifteen projected half-second regions have external keyboard-equivalent indices',()=>{
  for(const [w,h] of [[294,177],[367,219],[836,380]]){
    const targets=repairTargets(w,h);
    assert.deepEqual(targets.map(x=>x.i),Array.from({length:WINDOWS},(_,i)=>i));
    assert.ok(targets.every(({center:[x,y]})=>x>15&&x<w-15&&y>15&&y<h-15));
  }
});
