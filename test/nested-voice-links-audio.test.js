import test from 'node:test';
import a from 'node:assert/strict';
import { emptyDraft,update,auditionPlan } from '../src/nested-voice-links-model.js';
import { renderNestedVoiceLinks,makeNestedVoiceTransport } from '../src/nested-voice-links-audio.js';

const param=()=>({calls:[],setValueAtTime(v,t){this.calls.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.calls.push(['ramp',v,t]);}});
const node=()=>({c:0,connect(n){return n;},disconnect(){this.c++;}});
function fixture(){
 const osc=[],gains=[],listeners=new Map();
 return {state:'running',currentTime:0,destination:node(),osc,gains,listeners,
   addEventListener(k,v){listeners.set(k,v);},
   createGain(){const n={...node(),gain:param()};gains.push(n);return n;},
   createOscillator(){const n={...node(),frequency:param(),on:[],off:[],start(t){this.on.push(t);},stop(t){this.off.push(t);}};osc.push(n);return n;},
 };
}
test('fixed source renderer cannot merge a repeated same-pitch source or inherit analysis branch',()=>{
 const id='transfer',auth=emptyDraft(id),changed=update(id,auth,{type:'branch',lane:'bass',value:'second'});
 const x=fixture(), y=fixture(),t=ms=>.1+ms/1000;
 renderNestedVoiceLinks(x,auditionPlan(id,auth,'upper'),.1);
 renderNestedVoiceLinks(y,auditionPlan(id,changed,'upper'),.1);
 a.equal(x.osc.length,8);
 a.deepEqual(x.osc.map(n=>[n.on,n.off,n.frequency.calls]),y.osc.map(n=>[n.on,n.off,n.frequency.calls]));
 a.deepEqual(x.osc[1].on,[t(1080)]);a.deepEqual(x.osc[2].on,[t(1890)]);
 a.equal(x.osc[1].frequency.calls[0][1],x.osc[2].frequency.calls[0][1]);
 a.ok(x.osc.every(n=>n.type==='triangle'));
});
test('a malformed scope / out-of-range time is rejected before wires; suspended sounds cannot report completion',async()=>{
 const all=auditionPlan('guide'),f=fixture(),bad={...all,scope:'upper'};
 a.throws(()=>renderNestedVoiceLinks(f,bad,.1),RangeError);
 a.throws(()=>renderNestedVoiceLinks(f,{...all,events:[{...all.events[0],endMs:all.durationMs+1}]},.1),RangeError);
 a.equal(f.osc.length+f.gains.length,0);
 const callbacks=[],t=makeNestedVoiceTransport(()=>f),n=await t.start(all,x=>callbacks.push(x));
 a.equal(f.osc.length,15);a.ok(n.elapsed()<0);
 f.state='suspended';f.listeners.get('statechange')();
 a.deepEqual(callbacks,[false]);a.equal(n.elapsed(),null);a.ok(f.osc.every(x=>x.off.length===2&&x.c===1));
 let resume;f.resume=()=>new Promise(r=>{resume=r;});
 const pending=t.start(all,x=>callbacks.push(x));t.stop();f.state='running';resume();
 a.equal(await pending,null);a.equal(f.osc.length,15);a.deepEqual(callbacks,[false]);
});
