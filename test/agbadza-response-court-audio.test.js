import test from 'node:test';
import a from 'node:assert/strict';
import {emptyDraft,update,auditionPlan} from '../src/agbadza-response-model.js';
import {renderAgbadzaResponseCourt,makeAgbadzaResponseCourtTransport} from '../src/agbadza-response-court-audio.js';
class Context{
 constructor(){this.nodes=[];this.destination={};this.state='running';this.currentTime=1;this.listeners={};}
 createGain(){
  const points=[];
  return {points,connect(n){return n;},disconnect(){this.closed=true;},
   gain:{setValueAtTime(...x){points.push(x);},linearRampToValueAtTime(...x){points.push(x);}}};
 }
 createOscillator(){
  const node={};this.nodes.push(node);
  return {frequency:{set value(h){node.intrinsic=h;},setValueAtTime(h,time){Object.assign(node,{h,time});}},
   set type(t){node.shape=t;},start(t){node.start=t;},stop(...x){(node.stop??=[]).push(x);},
   connect(n){node.gain=n;return n;},disconnect(){node.closed=true;},addEventListener(){}};
 }
 addEventListener(k,cb){this.listeners[k]=cb;}
}
test('one declared stroke maps to one true source clock and shape, and no source is invented to fill a partial draft',()=>{
 const id='guide',open=update(id,emptyDraft(id),{type:'hit',cycle:0,phase:4,value:'open'});
 const c=new Context(),p=auditionPlan(id,open,'response');
 const g=renderAgbadzaResponseCourt(c,p,1.1);
 a.equal(g.seconds,6);a.equal(c.nodes.length,1);
 const [n]=c.nodes;
 a.equal(n.start,2.1);a.equal(n.time,n.start);a.equal(n.shape,'triangle');a.equal(n.intrinsic,n.h);
 a.ok(Math.abs(n.h-261.625565)<1e-6);a.deepEqual(n.stop,[[1.1+1.095]]);
 a.deepEqual(n.gain.points.map(p=>p[0]),[0,.115,.115,0]);
 g.stop();a.ok(n.closed&&n.gain.closed&&n.stop.at(-1).length===0);
 a.throws(()=>renderAgbadzaResponseCourt(c,{...p,events:[{...p.events[0],atTick:11}]}),/Invalid actual synthetic/);
 a.equal(c.nodes.length,1);
});
test('cold response allocates no native audio; cancel during permission cannot later earn source playback',async()=>{
 const c=new Context(),id='transfer',d=emptyDraft(id);let allocate=0,grant,completion=[];
 c.state='suspended';c.resume=()=>new Promise(r=>{grant=r;}).then(()=>{c.state='running';});
 const t=makeAgbadzaResponseCourtTransport(()=>{allocate++;return c;});
 const report=x=>completion.push(x);
 a.equal(await t.start(auditionPlan(id,d,'response'),report),null);a.equal(allocate,0);
 const waiting=t.start(auditionPlan(id,d,'source'),report);
 t.stop();grant();a.equal(await waiting,null);a.equal(c.nodes.length,0);a.deepEqual(completion,[]);
 const running=await t.start(auditionPlan(id,d,'lead'),report);
 a.equal(c.nodes.length,4);a.ok(running.elapsed()<0);
 c.state='suspended';c.listeners.statechange();a.deepEqual(completion,[false]);a.equal(running.elapsed(),null);
});
