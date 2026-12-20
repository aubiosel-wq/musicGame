import test from 'node:test';
import assert from 'node:assert/strict';
import {renderRehearsalRubric,makeRehearsalRubricTransport} from '../src/rehearsal-rubric-audio.js';
const param=()=>({calls:[],setValueAtTime(v,t){this.calls.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.calls.push(['ramp',v,t]);}});
const link=()=>({disconnected:0,connect(x){return x;},disconnect(){this.disconnected++;}});
function context(){
 const osc=[],gains=[],handlers=new Map();
 return { currentTime:0,state:'running',destination:link(),osc,gains,handlers,
  createGain(){const n={...link(),gain:param()};gains.push(n);return n;},
  createOscillator(){const n={...link(),frequency:param(),ons:[],offs:[],start(t){this.ons.push(t);},stop(t){this.offs.push(t);}};osc.push(n);return n;},
  addEventListener(k,v){handlers.set(k,v);},
 };
}
const voice=(a,b)=>({role:'ensemble',wave:'triangle',gain:.115,attackMs:8,releaseMs:24,midi:60,hz:261.6255653005986,startMs:a,endMs:b});
const take=(events,observed={atTick:0,endTick:8})=>({mode:'take',durationMs:2000,tickMs:250,observed,events});
test('same pitch true attack vs one carried note is an actual graph distinction',()=>{
 const s=context(),r=context();
 const at=x=>.1+x/1000;
 renderRehearsalRubric(s,take([voice(0,1000)]),.1);
 renderRehearsalRubric(r,take([voice(0,500),voice(500,1000)]),.1);
 assert.deepEqual(s.osc.map(n=>[n.ons,n.offs]),[[[at(0)],[at(1000)]]]);
 assert.deepEqual(r.osc.map(n=>[n.ons,n.offs]),[[[at(0)],[at(500)]],[[at(500)],[at(1000)]]]);
 assert.deepEqual(r.gains[2].gain.calls[0],['set',0,at(500)]);
 assert.ok(s.gains[1].gain.calls.every(n=>n[2]!==at(500)));
});
test('unavailable recorded interval cannot schedule either a band cue or an ensemble event',()=>{
 const c=context(),partial=take([voice(0,500),voice(500,1000)],{atTick:0,endTick:4});
 renderRehearsalRubric(c,partial,.1);
 assert.equal(c.osc.length,2);
 const r=context(),bad={...partial,events:[...partial.events,{...voice(1500,1750),role:'band'}]};
 assert.throws(()=>renderRehearsalRubric(r,bad,.1),RangeError);
 assert.equal(r.gains.length,0);
});
test('aborted observations cannot complete on a suspended context or a stale resume',async()=>{
 const c=context(), done=[],t=makeRehearsalRubricTransport(()=>c),p=take([voice(0,1000)]);
 const live=await t.start(p,x=>done.push(x));
 assert.ok(live.elapsed()<0);c.state='suspended';c.handlers.get('statechange')();
 assert.deepEqual(done,[false]);assert.equal(live.elapsed(),null);assert.equal(c.osc[0].offs.length,2);
 let ready;c.resume=()=>new Promise(r=>{ready=r;});
 const next=t.start(p,x=>done.push(x));t.stop();c.state='running';ready();
 assert.equal(await next,null);assert.equal(c.osc.length,1);
});
