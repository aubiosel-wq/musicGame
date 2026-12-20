import test from 'node:test';
import a from 'node:assert/strict';
import {emptyDraft,update,auditionPlan} from '../src/open-figured-bass-model.js';
import {renderOpenFiguredBass,makeOpenFiguredBassTransport} from '../src/open-figured-bass-audio.js';

class Context{
 constructor(){this.created=[];this.currentTime=1;this.destination={};this.state='running';this.listeners={};}
 createGain(){
  const events=[],connected=[];
  return {events,connected,connect(n){connected.push(n);return n;},
   disconnect(){this.disconnected=true;},gain:{setValueAtTime(...x){events.push(['set',...x]);},linearRampToValueAtTime(...x){events.push(['ramp',...x]);}}};
 }
 createOscillator(){
  const trace={starts:[],stops:[],pitch:[],connected:[]};this.created.push(trace);
  return {get type(){return trace.type;},set type(s){trace.type=s;},frequency:{setValueAtTime(...x){trace.pitch.push(x);}},
   connect(n){trace.connected.push(n);return n;},disconnect(){trace.disconnected=true;},
   start(t){trace.starts.push(t);},stop(...args){trace.stops.push(args);},addEventListener(){}};
 }
 addEventListener(k,fn){this.listeners[k]=fn;}
}

test('empty soprano creates no nodes and a repeated equal MIDI is separately released and attacked at its own gate',()=>{
 const c=new Context(),id='guide';
 let d=emptyDraft(id);
 const blank=auditionPlan(id,d,'soprano');renderOpenFiguredBass(c,blank);
 a.equal(c.created.length,0);
 for(const slot of [0,1])d=update(id,d,{type:'pitch',slot,part:'soprano',value:67});
 const plan=auditionPlan(id,d,'soprano'),graph=renderOpenFiguredBass(c,plan,1);
 a.equal(graph.seconds,4.8);
 a.deepEqual(c.created.map(x=>x.starts),[[1],[1.6]]);
 a.deepEqual(c.created.map(x=>x.stops),[[[1.6]],[[2.2]]]);
 a.ok(c.created.every(x=>x.type==='triangle'));
 a.equal(c.created[0].pitch[0][0],c.created[1].pitch[0][0]);
 for(const point of c.created){
  const [envelope]=point.connected;
  a.deepEqual(envelope.events.map(x=>x[1]),[0,.092,.092*.48,0]);
  a.equal(point.starts[0],envelope.events[0][2]);
  a.equal(point.stops[0][0],envelope.events.at(-1)[2]);
 }
 graph.stop();
 a.ok(c.created.every(x=>x.disconnected&&x.connected[0].disconnected&&x.stops.at(-1).length===0));
 const altered={...plan,events:[{...plan.events[0],atMs:1}]};
 a.throws(()=>renderOpenFiguredBass(c,altered,1),/Invalid written note/);
 a.equal(c.created.length,2);
});

test('empty audible selection and cancelled permission cannot manufacture audio or a completion',async()=>{
 const c=new Context();let made=0,resolve,reported=[];
 c.state='suspended';
 c.resume=()=>new Promise(r=>{resolve=r;}).then(()=>{c.state='running';});
 const transport=makeOpenFiguredBassTransport(()=>{made++;return c;});
 const id='transfer',d=emptyDraft(id);
 const done=result=>reported.push(result);
 a.equal(await transport.start(auditionPlan(id,d,'soprano'),done),null);
 a.equal(made,0);
 const pending=transport.start(auditionPlan(id,d,'bass'),done);
 transport.stop();resolve();
 a.equal(await pending,null);a.equal(made,1);a.equal(c.created.length,0);a.deepEqual(reported,[]);
 const play=await transport.start(auditionPlan(id,d,'bass'),done);
 a.equal(c.created.length,5);a.ok(play.elapsed()<0);
 c.state='suspended';c.listeners.statechange();
 a.equal(play.elapsed(),null);a.deepEqual(reported,[false]);
 a.ok(c.created.every(x=>x.disconnected&&x.stops.at(-1).length===0));
});
