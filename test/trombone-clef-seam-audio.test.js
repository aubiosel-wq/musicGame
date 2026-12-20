import test from 'node:test';
import a from 'node:assert/strict';
import {auditionPlan,getStudy} from '../src/trombone-clef-seam-model.js';
import {renderTromboneClefSeam,makeTromboneClefTransport} from '../src/trombone-clef-seam-audio.js';
import {projectTromboneClefSeam,hitTromboneClefSeam} from '../src/trombone-clef-seam-scene.js';

const fn=()=>({calls:[],setValueAtTime(v,t){this.calls.push(['set',v,t]);},linearRampToValueAtTime(v,t){this.calls.push(['ramp',v,t]);}});
const link=()=>({removed:0,connect(v){return v;},disconnect(){this.removed++;}});
function fixture(state='running'){
 const osc=[],amp=[],handlers=new Map();
 return {
  state,osc,amp,handlers,currentTime:0,destination:link(),addEventListener(n,f){handlers.set(n,f);},
  createGain(){const n={...link(),gain:fn()};amp.push(n);return n;},
  createOscillator(){const n={...link(),frequency:fn(),starts:[],stops:[],start(t){this.starts.push(t);},stop(t){this.stops.push(t);}};osc.push(n);return n;},
 };
}

test('native-shaped oscillator starts and gains are scheduled once across true tie and twice for new attack',()=>{
 const at=ms=>.1+ms/1000, g=fixture(), t=fixture();
 const first=renderTromboneClefSeam(g,auditionPlan('guide'),.1), next=renderTromboneClefSeam(t,auditionPlan('transfer'),.1);
 a.equal(first.seconds,3.36);a.equal(next.seconds,3.3);
 a.deepEqual(g.osc.map(n=>n.starts[0]),[0,480,1440,2400,2880].map(at));
 a.deepEqual(t.osc.map(n=>n.starts[0]),[0,550,1100,1650,2200,2750].map(at));
 a.deepEqual(g.osc[2].stops,[at(2400)]);
 a.ok(g.amp[3].gain.calls.every(r=>r[2]!==at(1920)));
 a.deepEqual(t.osc[2].stops,[at(1650)]);
 a.deepEqual(t.amp[4].gain.calls[0],['set',0,at(1650)]);
 first.stop();first.stop();a.deepEqual(g.osc.map(n=>n.stops.length),[2,2,2,2,2]);
 a.ok(g.amp.every(x=>x.removed===1));
 next.stop();
});

test('bad timeline is rejected before creating nodes; suspended runs cannot earn sound evidence',async()=>{
 const f=fixture(), original=auditionPlan('guide'), bad={...original,events:[...original.events.slice(0,-1),{...original.events.at(-1),endMs:9999}]};
 a.throws(()=>renderTromboneClefSeam(f,bad,.1),RangeError);
 a.equal(f.osc.length+f.amp.length,0);
 const receipt=[],t=makeTromboneClefTransport(()=>f), hold=await t.start(original,x=>receipt.push(x));
 a.ok(hold.elapsed()<0);
 f.currentTime=.351;a.ok(hold.elapsed()>250);
 f.state='suspended';f.handlers.get('statechange')();f.handlers.get('statechange')();
 a.equal(hold.elapsed(),null);a.deepEqual(receipt,[false]);
 let resume;f.resume=()=>new Promise(r=>{resume=r;});
 const pending=t.start(original,x=>receipt.push(x));
 t.stop();f.state='running';resume();a.equal(await pending,null);
 a.deepEqual(receipt,[false]);
});

test('staff coordinate and mechanical hit boxes are independently usable down to narrow and are half-open',()=>{
 for(const id of ['guide','transfer']){
  const s=getStudy(id);
  for(const w of [211,256,277,302,480,920]){
   const p=projectTromboneClefSeam(w,520,s,{slot:1});
   a.equal(p.targets.length,14);
   a.deepEqual(p.boards.map(b=>b.clef),s.slots.map(x=>x.clef));
   a.equal(p.boards[0].step,p.boards[1].step);
   a.ok(p.boards[0].byStaff(6)<p.boards[0].byStaff(0));
   for(const x of p.targets){
    a.ok(x.w>=44&&x.h>=44);
    a.deepEqual(hitTromboneClefSeam(p,x.x+x.w/2,x.y+x.h/2),x);
    a.notEqual(hitTromboneClefSeam(p,x.right,x.y+10),x);
   }
  }
 }
});
