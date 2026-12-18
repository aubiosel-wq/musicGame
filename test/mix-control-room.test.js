import test from 'node:test';
import assert from 'node:assert/strict';
import {
 ROOMS,LOW_HZ,DETAIL_HZ,SPEED,SAMPLE_REFERENCE,linear,decibels,estimatePaths,roomPoint,
 highPassDb,maxPanChannel,summarize,gradeRoom,initialSettings,sourceSamples,
} from '../src/mix-control-room-model.js';
import {roomCamera} from '../src/mix-control-room-scene.js';

test('direct amplitude halves for doubled free-field distance, with the declared near cap',()=>{
 const r=ROOMS.practice, a=estimatePaths(r,[2,3],[3,3]),b=estimatePaths(r,[2,3],[4,3]);
 assert.equal(a.directDb,SAMPLE_REFERENCE);
 assert.equal(b.directAmp,a.directAmp/2);
 assert.ok(Math.abs(a.directDb-b.directDb-20*Math.log10(2))<1e-10);
 const capped=estimatePaths(r,[2,3],[2,3]);assert.equal(capped.directAmp,2*a.directAmp);
 assert.ok(Number.isFinite(capped.echoDb));
});

test('wall image path length and delay use geometric difference, and the ray really bounces on the wall',()=>{
 const r=ROOMS.transfer,p=estimatePaths(r,[2,3],[4,4]);
 assert.ok(p.reflectedDistance>p.distance);
 assert.equal(p.delayMs,(p.reflectedDistance-p.distance)/SPEED*1000);
 assert.ok(Math.abs(p.reflectedDistance-(Math.hypot(p.wallX-2,3)+Math.hypot(4-p.wallX,4)))<1e-10);
 assert.equal(roomPoint(-2,50,r)[0],.25);
 assert.equal(roomPoint(-2,50,r)[1],r.depth-.25);
});

test('Butterworth estimate is −3 dB at cutoff and EQ selectively suppresses low rumble',()=>{
 assert.ok(Math.abs(highPassDb(122,122)+10*Math.log10(2))<1e-12);
 assert.ok(highPassDb(LOW_HZ,124)<-14);
 assert.ok(highPassDb(DETAIL_HZ,124)>-.45);
 assert.equal(maxPanChannel(1),1);
 assert.equal(maxPanChannel(-1),1);
 assert.ok(Math.abs(maxPanChannel(0)-Math.SQRT1_2)<1e-12);
 assert.ok(Math.abs(decibels(linear(-16))+16)<1e-12);
});

test('changing the processing chain does not change estimated raw geometry or reflection',()=>{
 const one=initialSettings('practice'), two={...one,gain:6,pan:.3,cutoff:140};
 const a=summarize(ROOMS.practice,one),b=summarize(ROOMS.practice,two);
 assert.deepEqual(a.paths,b.paths);
 assert.ok(b.lowDb<a.lowDb);
 assert.ok(b.peakDb>a.peakDb);
});

test('multiple settings meet each justified plateau; passing practice settings do not imply transfer pass',()=>{
 const a={source:[2,3],mic:[3,3],gain:3,cutoff:113,pan:0};
 const b={source:[3,3.5],mic:[4.5,3.3],gain:5,cutoff:123,pan:.08};
 const c={source:[2,4],mic:[3,4],gain:1,cutoff:124,pan:.4};
 const d={source:[3,4.5],mic:[4.4,4.3],gain:6,cutoff:126,pan:.47};
 for(const s of [a,b])assert.equal(gradeRoom(ROOMS.practice,s).pass,true);
 for(const s of [c,d])assert.equal(gradeRoom(ROOMS.transfer,s).pass,true);
 assert.equal(gradeRoom(ROOMS.transfer,a).pass,false);
 assert.equal(gradeRoom(ROOMS.practice,{...a,mic:a.source}).checks.find(c=>c.id==='spacing').pass,false);
 assert.equal(gradeRoom(ROOMS.practice,initialSettings('practice')).pass,false);
 assert.equal(gradeRoom(ROOMS.transfer,initialSettings('transfer')).pass,false);
});

test('generated audio calibrates to unit amplitude with silent loop boundary',()=>{
 const sample=sourceSamples(24000),peak=sample.reduce((n,x)=>Math.max(n,Math.abs(x)),0);
 assert.equal(sample[0],0);
 assert.ok(Math.abs(sample.at(-1))<.001);
 assert.ok(Math.abs(peak-1)<1e-6);
 assert.ok(sample.some(n=>n<-.5)&&sample.some(n=>n>.5));
});

test('3D project and plane picking round-trip room positions in both aspect ratios',()=>{
 for(const room of Object.values(ROOMS))for(const [w,h] of [[800,395],[295,179]]){
  const camera=roomCamera(room,w,h);
  for(const [x,z] of [[2,3],[5,4],[.42,.55]]){
   const p=camera.point([x,.16,z]),q=camera.floor(...p);
   assert.ok(Math.abs(q[0]-x)<1e-9&&Math.abs(q[1]-z)<1e-9);
  }
 }
});
