import test from 'node:test';
import assert from 'node:assert/strict';
import {NODES,ROOMS,PATHS,WORLD,initialCourt,courtMove,courtAdvance,courtCancel,courtPosition,courtDoor,courtClearance} from '../src/teacher-preparation-court-model.js';
test('all directed passages have exact endpoints, reverse routes and actual solid separation',()=>{
 let total=0,min=Infinity;
 for(const [at,ds] of Object.entries(PATHS)){
  for(const [direction,to] of Object.entries(ds)){
   assert.ok(Object.values(PATHS[to]).includes(at));
   let s=courtMove({at,motion:null},direction,100);
   assert.equal(courtDoor(s),null);
   assert.equal(courtMove(s,direction,166),null);
   assert.deepEqual(courtPosition(s,100),NODES[at]);
   const d=s.motion.duration;
   assert.ok(d>600&&d<1400);
   for(let i=0;i<=2500;i++){
    const p=courtPosition(s,100+d*i/2500);const clear=courtClearance(p.x,p.z);
    assert.ok(clear>=WORLD.radius);
    min=Math.min(min,clear);total++;
   }
   assert.deepEqual(courtPosition(s,100+d),NODES[to]);
   assert.equal(courtAdvance(s,100+d-.001),s);
   s=courtAdvance(s,100+d);
   assert.equal(s.at,to);assert.equal(s.motion,null);
   assert.deepEqual(courtDoor(s),ROOMS[to]??null);
  }
 }
 assert.equal(total,30012);
 assert.ok(min>=.54,min);
});
test('all four doors require two distinct legal walking choices, even without animation',()=>{
 const directions={rote:['left','left'],echo:['left','up'],loop:['right','right'],choir:['right','up']};
 const list=Object.keys(ROOMS);
 assert.equal(new Set(list.map(x=>ROOMS[x].file)).size,4);
 for(const [goal,[a,b]] of Object.entries(directions)){
  const start=initialCourt(),wing=courtMove(start,a,0,{instant:true});
  assert.equal(courtDoor(start),null);assert.equal(courtDoor(wing),null);
  const room=courtMove(wing,b,10,{instant:true});assert.equal(room.at,goal);
  const x=courtDoor(room);
  assert.match(x.file,/^\.\/[a-z0-9-]+\.html$/);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  assert.ok(dist(NODES[goal],x.portal)<=WORLD.doorRange);
  for(const [id,p] of Object.entries(NODES))if(id!==goal)assert.ok(dist(p,x.portal)>WORLD.doorRange,id+' too near '+goal);
 }
});
test('invalid moves do not teleport; cancel returns to origin and cannot acquire a door',()=>{
 const start=initialCourt();
 assert.equal(courtMove(start,'up',0),null);
 assert.equal(courtMove(start,'constructor',0),null);
 assert.equal(courtMove(start,'left',NaN),null);
 const origin=courtMove(start,'left',0,{instant:true});
 const approach=courtMove(origin,'up',0);
 assert.ok(courtPosition(approach,350).z<courtPosition(origin,0).z);
 const canceled=courtCancel(approach);
 assert.deepEqual(canceled,origin);assert.equal(courtDoor(canceled),null);
 assert.equal(courtAdvance(canceled,2000),canceled);
 assert.equal(courtDoor({at:'unknown',motion:null}),null);
});
