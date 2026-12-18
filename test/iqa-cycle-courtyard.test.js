import test from 'node:test';
import assert from 'node:assert/strict';
import {PATTERNS,FORMS,COUNT,EMPTY,projected,transport,grade,skeleton,setMark,orderTrials} from '../src/iqa-cycle-courtyard-model.js';
import {courtLayout} from '../src/iqa-cycle-courtyard-scene.js';
test('two named frames share 16 subdivisions but not dum/tak pitch classes or positions',()=>{
 const m=skeleton(PATTERNS.masmudi),w=skeleton(PATTERNS.wahda);
 assert.equal(m.length,COUNT);assert.equal(w.length,COUNT);
 assert.deepEqual(m.flatMap((x,i)=>x==='dum'?[i]:[]),[0,2,8]);
 assert.deepEqual(w.flatMap((x,i)=>x==='dum'?[i]:[]),[0,8]);
 assert.deepEqual(m.flatMap((x,i)=>x==='tak'?[i]:[]),[6,12,14]);
 assert.deepEqual(w.flatMap((x,i)=>x==='tak'?[i]:[]),[3,6,12]);
 assert.equal(grade(PATTERNS.masmudi,w,'masmudi').pass,false);
});
test('equal counts with structurally shifted or exchanged hits are not awarded',()=>{
 const p=PATTERNS.masmudi,m=skeleton(p);
 const cir=m.slice(1).concat(m[0]);
 assert.equal(cir.filter(Boolean).length,m.filter(Boolean).length);
 assert.equal(grade(p,cir,p.id).pass,false);
 const wrong=m.slice();[wrong[2],wrong[6]]=[wrong[6],wrong[2]];
 assert.equal(grade(p,wrong,p.id).pass,false);
 assert.equal(grade(p,m,'wahda').pass,false);
});
test('hidden trials balance gross strike counts at both tempos without changing either skeleton',()=>{
 assert.deepEqual(orderTrials(()=>.999999),[1,2,3,0]);
 const changed=orderTrials(()=>0);
 assert.notDeepEqual(changed,[1,2,3,0]);assert.deepEqual(changed.sort(),[0,1,2,3]);
 const byTempo={};
 for(const f of FORMS){
  const p=PATTERNS[f.p],actual=projected(p,f.add);
  const samples=transport(actual,f.tempo,3).events.filter(x=>x.cycle===0);
  (byTempo[f.tempo]??=[]).push({id:p.id,count:samples.length});
 }
 for(const group of Object.values(byTempo)){
  assert.equal(group.length,2);assert.notEqual(group[0].id,group[1].id);
  assert.deepEqual(group.map(s=>s.count),[8,8]);
 }
});
test('alternate decorative choices do not replace or invent anchors',()=>{
 for(const f of FORMS){
  const p=PATTERNS[f.p],proof=grade(p,projected(p,f.add),p.id);
  assert.equal(proof.pass,true);assert.deepEqual(proof.extras,f.add);
  assert.equal(grade(p,projected(p,f.add),p.id,false).pass,false);
  const mis=setMark(skeleton(p),0,'ornament');
  assert.equal(grade(p,mis,p.id).issues[0].type,'wrong-anchor');
 }
 const p=PATTERNS.wahda;
 const four=projected(p,[1,2,4,5]);
 assert.ok(grade(p,four,p.id).issues.some(x=>x.type==='ornaments'));
});
test('the same quarter-note tempo comparison has identical period but positions/density are different',()=>{
 const m=transport(skeleton(PATTERNS.masmudi),84,3),w=transport(skeleton(PATTERNS.wahda),84,3);
 assert.equal(m.duration,w.duration);assert.equal(m.step,w.step);
 assert.equal(m.events.filter(n=>n.mark==='click').length,2);
 assert.equal(m.events[2].when,4*m.step);
 for(const plan of [m,w])for(const c of [0,1,2]){
  const down=plan.events.find(n=>n.cycle===c);
  assert.equal(down.when,(16*c+4)*plan.step);
  assert.equal(down.mark,'dum');
 }
 assert.notDeepEqual(m.events,w.events);
});
test('invalid/missing marks cannot pass; project preserves user data immutably',()=>{
 const draft=EMPTY(),copy=setMark(draft,3,'tak');
 assert.equal(copy[3],'tak');assert.equal(draft[3],'');
 assert.equal(setMark(draft,-1,'dum'),null);assert.equal(setMark(draft,1,'drum'),null);
 assert.equal(transport(draft,40),null);assert.equal(transport([],84),null);assert.equal(transport(Array(16),84),null);
 assert.equal(grade(PATTERNS.wahda,['dum'],'wahda').pass,false);
});
test('all 16 projected pads and the center/rim area fit genuine compact and desktop canvases',()=>{
 for(const [w,h] of [[275,280],[310,295],[648,410],[950,440]]){
  const v=courtLayout(w,h);
  for(const p of v.points)assert.ok(p.x-p.r>=0&&p.x+p.r<=w&&p.y-p.r>=0&&p.y+p.r<=h);
  assert.ok(v.dx/v.rx<.7&&v.dy/v.ry<.7);
  const wrap=v.points.at(-1),first=v.points[0];
  assert.ok(Math.hypot(wrap.x-first.x,wrap.y-first.y)>first.r+wrap.r+2);
 }
});
