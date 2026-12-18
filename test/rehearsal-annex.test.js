import test from 'node:test';
import assert from 'node:assert/strict';
import {DIVIDER,MARKS,MAIN_PATH,LOFT_ORIGIN,CHOIR,cueAt,floorAllows,neighbors,seatAt,travel,position,roomAt,preferredStep} from '../src/rehearsal-annex-model.js';
import {camera,stageTargets} from '../src/rehearsal-annex-scene.js';
import {DURATION,ROUNDS,SEATS,plan} from '../src/choir-tuning-loft-model.js';

test('adjacent routes are bidirectional and every sampled swept leg stays inside the two bays and the sole aperture',()=>{
 for(const id of Object.keys(MARKS))for(const to of neighbors(id)){
  const ride=travel(id,to);assert.ok(ride);assert.ok(neighbors(to).includes(id));
  assert.ok(floorAllows(ride.a,ride.b));assert.deepEqual(position(ride,0),ride.a);
  assert.ok(position(ride,1).every((x,i)=>Math.abs(ride.b[i]-x)<1e-10));
  for(let i=0;i<=100;i++)assert.ok(floorAllows(position(ride,i/100),position(ride,i/100)));
 }
 assert.equal(roomAt([0,3.55]),'threshold');
 assert.equal(roomAt(position(travel('west','east'),.5)),'threshold');
 for(const z of [1,2.69,2.75,4.4,4.46,5.1,8.4])assert.equal(floorAllows([-2,z],[2,z]),false);
 assert.equal(floorAllows([-2,3.7],[2,3.7]),true);
 assert.equal(floorAllows([-3,DIVIDER.near+.18],[3,DIVIDER.near+.04]),false);
 assert.equal(floorAllows([-7,3.55],[3,3.55]),false);
 assert.equal(floorAllows([-1,NaN],[1,3.55]),false);
 assert.equal(travel('bench','center'),null);assert.equal(travel('west','right'),null);
 assert.equal(travel('bogus','arrival'),null);assert.equal(travel('east','east'),null);
});
test('only translated seat positions unlock the exact published local guide raw cue, never the threshold or merely a nearby camera',()=>{
 for(const id of ['arrival','bench','west','east'])assert.equal(cueAt(MARKS[id].pos),null);
 for(const id of ['center','right']){
  const {pos,seat}=MARKS[id];
  assert.deepEqual(pos,[LOFT_ORIGIN[0]+SEATS[seat][0],LOFT_ORIGIN[1]+SEATS[seat][1]]);
  assert.equal(seatAt(pos),seat);assert.equal(seatAt([pos[0]+.203,pos[1]]),null);
  assert.deepEqual(cueAt(pos),plan(ROUNDS.guide,{seat,voices:[0,1]},null,false));
 }
 assert.notDeepEqual(cueAt(MARKS.center.pos).events.map(e=>e.pan),cueAt(MARKS.right.pos).events.map(e=>e.pan));
 assert.deepEqual(CHOIR,ROUNDS.guide.spatial.map(([x,z])=>[x+LOFT_ORIGIN[0],z+LOFT_ORIGIN[1]]));
 const time=MAIN_PATH.slice(1).map((m,i)=>travel(MAIN_PATH[i],m).ms).reduce((a,b)=>a+b,0)+DURATION*1000;
 assert.ok(time>=15000&&time<=20000,time);
 assert.equal(preferredStep('west',true),'east');assert.equal(preferredStep('west',false),'bench');
});
test('canvas and movement share world anchors, preserve reachable pads at short and desktop sizes and disable them during movement',()=>{
 for(const [w,h] of [[272,260],[674,432]])for(const m of Object.values(MARKS)){
  const controls=stageTargets(w,h,m.pos,m.id);
  assert.deepEqual(controls.filter(t=>t.enabled).map(t=>t.id).sort(),neighbors(m.id).sort());
  assert.equal(stageTargets(w,h,m.pos,m.id,true).some(t=>t.enabled),false);
  for(const q of controls.filter(t=>t.enabled)){
   assert.equal(q.radius>=16,true);
   assert.deepEqual(q.point,camera(w,h,m.pos)([...MARKS[q.id].pos,.07]));
   assert.ok(q.point[0]>q.radius&&q.point[0]<w-q.radius&&q.point[1]>q.radius&&q.point[1]<h-q.radius,JSON.stringify({m,q,w,h}));
  }
 }
});
