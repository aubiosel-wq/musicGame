import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,startingDraft,update,grade,rehearsalHint,auditionPlan} from '../src/school-choir-release-room-model.js';

const labels=[
 {id:'guide',unit:40,release:[48,48],next:[2080,2240,69],first:[960,67],second:[960,60],legal:[[46,47],[47,46]]},
 {id:'transfer',unit:45,release:[44,48],next:[2250,2475,72],first:[1080,65],second:[1170,57],legal:[[42,47],[43,46]]},
];
const one={vowelWindow:true,release:true,nextClear:true};
const trim=(e)=>[e.startMs,e.endMs,e.midi];
const scope=(id,draft,space='all',version='draft')=>auditionPlan(id,draft,{scope:space,version});
const lane=(p,s,role)=>p.events.filter(e=>e.section===s&&e.role===role);
function revise(id,d,section,closureTick,releaseTick){
 const n=update(id,d,{type:'section',section,closureTick,releaseTick});
 assert.ok(n);return n;
}
test('signed original authored faults isolate early vowel vs late release and actual fixed-entry overlap',()=>{
 const g=startingDraft('guide'),t=startingDraft('transfer');
 assert.deepEqual(grade('guide',g),{sections:{a:{...one,vowelWindow:false},b:one},topology:true,passed:false});
 assert.deepEqual(grade('transfer',t),{sections:{a:one,b:{...one,release:false,nextClear:false}},topology:false,passed:false});
 assert.deepEqual(rehearsalHint('guide',g),{section:'a',reason:'restore-vowel-span',scope:'a'});
 assert.deepEqual(rehearsalHint('transfer',t),{section:'b',reason:'protect-next-entry',scope:'b-next'});
 const cleanEarlyWrong=revise('transfer',t,'b',47,49);
 assert.deepEqual(grade('transfer',cleanEarlyWrong).sections.b,{...one,release:false});
 assert.deepEqual(rehearsalHint('transfer',cleanEarlyWrong),{section:'b',reason:'follow-written-release',scope:'b-next'});
 const gBefore=scope('guide',null,'all','before');
 assert.deepEqual(trim(lane(gBefore,'a','vowel-tone').at(-1)),[960,1760,67]);
 assert.deepEqual(trim(lane(gBefore,'a','release-marker')[0]),[1920,1938,null]);
 const tBefore=scope('transfer',null,'b-next','before');
 assert.deepEqual(trim(lane(tBefore,'b','release-marker')[0]),[2250,2268,null]);
 assert.deepEqual(trim(lane(tBefore,'cue','next-entry')[0]),[2250,2475,72]);
 assert.equal(lane(tBefore,'b','release-marker')[0].hz,null);
 assert.equal(lane(tBefore,'b','release-marker')[0].wave,'noise');
});
test('whole-phrase corrections preserve pitches, every onset and the following cue in each scope',()=>{
 for(const {id,unit,release,next,first,second,legal} of labels){
  const base=startingDraft(id),before=scope(id,null,'all','before');
  for(const [cA,cB] of legal){
   const draft=revise(id,revise(id,base,'a',cA,release[0]),'b',cB,release[1]);
   assert.deepEqual(grade(id,draft),{sections:{a:one,b:one},topology:true,passed:true});
   assert.equal(rehearsalHint(id,draft),null);
   const all=scope(id,draft);
   assert.equal(all.durationMs,60*unit);
   assert.deepEqual(lane(all,'cue','next-entry').map(trim),[next]);
   for(const [i,s,expected,closure] of [[0,'a',first,cA],[1,'b',second,cB]]){
    const now=lane(all,s,'vowel-tone'),was=lane(before,s,'vowel-tone');
    assert.deepEqual(now.slice(0,-1),was.slice(0,-1));
    assert.deepEqual(trim(now.at(-1)),[expected[0],closure*unit,expected[1]]);
    assert.deepEqual(lane(all,s,'release-marker').map(trim),[[release[i]*unit,release[i]*unit+18,null]]);
    for(const extra of ['', '-next']){
     const scoped=scope(id,draft,s+extra);
     assert.equal(scoped.durationMs,all.durationMs);
     assert.deepEqual(scoped.events,all.events.filter(e=>e.section===s||(extra&&e.section==='cue')));
    }
   }
  }
 }
});
test('same cutoff or same offset does not imply the score was followed',()=>{
 const t=startingDraft('transfer');
 const global=revise('transfer',revise('transfer',t,'a',47,48),'b',47,48);
 const out=grade('transfer',global);
 assert.equal(out.topology,false);assert.equal(out.sections.a.release,false);assert.equal(out.sections.b.release,true);
 assert.deepEqual(scope('transfer',global).events.filter(e=>e.role==='release-marker').map(e=>e.startMs),[2160,2160]);
 const shifted=revise('transfer',revise('transfer',t,'a',43,45),'b',47,49);
 assert.deepEqual(grade('transfer',shifted),{sections:{a:{...one,release:false},b:{...one,release:false}},topology:true,passed:false});
});
test('bounded timing grid contains exactly four legitimate repairs per case, not a single canonical edit',()=>{
 for(const {id,unit,release,next} of labels){
  const s=getStudy(id);
  const rows=s.sections.map(p=>p.closureOptions.flatMap(c=>p.releaseOptions.filter(r=>c<r).map(r=>({closureTick:c,releaseTick:r}))));
  let passes=0;
  for(const a of rows[0])for(const b of rows[1]){
   const actual=grade(id,{a,b}),expected=[a,b].map(({closureTick:c,releaseTick:r},i)=>({
    vowelWindow:[release[i]-2,release[i]-1].includes(c),release:r===release[i],nextClear:r*unit+18<=next[0],
   }));
   assert.deepEqual(actual.sections,{a:expected[0],b:expected[1]});
   assert.equal(actual.topology,b.releaseTick-a.releaseTick===release[1]-release[0]);
   assert.equal(actual.passed,expected.every(row=>Object.values(row).every(Boolean)));
   if(actual.passed)passes++;
  }
  assert.equal(passes,4);
 }
});
test('invalid row shifts and cross-scope substitution fail closed without changing original draft or cue',()=>{
 const d=startingDraft('guide'),before=structuredClone(d);
 for(const bad of [
  {type:'section',section:'cue',closureTick:47,releaseTick:48},
  {type:'section',section:'a',closureTick:48,releaseTick:48},
  {type:'section',section:'a',closureTick:41,releaseTick:48},
  {type:'section',section:'b',closureTick:46,releaseTick:'48'},
  {type:'section',section:'a',closureTick:46,releaseTick:48,midi:65},
 ])assert.equal(update('guide',d,bad),null);
 assert.deepEqual(d,before);
 assert.equal(grade('guide',{...d,next:{...getStudy('guide').next}}),null);
 assert.equal(scope('guide',d,'cue'),null);
 assert.equal(scope('guide',d,'a','simulated-pupil'),null);
 assert.equal(scope('guide',null,'a'),null);
 assert.deepEqual(scope('guide',null,'all','before'),scope('guide',{not:'a draft'},'all','before'));
 assert.ok(Object.isFrozen(getStudy('guide').next)&&Object.isFrozen(d.a));
});
