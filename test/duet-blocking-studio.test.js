import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENES,GUIDE_BLOCKING,blank,judge,compare,take,at,hitsFlat} from '../src/duet-blocking-studio-model.js';
const B=(opening,reply,leadClose,replyClose,entry)=>({opening,reply,leadClose,replyClose,entry});
const guideB=B('L1','L2','C1','R2',0);
const newA=B('L1','C1','C1','R1',1),newB=B('L1','C1','C1','C2',0);
test('both scenes permit passing plans with genuine spatial change and preserve every note event',()=>{
 for(const [c,a,b] of [[SCENES.guide,GUIDE_BLOCKING,guideB],[SCENES.transfer,newA,newB]]){
  assert.equal(judge(c,a).pass,true);assert.equal(judge(c,b).pass,true);
  const ears=x=>take(c,x).events.map(n=>[n.role,n.t,n.seconds,n.pitch]);
  assert.deepEqual(ears(a),ears(b));
  assert.notDeepEqual(take(c,a).events.map(n=>n.gain),take(c,b).events.map(n=>n.gain));
  assert.ok(compare(c,a,b).change>=.05);assert.equal(compare(c,a,b).pass,true);
  assert.equal(compare(c,a,a).pass,false);
 }
 assert.equal(SCENES.transfer.lead,'b');assert.notEqual(SCENES.guide.tempo,SCENES.transfer.tempo);
 assert.deepEqual(judge(SCENES.guide,blank()),{pass:false,complete:false,issues:[]});
});
test('opposite trajectories with distinct endpoints can collide in the middle; a late entry cannot pass',()=>{
 const c=SCENES.transfer,d=B('L1','R1','R1','L1',1);
 const a=at(c,d,c.lead,8.15),b=at(c,d,c.reply,8.15);
 assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-7,'analytic midpoint crossing');
 const g=judge(c,d);
 assert.equal(g.pass,false);
 const hit=g.issues.find(i=>i.id==='separation');assert.ok(hit);
 assert.ok(hit.at>c.transit[0]&&hit.at<c.transit[1]);
 assert.ok(judge(c,{...newA,entry:2}).issues.some(i=>i.id==='entry'));
});
test('protected text can fail alone despite healthy note gains and unblocked coda; flat and audience are distinct',()=>{
 const c=SCENES.transfer,d=B('C2','C1','L1','C1',0),g=judge(c,d);
 assert.equal(g.pass,false);assert.deepEqual(g.issues.map(x=>x.id),['protected']);
 assert.ok(g.worstGain>=.5);
 assert.ok(take(c,d).events.filter(x=>x.at>=9).every(x=>x.gain>=.5&&!x.blocked&&!x.body));
 assert.equal(compare(c,newA,d).pass,false);
 assert.equal(hitsFlat([0,-4.1],[0,5.4],SCENES.guide.flat),true);
 assert.equal(hitsFlat([0,-4.1],[-2.8,1.15],SCENES.guide.flat),false);
});
