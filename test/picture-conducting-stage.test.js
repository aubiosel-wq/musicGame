import test from 'node:test';
import assert from 'node:assert/strict';
import {PICTURES,beatMap,gradeMap,tryCue,summarizeLive,gradePaper,inputTime,picturedAt} from '../src/picture-conducting-stage-model.js';
const answer={guide:[100,120,100],transfer:[80,120,100]};
const matrix=(c,tempos=answer[c.id])=>c.meters.map((meter,i)=>({meter,bpm:tempos[i]}));
test('both scores change meter and tempo twice and align every absolute picture boundary',()=>{
 for(const c of Object.values(PICTURES)){
  const rows=matrix(c),plan=beatMap(c,rows);
  assert.deepEqual(plan.edges,c.anchors);
  assert.equal(new Set(rows.map(r=>r.meter)).size,3);
  assert.notEqual(rows[0].bpm,rows[1].bpm);assert.notEqual(rows[1].bpm,rows[2].bpm);
  assert.deepEqual(plan.beats.filter(b=>b.accent).map(b=>b.at),c.anchors.slice(0,3));
  assert.equal(gradeMap(c,rows).pass,true);
  assert.equal(picturedAt(c,c.events[2].time).event.action,c.events[2].action);
  assert.equal(picturedAt(c,c.quiet.time).event.silent,true);
 }
 const c=PICTURES.guide, compensating=gradeMap(c,matrix(c,[100,100,112]));
 assert.ok(Math.abs(compensating.errors.at(-1))<=.035);
 assert.ok(Math.abs(compensating.errors[2])>.2);
 assert.equal(compensating.pass,false);
 assert.equal(gradeMap(c,[{},null,{}]).pass,false);
});
test('independent cue validation rejects quiet, incorrect material, duplicates, off-grid and late timestamps',()=>{
 const c=PICTURES.guide, grid=beatMap(c,matrix(c)),hit=tryCue(c,grid,[],'a',1.8);
 assert.equal(hit.accepted,true);assert.equal(hit.beat,2);
 assert.equal(tryCue(c,grid,[hit],'a',1.85).reason,'repeat');
 assert.equal(tryCue(c,grid,[],'b',1.8).reason,'piece');
 assert.equal(tryCue(c,grid,[],'b',4.0).reason,'quiet');
 assert.equal(tryCue(c,grid,[],'a',1.97).reason,'picture');
 assert.equal(tryCue(c,beatMap(c,matrix(c,[80,120,100])),[],'a',1.8).reason,'offbeat');
 const delay=inputTime(10000,10200,1800000000000,4.0,2.0);
 assert.equal(delay,1.8);
 assert.equal(inputTime(1800000010000,10200,1800000000000,4.0,2.0),1.8);
 assert.equal(inputTime(10300,10200,1800000000000,4.0,2.0),null);
 const hits=c.events.map(e=>tryCue(c,grid,[],e.id,e.time));
 assert.equal(summarizeLive(c,hits,[],true).pass,true);
 assert.equal(summarizeLive(c,hits,[{reason:'late'}],true).pass,false);
 assert.equal(summarizeLive(c,hits,[],false).pass,false);
});
test('non-real-time outcome uses the same planned beats and does not confuse holdout materials/order',()=>{
 const c=PICTURES.transfer,grid=beatMap(c,matrix(c));
 assert.deepEqual(gradePaper(c,grid,{a:8,b:1,c:6}),{pass:true,count:3,blocked:0,complete:true});
 assert.deepEqual(gradePaper(c,grid,{a:1,b:8,c:6}),{pass:false,count:1,blocked:2,complete:true});
 assert.equal(gradePaper(c,grid,{a:8,b:1,c:null}).pass,false);
 assert.notDeepEqual(c.events.map(e=>e.id),PICTURES.guide.events.map(e=>e.id));
});


test('seconds-only coincidence can support practice sound but cannot grant live or paper credit',()=>{
 const c=PICTURES.transfer,rows=[{meter:5,bpm:132},{meter:5,bpm:120},{meter:4,bpm:100}],g=beatMap(c,rows);
 const map=gradeMap(c,rows);
 assert.equal(map.cuts,true);assert.equal(map.meter,false);assert.equal(map.pass,false);
 const events=c.events.map(x=>tryCue(c,g,[],x.id,x.time));
 assert.ok(events.every(e=>e.accepted));
 assert.equal(summarizeLive(c,events,[],true,map.pass).pass,false);
 assert.equal(summarizeLive(c,events,[],true,map.pass).count,0);
 assert.equal(gradePaper(c,g,{a:10,b:2,c:8}).pass,false);
 assert.equal(gradePaper(c,g,{a:10,b:2,c:8}).count,0);
});
