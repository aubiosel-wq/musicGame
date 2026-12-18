import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,LABELS,TOLERANCE,blank,fit,inspect,assess,planAudio,soundPeek} from '../src/sync-conform-lab-model.js';
const solved=c=>({pairs:LABELS.map(x=>c.peaks.find(n=>n.truth===x).id),mode:'hold'});

test('novel slate layouts independently distinguish fixed offset, affine drift and no global fit',()=>{
 for(const [i,c] of CASES.entries()){
  const d=solved(c),mode=['slide','stretch','hold'][i];d.mode=mode;
  const a=assess(c,d);
  assert.equal(a.expected,mode);assert.equal(a.pass,true);
  assert.equal(assess(c,{...d,mode:mode==='stretch'?'slide':'stretch'}).pass,false);
  assert.equal(new Set(c.picture.map(x=>x.frame)).size,4);
  for(const x of c.picture)assert.equal(x.frame/c.fps,x.at);
 }
 const c=CASES[2],p=solved(c),a=assess(c,p);
 assert.equal(a.stretch.residuals[0],0);
 assert.ok(Math.abs(a.stretch.residuals[3])<1e-8);
 assert.ok(a.stretch.residuals.slice(1,3).some(r=>Math.abs(r)>2*TOLERANCE)); // even any allowable endpoint wiggling cannot fix such a check point
 assert.equal(inspect(c,p,'stretch').within,false);
});
test('wrong peak, reused peak, reversed boundaries, and head-only nominal alignment do not qualify',()=>{
 const c=CASES[1],d={...solved(c),mode:'stretch'},bad=c.peaks.find(x=>x.truth===null);
 assert.equal(assess(c,{...d,pairs:[d.pairs[0],bad.id,...d.pairs.slice(2)]}).pass,false);
 assert.equal(assess(c,{...d,pairs:[d.pairs[0],d.pairs[0],...d.pairs.slice(2)]}).pass,false);
 assert.equal(assess(c,blank()).pass,false);
 assert.equal(fit(c,{...d,pairs:[d.pairs[3],d.pairs[1],d.pairs[2],d.pairs[0]]},'stretch'),null);
 const shift=inspect(c,d,'slide');
 assert.equal(shift.residuals[0],0);
 assert.ok(Math.abs(shift.residuals[3])>TOLERANCE);
 assert.notEqual(CASES[0].fps,c.fps);
});
test('synthetic audition re-times the whole audio take and keeps picture and pitch invariant',()=>{
 const c=CASES[1],d={...solved(c),mode:'stretch'},r=planAudio(c,d),q=planAudio(c,d,'candidate');
 assert.deepEqual(r.events.filter(x=>x.kind==='picture'),q.events.filter(x=>x.kind==='picture'));
 const raw=r.events.filter(x=>x.kind==='take'),fixed=q.events.filter(x=>x.kind==='take'),f=fit(c,d,'stretch');
 assert.equal(raw.length,9);assert.equal(fixed.length,9);
 assert.deepEqual(raw.map(x=>x.hz),fixed.map(x=>x.hz));
 for(const [i,n] of raw.entries()){
  assert.ok(Math.abs(f.transform(n.at)-fixed[i].at)<1e-8);
  assert.ok(Math.abs(n.dur/f.rate-fixed[i].dur)<1e-8);
 }
 assert.ok(Math.abs(fixed[0].at-raw[0].at)>.10);
 assert.equal(planAudio(c,blank(),'candidate'),null);
 assert.ok(planAudio(c,d,'candidate',2).duration<1.3);
 const s=soundPeek(c,d.pairs[0]);
 assert.ok(Math.abs(s.events[1].at-s.events[0].at-c.peaks.find(x=>x.id===d.pairs[0]).pulses[1])<1e-9);
});
