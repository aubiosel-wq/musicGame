import test from 'node:test';import assert from 'node:assert/strict';
import{MODES,freshPatch,patchSize,patchAccent,pulsePlan,auditPulseGrid,scorePatch,voiceHz,voiceAmp,routeScore}from'../src/pulse-chamber-model.js';
const patch=k=>({groups:[...MODES[k].groups],accent:[...MODES[k].accent]});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
test('C01.03 cases fix four equal quarters while changing specified order, tempo and route accent',()=>{
 assert.equal(MODES.guide.groups.length,4);assert.equal(MODES.transfer.groups.length,4);
 assert.ok(MODES.transfer.groups.every((n,b)=>n!==MODES.guide.groups[b]));
 assert.notEqual(MODES.guide.tempo,MODES.transfer.tempo);assert.notDeepEqual(MODES.guide.accent,MODES.transfer.accent);
 for(const k of Object.keys(MODES)){const m=MODES[k],r=scorePatch(patch(k),m);assert.deepEqual(r,{group:[true,true,true,true],correct:4,accent:true,grid:true,pass:true});}
 const a=scorePatch(patch('guide'),MODES.transfer);assert.equal(a.correct,0);assert.equal(a.accent,false);assert.equal(a.grid,true);assert.equal(a.pass,false);
});
test('subdivision density and repeat seam leave the absolute four-quarter grid untouched',()=>{
 for(const k of Object.keys(MODES)){
  const p=patch(k),m=MODES[k],plan=pulsePlan(p,m.tempo),grid=plan.events.filter(e=>e.kind==='grid'),line=plan.events.filter(e=>e.kind==='line');
  assert.equal(grid.length,8);assert.equal(line.length,20);
  for(let i=0;i<8;i++){near(grid[i].at,i*60/m.tempo);assert.equal(grid[i].hz,voiceHz.grid);}
  near(plan.duration,8*60/m.tempo);near(line.find(e=>e.cycle===1).at,plan.bar);
  assert.equal(line.filter(e=>Math.abs(e.at-plan.bar)<1e-10).length,1);
  for(const e of line){near(e.at,(4*e.cycle+e.beat+e.strike/p.groups[e.beat])*60/m.tempo);assert.equal(e.hz,voiceHz.line);assert.ok(e.at<plan.duration);}
  assert.equal(auditPulseGrid(plan,p,m.tempo),true);
 }
});
test('independent timing audit rejects beat stretching, duplicate seam and shifted subdivision',()=>{
 const p=patch('guide'),tempo=MODES.guide.tempo,make=()=>pulsePlan(p,tempo);
 const stretched=make();stretched.events.forEach(e=>{if(e.beat===2)e.at+=.12;});assert.equal(auditPulseGrid(stretched,p,tempo),false);
 const seam=make();seam.events.push({...seam.events.find(e=>e.cycle===1)});assert.equal(auditPulseGrid(seam,p,tempo),false);
 const one=make();one.events.find(e=>e.kind==='line'&&e.strike===1).at+=.08;assert.equal(auditPulseGrid(one,p,tempo),false);
 const length=make();length.duration+=.125;assert.equal(auditPulseGrid(length,p,tempo),false);
});
test('reference/line layers remain separable and accent changes amplitude only',()=>{
 const p=patch('transfer'),tempo=MODES.transfer.tempo,z=pulsePlan(p,tempo),a=pulsePlan({...p,accent:null},tempo);
 const q=pulsePlan(p,tempo,{line:false}),l=pulsePlan(p,tempo,{grid:false});
 assert.deepEqual(q.events,z.events.filter(e=>e.kind==='grid'));assert.deepEqual(l.events,z.events.filter(e=>e.kind==='line'));
 assert.equal(q.duration,l.duration);assert.equal(l.events.filter(e=>e.amp===voiceAmp.accent).length,2);
 for(let i=0;i<z.events.length;i++){
  const {amp,accent,...x}=z.events[i],{amp:baseline,accent:was,...y}=a.events[i];assert.deepEqual(x,y);
  assert.equal(amp!==baseline,Boolean(accent));if(accent){assert.equal(baseline,voiceAmp.line);assert.equal(was,false);}
 }
 const r=scorePatch({...p,accent:null},MODES.transfer);assert.equal(r.correct,4);assert.equal(r.grid,true);assert.equal(r.accent,false);assert.equal(r.pass,false);
});
test('changing one module does not stretch the bar and cannot leave an impossible accent',()=>{
 const p=patch('transfer'),q=patchSize(p,0,2);assert.deepEqual(q,{groups:[2,3,1,2],accent:null});
 assert.deepEqual(p,patch('transfer'));assert.equal(patchAccent(q,[0,3]),q);assert.equal(patchSize(q,4,2),q);
 assert.equal(pulsePlan(q,96).duration,pulsePlan(p,96).duration);assert.equal(scorePatch(q,MODES.transfer).correct,3);
 assert.deepEqual(routeScore(p)[0].map(e=>e.label),['拍头','1/4 拍','2/4 拍','3/4 拍']);
});
test('invalid patches, tempo and cycles cannot produce a schedule',()=>{
 assert.throws(()=>pulsePlan({groups:[2,5,1,2],accent:null},96),RangeError);assert.throws(()=>pulsePlan(freshPatch(),0),RangeError);
 assert.throws(()=>pulsePlan(freshPatch(),96,{cycles:-1}),RangeError);assert.throws(()=>pulsePlan({groups:[2,3,1,4],accent:[0,3]},96),RangeError);
});
