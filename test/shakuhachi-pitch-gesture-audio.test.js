import test from 'node:test';
import a from 'node:assert/strict';
import {emptyDraft,update,auditionPlan} from '../src/shakuhachi-pitch-gesture-model.js';
import {renderShakuhachiPitchGesture,makeShakuhachiPitchGestureTransport} from '../src/shakuhachi-pitch-gesture-audio.js';
const keys=['depart','reach','leave','home'];
const write=(id,knots,gesture,breath)=>{
 let d=update(id,emptyDraft(id),{type:'gesture',value:gesture});
 d=update(id,d,{type:'breath',value:breath});
 return knots.reduce((acc,v,i)=>update(id,acc,{type:'knot',key:keys[i],value:v}),d);
};
class Mock {
 constructor(){this.nodes=[];this.destination={};this.state='running';this.currentTime=1;this.listeners={};}
 createGain(){
  const trace=[];
  return {trace,connect(x){return x;},disconnect(){this.detached=true;},
   gain:{setValueAtTime(...args){trace.push(['s',...args]);},linearRampToValueAtTime(...args){trace.push(['l',...args]);}}};
 }
 createOscillator(){
  const calls={freq:[],off:[]};this.nodes.push(calls);
  return {frequency:{setValueAtTime(...x){calls.freq.push(['s',...x]);},
       exponentialRampToValueAtTime(...x){calls.freq.push(['e',...x]);}},
   set type(s){calls.type=s;},start(t){calls.on=t;},stop(...x){calls.off.push(x);},
   connect(x){calls.envelope=x;return x;},disconnect(){calls.detached=true;},addEventListener(){}};
 }
 addEventListener(k,cb){this.listeners[k]=cb;}
}
test('Meri and kari are scheduled as one literal frequency curve per start, and split does not alter the target at the seam',()=>{
 for(const [id,knots,gesture,seam] of [['guide',[2,4,6,8],'meri',1.1],['transfer',[3,6,8,10],'kari',1.89]]){
  const c=new Mock(),d=write(id,knots,gesture,'continuous'),f=write(id,knots,gesture,'reattack');
  const held=auditionPlan(id,d,'tube'),split=auditionPlan(id,f,'tube');
  const graph1=renderShakuhachiPitchGesture(c,held,2),graph2=renderShakuhachiPitchGesture(c,split,2);
  a.equal(c.nodes.length,3);
  const [one,first,second]=c.nodes;
  a.equal(one.on,first.on);a.equal(one.off[0][0],second.off[0][0]);
  a.equal(first.off[0][0],2+seam);a.equal(second.on,2+seam);
  a.equal(first.freq.at(-1)[1],second.freq[0][1]);
  const deltaSign=gesture==='meri'?-1:1;
  a.equal(Math.sign(one.freq[2][1]-one.freq[0][1]),deltaSign);
  a.ok(c.nodes.every(n=>n.type==='triangle'&&n.freq[0][0]==='s'&&n.freq.slice(1).every(x=>x[0]==='e')));
  for(const node of c.nodes){
   a.equal(node.envelope.trace[0][1],0);
   a.equal(node.envelope.trace[0][2],node.on);
   a.equal(node.envelope.trace.at(-1)[2],node.off[0][0]);
  }
  graph1.stop();graph2.stop();
  a.ok(c.nodes.every(n=>n.detached&&n.envelope.detached&&n.off.at(-1).length===0));
  const bad={...held,events:[{...held.events[0],knots:held.events[0].knots.map((k,i)=>i===0?{...k,hz:k.hz+10}:k)}]};
  a.throws(()=>renderShakuhachiPitchGesture(c,bad,2),/Invalid synthetic tone/);
  a.equal(c.nodes.length,3);
 }
});
test('blank tube and stale permission cannot create a tone or a receipt',async()=>{
 let factory=0,resolve,done=[];
 const ctx=new Mock();ctx.state='suspended';
 ctx.resume=()=>new Promise(r=>{resolve=r;}).then(()=>{ctx.state='running';});
 const sound=makeShakuhachiPitchGestureTransport(()=>{factory++;return ctx;});
 const id='guide',d=emptyDraft(id),finish=x=>done.push(x);
 a.equal(await sound.start(auditionPlan(id,d,'tube'),finish),null);a.equal(factory,0);
 const pending=sound.start(auditionPlan(id,d,'reference'),finish);
 sound.stop();resolve();
 a.equal(await pending,null);a.deepEqual(ctx.nodes,[]);a.deepEqual(done,[]);
 const start=await sound.start(auditionPlan(id,d,'reference'),finish);a.equal(ctx.nodes.length,4);a.ok(start.elapsed()<0);
 ctx.state='suspended';ctx.listeners.statechange();a.deepEqual(done,[false]);a.equal(start.elapsed(),null);
});
