import test from 'node:test';
import assert from 'node:assert/strict';
import {ROOMS,BPM,BEAT,performance,initial,normalize,check,unlocked,beatLabel,backingAttacks} from '../src/ensemble-residency-model.js';
const valid=()=>[
 {...initial()[0],cue:1.5},
 {cue:1,lead:'oboe',bed:'flute',inAt:4,weight:38},
 {cue:.5,lead:'viola',bed:'oboe',inAt:3,weight:50},
];
test('three linked rehearsals admit distinct viable orchestration with cross-room role changes',()=>{
 const a=valid();
 assert.deepEqual(ROOMS.map((_,i)=>check(i,a).pass),[true,true,true]);
 const b=[a[0],{...a[1],lead:'viola',bed:'oboe',inAt:5.5,weight:50},{...a[2],lead:'oboe',bed:'flute',inAt:5,weight:38}];
 assert.deepEqual(ROOMS.map((_,i)=>check(i,b).pass),[true,true,true]);
 assert.equal(unlocked(a,[true,true,true]),3);
 assert.equal(unlocked(a,[true,false,true]),1);
 assert.equal(check(2,[a[0],{...a[1],lead:'viola'},a[2]]).lead,false);
 assert.equal(check(0,[{...a[0],cue:0},...a.slice(1)]).cue,false);
 assert.equal(check(2,[...a.slice(0,2),{...a[2],lead:'flute'}]).lead,false);
 assert.equal(check(2,[...a.slice(0,2),{...a[2],inAt:6.5}]).inAt,false);
 assert.equal(check(1,[a[0],{...a[1],weight:25},a[2]]).balance,false);
 assert.equal(check(1,[a[0],{...a[1],bed:'oboe'},a[2]]).bed,false);
 assert.equal(unlocked(a,[]),0);
 assert.deepEqual(normalize([{cue:99,lead:'cello'},{bed:'faker',inAt:99,weight:0}]),initial());
});
test('all events are audible-score events on a fixed 48-beat timeline, preserving melody across arrangements',()=>{
 const a=valid(),b=[...a.slice(0,2),{...a[2],bed:'flute',inAt:5,weight:38}];
 const x=performance(a),y=performance(b);
 assert.equal(BPM,108);assert.equal(x.duration,48*BEAT);
 assert.deepEqual(x.events.filter(e=>e.role==='lead'),y.events.filter(e=>e.role==='lead'));
 assert.deepEqual(x.events.filter(e=>e.role==='anchor'),y.events.filter(e=>e.role==='anchor'));
 assert.notDeepEqual(x.events.filter(e=>e.role==='bed'),y.events.filter(e=>e.role==='bed'));
 assert.deepEqual(x.events.filter(e=>e.role==='cue').map(e=>e.absolute),[1.5,17,32.5]);
 assert.deepEqual(x.events.filter(e=>e.role==='bed'&&e.room===2).map(e=>e.absolute),[35,37,38.5,40,42,44,46]);
 assert.equal(x.events.find(e=>e.role==='lead'&&e.room===2).chair,'viola');
 for(const [i,r] of ROOMS.entries()){
  const clip=performance(a,i);assert.equal(clip.duration,16*BEAT);
  for(const [j,n] of clip.events.entries()){
   const all=x.events.filter(e=>e.room===i)[j];
   assert.equal(n.absolute,all.absolute);assert.equal(n.time,(all.absolute-r.offset)*BEAT);
   assert.equal(n.length,all.length);
  }
 }
 assert.equal(beatLabel(32.5),'第 9 小节 · 1 拍后半');
});

test('complete backing score marks all candidates and its sounding subset is exactly the audible schedule',()=>{
 const a=valid(),r=ROOMS[1];
 const items=backingAttacks(r,a[1]);
 assert.equal(items.length,r.bed.length);
 assert.deepEqual(items.filter(n=>n.status==='skipped').map(n=>n.at),[0,2]);
 const audible=performance(a,1).events.filter(n=>n.role==='bed');
 assert.deepEqual(audible.map(n=>n.at),items.filter(n=>n.status==='sounding').map(n=>n.at));
 const blank={...a[1],bed:''};
 assert.deepEqual(backingAttacks(r,blank).map(n=>n.status),['skipped','skipped',...Array(6).fill('unassigned')]);
 assert.equal(performance([a[0],blank,a[2]],1).events.some(n=>n.role==='bed'),false);
 const late={...a[1],inAt:5.5};
 assert.equal(backingAttacks(r,late).filter(n=>n.status==='sounding').length,audible.length-1);
});
