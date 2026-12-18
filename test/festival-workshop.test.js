import test from 'node:test';
import assert from 'node:assert/strict';
import { BUDGET,SLOT_COUNT,blankPlan,stressPlan,slotLabel,reservations,costs,validate,simulationEvents,signature } from '../src/festival-workshop-model.js';
import {deckCamera,cellPosition} from '../src/festival-workshop-scene.js';

const good=()=>({
 trio:{room:'lane',start:5,media:'none',stream:false,check:false},
 screen:{room:'river',start:1,media:'roomfilm',stream:false,check:true},
 forum:{room:'lane',start:2,media:'none',stream:false,check:false},
});
const alternative=()=>({
 trio:{room:'lane',start:1,media:'none',stream:false,check:false},
 screen:{room:'river',start:5,media:'streamfilm',stream:true,check:true},
 forum:{room:'lane',start:3,media:'none',stream:false,check:false},
});
const codes=(r)=>r.problems.map(p=>p.code);

test('empty plan keeps fixed participant fees without claiming any events scheduled',()=>{
 const plan=blankPlan(), report=validate(plan);
 assert.equal(report.rows.length,0);
 assert.equal(report.budget.fees,590);
 assert.deepEqual(codes(report),['unscheduled','unscheduled','unscheduled']);
});

test('setup and strike consume real half-open reservation; adjacent event boundaries can share a room',()=>{
 const plan=alternative();
 assert.deepEqual(reservations('screen',plan.screen),{id:'screen',room:'river',start:5,end:7,useFrom:4,useTo:8,crew:true});
 assert.equal(reservations('trio',plan.trio).useTo,reservations('forum',plan.forum).useFrom);
 assert.equal(validate(plan).pass,true);
 plan.screen.start=0;assert.ok(codes(validate(plan,'rehearsal')).includes('boundary'));
 plan.screen.start=SLOT_COUNT-2;assert.ok(codes(validate(plan,'rehearsal')).includes('boundary'));
});

test('room and unique crew collisions diagnose the exact overlapping interval separately',()=>{
 const plan=stressPlan(),report=validate(plan,'rehearsal');
 assert.deepEqual(report.problems.filter(p=>p.code==='overlap'||p.code==='crew').map(p=>[p.code,p.from,p.to]),[['overlap',2,4],['crew',2,4]]);
 assert.ok(!codes(report).includes('room-scope'));
 plan.trio.room='lane';
 const remaining=codes(validate(plan,'rehearsal'));
 assert.ok(!remaining.includes('overlap')&&remaining.includes('crew'));
 assert.equal(slotLabel(2),'14:40');
});

test('prepared schedule can still fail independent public media uses and fixed budget',()=>{
 const p=good();p.screen.media='rehearsalkit';p.trio.stream=true;
 assert.equal(validate(p,'rehearsal').pass,true);
 assert.ok(codes(validate(p)).includes('room-scope'));
 assert.ok(codes(validate(p)).includes('stream-scope'));
 const expensive=alternative();expensive.trio.media='streammusic';expensive.trio.stream=true;
 assert.ok(codes(validate(expensive)).includes('budget'));
 assert.ok(simulationEvents(validate(expensive)).every(e=>e.held));
});

test('two distinct feasible schedules with different outputs and costs pass',()=>{
 const a=good(),b=alternative();
 assert.notEqual(signature(a),signature(b));
 assert.equal(costs(a).total,940);assert.equal(costs(b).total,1015);
 assert.equal(costs(b).credit,BUDGET-1015);
 assert.equal(validate(a).pass,true);
 assert.equal(validate(b).pass,true);
 const seq=simulationEvents(validate(a));assert.deepEqual(seq.map(e=>e.at),[0,1,2,3,4,5]);
 assert.ok(seq.every(e=>!e.held));
});

test('perspective board clicks invert to the scheduled cells',()=>{
 for(const [w,h] of [[830,430],[295,190]]){
  const cam=deckCamera(w,h);
  for(const [room,z] of [['lane',2.55],['river',5.6]])for(let i=0;i<SLOT_COUNT;i++){
   const q=cam.inverse(...cellPosition(cam,room,i));assert.ok(Math.abs(q[1]-z)<1e-10);
   assert.equal(Math.floor((q[0]+6.21)/1.38),i);
  }
 }
});
