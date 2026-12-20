import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,pathEvidence,grade,auditionPlan} from '../src/occlusion-routing-model.js';

const PCTS=[0,25,50,75,100], IDS=['a','b','c'];
const SIGNED={
 guide:{a:['clear',null,72,100,100],b:['blocked',[2,2],72,75,25],c:['edge',[2,1],45,100,100]},
 transfer:{a:['blocked',[-2,2],72,50,25],b:['clear',null,72,100,100],c:['edge',[-3,2],52,100,100]}
};
const HZ={guide:[240,2400],transfer:[300,3000]};
function put(id,d,station,path,low,high){
 for(const [type,value] of Object.entries({path,low,high})){
  d=update(id,d,{type,station,value});assert.ok(d);
 }
 return d;
}
function correct(id){
 return IDS.reduce((d,k)=>{
  const [path,,,low,high]=SIGNED[id][k];
  return put(id,d,k,path,low,high);
 },emptyDraft(id));
}
const gains=p=>p.events.map(e=>e.gain);

test('both equal-distance pairs have opposite barrier paths; exact wall endpoint is not interior',()=>{
 for(const [id,data] of Object.entries(SIGNED)){
  const s=getStudy(id);
  assert.equal(s.durationMs,720);
  assert.equal(s.stations.length,3);
  assert.deepEqual(s.percentOptions,PCTS);
  assert.ok(Object.isFrozen(s)&&Object.isFrozen(s.wall.a)&&Object.isFrozen(s.stations[0]));
  assert.deepEqual(s.source,{x:0,z:0});
  for(const [key,[path,xy,distanceSquared]] of Object.entries(data)){
   const intersection=xy?{x:xy[0],z:xy[1]}:null;
   assert.deepEqual(pathEvidence(id,key),{path,intersection,distanceSquared});
   const q=s.stations.find(v=>v.id===key);
   assert.equal(q.x*q.x+q.z*q.z,distanceSquared);
  }
 }
 assert.equal(pathEvidence('guide','missing'),null);
 assert.equal(getStudy('__proto__'),null);
});
test('geometry and response levels are independent, and guide placements do not transfer',()=>{
 const g=correct('guide');
 assert.equal(grade('guide',g).passed,true);
 let held=emptyDraft('transfer');
 for(const [key,r] of Object.entries(g.rows))held=put('transfer',held,key,r.path,r.low,r.high);
 const wrong=grade('transfer',held);
 assert.equal(wrong.complete,true);
 assert.equal(wrong.passed,false);
 assert.equal(wrong.rows.a.path||wrong.rows.b.path,false);
 assert.equal(wrong.rows.c.passed,true);
 for(const [id,station,low] of [['guide','b',75],['transfer','a',50]]){
  const d=correct(id);
  for(const high of [0,50,100]){
   const g=grade(id,put(id,d,station,'blocked',low,high));
   assert.equal(g.rows[station].path&&g.rows[station].low,true);
   assert.equal(g.rows[station].high||g.passed,false);
  }
  const edge=grade(id,put(id,d,'c','clear',100,100)).rows.c;
  assert.deepEqual(edge,{complete:true,path:false,low:true,high:true,passed:false});
 }
});

test('strict immutable edits reject invalid fields, types, read hooks and fabricated drafts',()=>{
 const id='guide',d=emptyDraft(id);
 for(const a of [null,[],{type:'low',station:'a',value:'75'},{type:'low',station:'a',value:76},
  {type:'low',station:'a',value:NaN},{type:'low',station:'a',value:-25},
  {type:'low',station:'z',value:75},{type:'path',station:'a',value:'outside'},
  {type:'high',station:'a',value:75,hint:true},{type:'high',station:'a',get value(){throw Error('read');}}]){
  assert.equal(update(id,d,a),null);
 }
 assert.equal(update('transfer',d,{type:'low',station:'a',value:75}),null);
 assert.equal(update(id,{...d},{type:'low',station:'a',value:75}),null);
 const next=update(id,d,{type:'low',station:'a',value:0});
 assert.equal(d.rows.a.low,null);
 assert.ok(Object.isFrozen(next.rows.a));
 assert.equal(update(id,next,{type:'low',station:'a',value:0}),next);
 assert.equal(grade(id,next).complete,false);
});
test('scene uses geometry; dry and equal-energy uniform keep the same source and timing',()=>{
 for(const [id,data] of Object.entries(SIGNED)){
  const d=put(id,emptyDraft(id),'a','blocked',0,0);
  const blocked=IDS.find(k=>data[k][0]==='blocked');
  const scene=auditionPlan(id,null,blocked,'scene');
  const ctrl=auditionPlan(id,null,blocked,'uniform');
  const energy=p=>p.events.reduce((s,e)=>s+e.gain**2,0);
  assert.ok(Math.abs(energy(scene)-energy(ctrl))<1e-14);
  assert.equal(ctrl.events[0].gain,ctrl.events[1].gain);
  assert.notDeepEqual(gains(scene),gains(ctrl));
  for(const [station,[,,,low,high]] of Object.entries(data)){
   assert.deepEqual(gains(auditionPlan(id,d,station,'scene')),[low/100,high/100]);
   assert.deepEqual(gains(auditionPlan(id,null,station,'dry')),[1,1]);
   assert.deepEqual(gains(auditionPlan(id,null,station,'uniform')),gains(ctrl));
  }
  assert.deepEqual(scene.events.map(({gain,...e})=>e),HZ[id].map((hz,i)=>({
   band:i?'high':'low',hz,atMs:60,endMs:660,attackMs:30,releaseMs:50,wave:'sine'
  })));
  assert.equal(scene.durationMs,720);
  assert.deepEqual(gains(auditionPlan(id,d,'a','draft')),[0,0]);
  assert.equal(auditionPlan(id,d,'b','draft'),null);
  assert.equal(auditionPlan(id,null,'a','draft'),null);
  assert.equal(auditionPlan(id,null,'d','scene'),null);
  assert.equal(auditionPlan(id,d,'a','invalid'),null);
 }
});
test('all 864 per-receiver edits, including blanks, require exact path and independent bands',()=>{
 let count=0;
 for(const [id,data] of Object.entries(SIGNED))for(const [station,[w,,,l,h]] of Object.entries(data)){
  const base=correct(id);
  for(const path of [null,'clear','blocked','edge'])for(const low of [null,...PCTS])for(const high of [null,...PCTS]){
   const rev=put(id,base,station,path,low,high);
   const g=grade(id,rev),complete=path!==null&&low!==null&&high!==null;
   const passed=path===w&&low===l&&high===h;
   assert.deepEqual(g.rows[station],{complete,path:path===w,low:low===l,high:high===h,passed});
   assert.equal(g.complete,complete);assert.equal(g.passed,passed);
   count++;
  }
 }
 assert.equal(count,864);
});
