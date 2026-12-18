import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldLayout} from '../src/early-field-scene.js';
import {LABS,startDraft} from '../src/early-field-model.js';
import {meshRoom} from '../src/early-field-depth.js';

test('backdrop uses five depth-tested surfaces and each wall owns its selected material',()=>{
 const room=LABS.guide;
 const old=meshRoom(room.width,room.depth,startDraft(room).wall);
 const wet=meshRoom(room.width,room.depth,{near:'panel',west:'felt',east:'hard',far:'panel'});
 assert.equal(wet.length,30*9);
 for(let surface=0;surface<5;surface++){
  const material=Array.from({length:6},(_,index)=>wet[(surface*6+index)*9+8]);
  assert.deepEqual(material,Array(6).fill([0,2,3,1,2][surface]));
 }
 for(let i=0;i<wet.length;i++)if(i%9!==8)assert.equal(wet[i],old[i]); // material cannot move the reflection plane
 assert.throws(()=>meshRoom(0,room.depth,{}),/Invalid room/);
});
test('readable listener labels retain their exact world-point anchors at short widths',()=>{
 for(const width of [278,290,334,355,693]) for(const room of Object.values(LABS)){
  const {seatPads,point}=fieldLayout(width,315,room),badges=[point(room.source,.79),...seatPads.map(x=>x.p)];
  assert.equal(seatPads.length,room.seats.length);
  for(const [i,seat] of seatPads.entries()) assert.deepEqual(seat.anchor,point(room.seats[i],.25));
  for(const [i,p] of badges.entries()) for(const other of badges.slice(i+1))assert.ok(Math.hypot(p[0]-other[0],p[1]-other[1])>=27);
 }
});
