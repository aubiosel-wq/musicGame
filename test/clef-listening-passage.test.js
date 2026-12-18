import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUNDS,VOICES,convert,valid,place,grade,render,measure,STAFF_MIN,STAFF_MAX} from '../src/clef-listening-passage-model.js';
import {scoreSurface,staffCaption} from '../src/clef-listening-passage-scene.js';
const blank=()=>({upper:[],lower:[]});
function write(r){
 return Object.fromEntries(VOICES.map(v=>[v,r.score[v].map(([at,midi,dur])=>{
  for(const alter of [0,1,-1])for(let step=STAFF_MIN;step<=STAFF_MAX;step++){
   if(convert(r.clefs[v],step,alter).midi===midi)return {at,dur,step,alter};
  }
  return null;
 })]));
}
test('real treble, bass, alto and tenor reference lines are different coordinates',()=>{
 assert.deepEqual(['treble','bass','alto','tenor'].map(v=>convert(v,0).midi),[64,43,53,50]);
 assert.equal(convert('treble',2).text,'G4');assert.equal(convert('bass',6).text,'F3');
 assert.equal(convert('alto',4).text,'C4');assert.equal(convert('tenor',6).text,'C4');
 assert.equal(convert('tenor',-3).text,'A2');assert.equal(convert('treble',1,1).text,'F♯4');
 assert.equal(convert('alto',13),null);assert.equal(convert('none',1),null);
});
test('both new phrases can be reconstructed at exact sounding pitches in their separate clefs',()=>{
 for(const r of Object.values(ROUNDS)){
  const d=write(r);
  assert.ok(VOICES.every(v=>d[v].every(Boolean)));assert.equal(grade(r,d,r.anchors).pass,true);
  assert.deepEqual(render(r,d).events.map(({when,midi,end})=>[when,midi,end]),render(r).events.map(({when,midi,end})=>[when,midi,end]));
 }
});
test('correct onset dates and staff shapes in a wrong clef do not score the pitches; wrong lengths also fail',()=>{
 const r=ROUNDS.transfer,d=write(r),sameShapes={...d,lower:d.lower.map(n=>({...n,step:n.step+1}))};
 assert.equal(grade(r,sameShapes,r.anchors).pass,false);
 assert.ok(grade(r,sameShapes,r.anchors).voices.lower.some(n=>n.type==='pitch'));
 assert.equal(grade(r,{...d,upper:d.upper.slice(1)},r.anchors).voices.upper[0].type,'missing');
 const wrong={...d,upper:d.upper.map((n,i)=>i===0?{...n,dur:2}:n)};
 assert.ok(grade(r,wrong,r.anchors).voices.upper.some(n=>n.type==='length'));
 assert.ok(grade(r,wrong,r.anchors).voices.upper.some(n=>n.type==='overlap'));
});
test('the two exact structural anchors must follow the corresponding implied harmony',()=>{
 for(const r of Object.values(ROUNDS)){
  const draft=write(r),off={dominant:r.anchors.tonic,tonic:r.anchors.dominant};
  const score=grade(r,draft,off);
  assert.deepEqual(score.voices,{upper:[],lower:[]});
  assert.deepEqual(score.anchors,{dominant:false,tonic:false});assert.equal(score.pass,false);
  const pitchAt=(v,t)=>r.score[v].find(n=>n[0]===t)?.[1];
  const d=pitchAt('lower',r.anchors.dominant),i=pitchAt('lower',r.anchors.tonic);
  assert.equal((d-i+24)%12,7);
 }
});
test('pickup and changing meter across cases affect score bar dimensions, but the counted preroll is never written',()=>{
 const g=ROUNDS.guide,t=ROUNDS.transfer;
 assert.deepEqual(measure(g,0),{bar:0,tick:0,from:0,to:2});
 assert.deepEqual(measure(g,17),{bar:2,tick:7,from:10,to:18});
 assert.deepEqual(measure(t,7),{bar:2,tick:0,from:7,to:13});
 assert.deepEqual(render(g).clicks.map(x=>x.accent),[true,false,true,false]);
 assert.deepEqual(render(t).clicks.map(x=>x.accent),[true,false,false,true,false,false]);
 assert.ok(Math.abs(render(t).step*3-60/t.bpm)<1e-12);
 assert.ok(Math.abs(render(g).step*2-60/g.bpm)<1e-12);
 assert.equal(render(g).events[0].when,4*render(g).step);
 assert.equal(render(t).events[0].when,6*render(t).step);
 assert.ok(render(g,null,'upper').events.every(x=>x.voice==='upper'));
 assert.equal(render(t,null,'upper'),null);
});
test('same staff may hold notes across measures but cannot be given overlapping or out-of-range notes',()=>{
 const r=ROUNDS.guide,start=blank();
 const good=place(r,start,'upper',{at:7,dur:4,step:4,alter:0});
 assert.notEqual(good,null);assert.deepEqual(start,blank());
 assert.equal(place(r,good,'upper',{at:10,dur:1,step:2,alter:1}),null);
 assert.equal(valid(r,'upper',{at:25,dur:2,step:3,alter:0}),null);
 assert.deepEqual(place(r,good,'upper',{at:7},true),blank());
});
test('all lead-in/full-measure pitch markers fit the projected upper and lower surfaces at narrow and desktop',()=>{
 for(const [w,h] of [[275,300],[330,300],[680,440],[960,440]])for(const r of Object.values(ROUNDS)){
  for(const view of [measure(r,0),measure(r,r.pickup),measure(r,r.end-1)])for(const v of VOICES){
   const p=scoreSurface(w,h,view,v);
   const cap=staffCaption(w,h,view,v);
   if(v==='upper')assert.ok(cap.y+cap.font*.75+1<cap.otherTop);
   for(let i=view.from;i<view.to;i++)for(const step of [STAFF_MIN,STAFF_MAX]){
    const [x,y]=p.point(i,step);assert.ok(x>15&&x<w-12&&y>14&&y<h-20);
   }
  }
 }
});
