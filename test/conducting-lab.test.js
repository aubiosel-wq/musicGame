import test from 'node:test';
import assert from 'node:assert/strict';
import {ANCHOR,GATES,makeRound,beginTrace,keyboardTrace,keyStroke,traceStroke,gradeRound} from '../src/conducting-lab-model.js';
import {gestureCamera,gateScreen} from '../src/conducting-lab-scene.js';

function move(trace,round,from,to,start,end,count=12){
 for(let i=1;i<=count;i++){const k=i/count;traceStroke(trace,round,from[0]+(to[0]-from[0])*k,from[1]+(to[1]-from[1])*k,start+(end-start)*k);}
}

test('4/4 is down-in-out-up conductor view and the 104-BPM transfer starts at beat three',()=>{
 const a=makeRound('guided'),b=makeRound('transfer');
 assert.deepEqual(a.strokes.slice(0,5),['P','one','two','three','four']);
 assert.deepEqual(b.strokes.slice(0,5),['Q','three','four','one','two']);
 assert.ok(GATES.one.y<0&&GATES.two.x<0&&GATES.three.x>0&&GATES.four.y>0);
 assert.ok(b.beat<a.beat);
 assert.equal(a.times[1],a.beat*4);
 assert.ok(a.strokes.at(-1)==='C');
});
test('continuous valid trajectories pass with proper approach and exact practice/transfer timing',()=>{
 for(const id of ['guided','transfer']){
  const r=makeRound(id),t=beginTrace(...ANCHOR,0);
  let from=ANCHOR;
  r.strokes.forEach((key,i)=>{
   const gate=GATES[key],to=[gate.x,gate.y];
   move(t,r,from,to,r.times[i]-.41,r.times[i]);
   from=to;
  });
  assert.equal(gradeRound(r,t).pass,true,JSON.stringify({id,trace:t,grade:gradeRound(r,t)}));
 }
});
test('jumps, repeats, shortcuts and wrong orders cannot masquerade as technique',()=>{
 const r=makeRound('guided'),t=beginTrace(...ANCHOR,0);
 assert.equal(beginTrace(.6,.6,0),null);
 traceStroke(t,r,0,.84,.05);
 assert.equal(t.index,0);
 assert.equal(t.errors[0].code,'jump');
 const wrong=beginTrace(...ANCHOR,0);
 move(wrong,r,ANCHOR,[.32,.65],0,.4);
 move(wrong,r,[.32,.65],[.32,1.03],.4,.7);
 move(wrong,r,[.32,1.03],[0,1.03],.7,1);
 move(wrong,r,[0,1.03],[0,.82],1,1.25);
 assert.equal(wrong.index,0);
 assert.ok(wrong.errors.some(error=>error.code==='direction'));
 const k=keyboardTrace();
 keyStroke(k,r,'P',r.times[0]);
 keyStroke(k,r,'P',r.times[0]+.35);
 keyStroke(k,r,'three',r.times[1]);
 assert.deepEqual(k.errors.map(i=>i.code),['repeat','order']);
 assert.equal(k.index,1);
});
test('ordering, timing, and release are separate checks',()=>{
 const r=makeRound('transfer'),k=keyboardTrace(),late=keyboardTrace();
 for(const [i,token] of r.strokes.entries()){keyStroke(k,r,token,r.times[i]);keyStroke(late,r,token,r.times[i]+.48);}
 assert.equal(gradeRound(r,k).pass,true);
 const fail=gradeRound(r,late);assert.equal(fail.countOk,true);assert.equal(fail.gestureOk,true);assert.equal(fail.closed,false);assert.equal(fail.timed,0);
});
test('perspective and pointer plane round-trip on both desktop and narrow displays',()=>{
 for(const [w,h] of [[850,411],[294,220]]){
  const cam=gestureCamera(w,h);
  for(const gate of Object.values(GATES)){const positions=cam.inverse(...gateScreen(cam,gate.x,gate.y));assert.ok(Math.hypot(positions[0]-gate.x,positions[1]-gate.y)<1e-10);}
 }
});
