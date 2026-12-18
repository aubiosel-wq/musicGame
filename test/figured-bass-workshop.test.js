import test from 'node:test';
import assert from 'node:assert/strict';
import {BRIEFS,GUIDE,RANGE,blank,change,wantedPitchClasses,check,playback} from '../src/figured-bass-workshop-model.js';
const cB=[[52,60],[55,60],[60,65],[62,65],[65,67],[64,67]];
const bbA=[[53,58],[55,58],[53,65],[57,65],[58,65],[53,63],[53,62]];
const bbB=[[53,62],[55,67],[58,65],[65,69],[65,70],[63,65],[62,65]];
const choices=([lo,hi])=>Array.from({length:hi-lo+1},(_,i)=>lo+i);
function count(b,prefix=[]){
 if(prefix.length===b.slots.length)return 1;
 let n=0;
 const current={...b,slots:b.slots.slice(0,prefix.length+1)};
 for(const t of choices(RANGE.tenor))for(const a of choices(RANGE.alto)){
  const next=[...prefix,[t,a]];
  if(check(current,next).pass)n+=count(b,next);
 }
 return n;
}
test('literal figures derive different chord collections above the actual fixed bass',()=>{
 const order=b=>b.slots.map(s=>wantedPitchClasses(b,s));
 assert.deepEqual(order(BRIEFS.guide),[[0,4,7],[4,7,0],[5,9,0],[5,9,2],[11,2,5,7],[0,4,7]]);
 assert.deepEqual(order(BRIEFS.transfer),[[2,5,10],[3,7,10],[10,2,5],[0,3,5,9],[2,5,10],[9,0,3,5],[10,2,5]]);
 assert.notDeepEqual(BRIEFS.guide.slots.map(s=>s.figure),BRIEFS.transfer.slots.map(s=>s.figure));
 const changed=change(BRIEFS.guide,blank(BRIEFS.guide),0,'soprano',73);
 assert.deepEqual(changed[0],[null,null]);
});
test('both original outer scores accept multiple distinct authored inner lines',()=>{
 for(const [b,a,alt,n] of [[BRIEFS.guide,GUIDE,cB,17],[BRIEFS.transfer,bbA,bbB,104]]){
  assert.equal(check(b,a).pass,true);assert.equal(check(b,alt).pass,true);
  assert.notDeepEqual(a,alt);assert.equal(count(b),n);
 }
});
test('perfect-parallel and misresolved tendency counterexamples fit every requested chord but fail separately',()=>{
 const g=structuredClone(GUIDE);g[2]=[57,60];
 const parallel=check(BRIEFS.guide,g);
 assert.deepEqual(parallel.issues,[{tag:'parallel',i:2,low:1,high:3,size:0}]);
 assert.equal(parallel.figures,true);assert.equal(parallel.pass,false);
 const h=[[53,58],[55,58],[58,65],[65,69],[58,65],[53,63],[53,62]];
 const tendency=check(BRIEFS.transfer,h);
 assert.deepEqual(tendency.issues,[{tag:'leading',i:4,part:2}]);
 assert.equal(tendency.figures,true);assert.equal(tendency.parallel,true);assert.equal(tendency.pass,false);
 const wrong=structuredClone(bbA);wrong[0][0]=54;
 assert.equal(check(BRIEFS.transfer,wrong).figures,false);
 const broken=structuredClone(bbA);broken[0]=[65,60];
 assert.equal(check(BRIEFS.transfer,broken).shape,false);
});
test('playback sounds four independent lines at scored times, group duration held, invariant outer track',()=>{
 const c=BRIEFS.transfer,a=playback(c,bbA),b=playback(c,bbB),out=p=>p.events.filter(e=>['bass','soprano'].includes(e.part));
 assert.equal(a.events.length,28);assert.equal(b.events.length,28);
 assert.deepEqual(out(a),out(b));assert.notDeepEqual(a.events,b.events);
 assert.equal(playback(c,bbA,{which:'inner'}).events.length,14);
 assert.deepEqual(a.events.slice(-4).map(e=>e.length),Array(4).fill(3*60/96*.97));
});
