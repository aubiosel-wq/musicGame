import test from 'node:test';
import assert from 'node:assert/strict';
import {NODES,ROOMS,PATHS,WORLD,SOLIDS,initialCourt,courtMove,courtAdvance,courtCancel,
  courtReturn,courtPosition,courtDoor} from '../src/teacher-preparation-court-model.js';

const near=(a,b)=>Math.abs(a-b)<1e-10;
const coords=(p,q)=>near(p.x,q.x)&&near(p.z,q.z);
const rawDistance=(p,b)=>Math.hypot(Math.max(b.minX-p.x,0,p.x-b.maxX),Math.max(b.minZ-p.z,0,p.z-b.maxZ));
const clear=p=>Math.min(p.x-WORLD.minX,WORLD.maxX-p.x,p.z-WORLD.minZ,WORLD.maxZ-p.z,...SOLIDS.map(b=>rawDistance(p,b)));

test('every directed aisle retraces only the visited prefix, sampling exactly at the explicit cancel',()=>{
 const portions=[.01,.05,.11,.23,.37,.50,.65,.77,.89,.95,.999];
 let routes=0,pivots=0,samples=0;
 for(const [source,directions] of Object.entries(PATHS))for(const [direction,target] of Object.entries(directions)){
  routes++;
  const start=451.125,origin=Object.freeze({at:source,motion:null});
  const a=NODES[source],b=NODES[target],dx=b.x-a.x,dz=b.z-a.z;
  const len2=dx*dx+dz*dz;
  const outward= courtMove(origin,direction,start);
  const duration=Math.sqrt(len2)/2.8*1000;
  assert.ok(near(outward.motion.duration,duration));
  for(const portion of portions){
   pivots++;
   const cancelAt=start+duration*portion, spent=cancelAt-start;
   const returning=courtReturn(outward,cancelAt),due=cancelAt+spent;
   assert.ok(Object.isFrozen(returning)&&Object.isFrozen(returning.motion));
   assert.equal(returning.at,source);
   assert.deepEqual(returning.motion,{from:source,to:source,via:target,started:cancelAt,duration:spent,
    returning:true,outwardDuration:outward.motion.duration});
   assert.deepEqual(courtPosition(returning,cancelAt),courtPosition(outward,cancelAt));
   assert.equal(courtDoor(returning),null);
   assert.equal(courtMove(returning,direction,cancelAt),null);
   assert.equal(courtReturn(returning,cancelAt+1),returning);
   let prior=Infinity;
   const pivot=courtPosition(outward,cancelAt), max=((pivot.x-a.x)*dx+(pivot.z-a.z)*dz)/len2;
   for(let i=0;i<=80;i++){
    const tau=spent*i/80,at=cancelAt+tau;
    const p=courtPosition(returning,at);
    const f=(spent-tau)/duration,phase=f*f*(3-2*f);
    assert.ok(coords(p,{x:a.x+dx*phase,z:a.z+dz*phase}));
    const progress=((p.x-a.x)*dx+(p.z-a.z)*dz)/len2;
    assert.ok(progress>=-1e-10&&progress<=max+1e-10&&progress<=prior+1e-10);
    assert.ok(clear(p)>=WORLD.radius);
    if(i<80){assert.equal(courtAdvance(returning,at),returning);assert.equal(courtDoor(returning),null);}
    prior=progress;samples++;
   }
   assert.deepEqual(courtPosition(returning,due),a);
   assert.deepEqual(courtAdvance(returning,due),origin);
   assert.equal(courtDoor(courtAdvance(returning,due)),ROOMS[source]??null);
  }
 }
 assert.deepEqual([routes,pivots,samples],[12,132,10692]);
});

test('exact original arrival does not grant its door for an active round canceled just before frame settlement',()=>{
 const origin=courtMove(initialCourt(),'left',20,{instant:true});
 const start=87.25,outward=courtMove(origin,'left',start),end=start+outward.motion.duration;
 for(const after of [0,1,100]){
  const stoppedAt=end+after,r=courtReturn(outward,stoppedAt);
  assert.ok(r.motion.returning);
  assert.equal(r.motion.duration,outward.motion.duration);
  assert.deepEqual(courtPosition(r,stoppedAt),courtPosition(outward,stoppedAt));
  assert.deepEqual(courtPosition(r,stoppedAt),NODES.rote);
  assert.equal(courtDoor(r),null);
  assert.deepEqual(courtAdvance(r,stoppedAt+r.motion.duration),origin);
 }
 const reached=courtAdvance(outward,end);
 assert.equal(courtDoor(reached),ROOMS.rote);
 assert.equal(courtReturn(reached,end),reached);
});

test('zero/backward clocks, instant navigation, and background interruption stay authority-free',()=>{
 const origin=initialCourt(),out=courtMove(origin,'right',300.5);
 assert.deepEqual(courtReturn(out,300),origin);
 assert.deepEqual(courtReturn(out,300.5),origin);
 assert.equal(courtReturn(out,NaN),out);
 assert.equal(courtReturn(out,Infinity),out);
 assert.equal(courtReturn(origin,800),origin);
 assert.deepEqual(courtReturn(out,600,{instant:true}),origin);
 const instant=courtMove(origin,'right',800,{instant:true});
 assert.equal(instant.at,'rehearsal');
 assert.equal(instant.motion,null);
 assert.equal(courtReturn(instant,801,{instant:true}),instant);
 const leave=courtMove(instant,'up',900),r=courtReturn(leave,1100);
 assert.equal(r.at,'rehearsal');
 assert.equal(courtDoor(r),null);
 assert.equal(courtReturn(r,1200),r);
 assert.deepEqual(courtCancel(r),instant);
 assert.deepEqual(courtCancel(leave),instant);
 assert.equal(courtAdvance(r,NaN),r);
 const patched={at:'bench',motion:{...out.motion,to:'choir'}};
 assert.equal(courtReturn(patched,600),patched);
});
