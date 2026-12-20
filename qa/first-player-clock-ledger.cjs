'use strict';
// Independent scheduled-audio oracle. No product imports, browser launch or
// clocks written. Frequencies come from the signed original Hall transport.
const assert=require('node:assert/strict');
const NEUTRAL=320, NOTE={a:[155,433],b:[495,801]};
const eq=(a,b,e=.000003)=>Math.abs(a-b)<=e;
const nearHz=(a,b)=>Math.abs(a-b)<.005;
const requireGroup=(row,expect)=>{
  const sound=row.map(x=>x.hz).sort((a,b)=>a-b),ordered=[...expect].sort((a,b)=>a-b);
  assert.equal(sound.length,ordered.length);
  assert.ok(sound.every((x,i)=>nearHz(x,ordered[i])));
};
function readSchedule(starts,kind){
 assert.ok(['guide','blind'].includes(kind)&&Array.isArray(starts));
 assert.equal(starts.length,kind==='guide'?64:44);
 const dots=starts.filter(n=>nearHz(n.hz,NEUTRAL)).toSorted((a,b)=>a.when-b.when);
 assert.equal(dots.length,24);
 const origin=dots[0].when,step=(dots.at(-1).when-origin)/23;
 assert.ok(eq(step,kind==='guide'?.31:.27));
 for(const [i,d] of dots.entries())assert.ok(eq(d.when,origin+i*step));
 const by=new Map(dots.map((_,i)=>[i,[]]));
 for(const n of starts){
  assert.ok(Number.isFinite(n.hz)&&Number.isFinite(n.when));
  const j=Math.round((n.when-origin)/step);
  assert.ok(by.has(j)&&eq(n.when,origin+j*step));by.get(j).push(n);
 }
 const a=[],b=[];
 for(let i=0;i<24;i++){
  const row=by.get(i),foundA=NOTE.a.some(f=>row.some(n=>nearHz(n.hz,f))),foundB=NOTE.b.some(f=>row.some(n=>nearHz(n.hz,f)));
  requireGroup(row,[NEUTRAL,...foundA?NOTE.a:[],...foundB?NOTE.b:[]]);
  if(i<6){if(foundA)a.push(i);if(foundB)b.push(i);}
  if(i>=6&&i<(kind==='guide'?24:12)){
   assert.equal(foundA,a.includes(i%6));assert.equal(foundB,b.includes(i%6));
  }
  if(kind==='blind'&&i>=12)assert.ok(!foundA&&!foundB,'blind scored phase must not contain scripted guide voices');
 }
 assert.deepEqual([a,b],kind==='guide'?[[0,2,4],[0,3]]:[[1,3,5],[1,4]]);
 return {origin,step,patterns:{a,b},duration:24*step};
}
function signedActions(ledger,variant){
 assert.ok(['late-together','correct'].includes(variant));
 const p=ledger.patterns,m=new Map();
 for(const cycle of [2,3])for(const voice of ['a','b'])for(const tick of p[voice]){
   const i=cycle*6+tick; m.set(i,[...(m.get(i)||[]),voice]);
 }
 const ev=[];
 for(const [i,slots] of m){
  const t=ledger.origin+i*ledger.step,kind=slots.length===2;
  if(variant==='correct'&&kind)ev.push({at:t,key:'Space',tick:i,voices:['a','b']});
  else for(const voice of slots)ev.push({at:t+(kind?(voice==='a'?-.065:.065):0)*(variant==='late-together'?1:0),
      key:voice==='a'?'KeyF':'KeyJ',tick:i,voices:[voice]});
 }
 return ev.toSorted((a,b)=>a.at-b.at);
}
module.exports={readSchedule,signedActions};
if(require.main===module){
 const origin=1.43;
 const sign=(step,a,b,g)=>{
  const seq=[];
  for(let i=0;i<24;i++){
   const when=origin+i*step;seq.push({when,hz:NEUTRAL});
   if(g||i<12){if(a.includes(i%6))for(const hz of NOTE.a)seq.push({when,hz});if(b.includes(i%6))for(const hz of NOTE.b)seq.push({when,hz});}
  }
  return seq;
 };
 const g=readSchedule(sign(.31,[0,2,4],[0,3],true),'guide'),t=readSchedule(sign(.27,[1,3,5],[1,4],false),'blind');
 const wrong=signedActions(g,'late-together'),guided=signedActions(g,'correct'),held=signedActions(t,'correct');
 assert.equal(wrong.length,10);
 assert.equal(guided.length,8);
 assert.equal(held.length,8);
 for(const i of [12,18]){
   const r=wrong.filter(x=>x.tick===i);assert.ok(eq(r[1].at-r[0].at,.13));
 }
 assert.deepEqual(held.map(x=>x.tick),[13,15,16,17,19,21,22,23]);
 const bad=sign(.27,[1,3,5],[1,4],false);bad[1].hz=129;
 assert.throws(()=>readSchedule(bad,'blind'));assert.throws(()=>readSchedule(sign(.31,[0,2,4],[0,3],true),'blind'));
 console.log(JSON.stringify({mode:'offline signed source/action oracle only',wrongJointSeconds:.130,guideActions:guided.length,blindActions:held.length,
  firstBlindEighthTicks:held.map(x=>x.tick),noOtherBrowser:true}));
}
