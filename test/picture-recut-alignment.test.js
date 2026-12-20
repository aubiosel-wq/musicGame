import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,sourceToProject,projectToSource,frameToSample,sampleToFrame,emptyDraft,update,grade,auditionPlan} from '../src/picture-recut-alignment-model.js';

const real={guide:[[24,74,118],36,96,60],transfer:[[24,'drop',58,90],36,68,48]};
function write(id,cues=real[id][0],start=real[id][1],end=real[id][2],join='continuous'){
  let d=emptyDraft(id);
  getStudy(id).cues.forEach((c,i)=>{d=update(id,d,{type:'cue',cue:c.id,value:cues[i]});});
  for(const [type,value] of Object.entries({bedStart:start,bedEnd:end,bedJoin:join}))d=update(id,d,{type,value});
  return d;
}
const time=(p,voice)=>p.events.filter(e=>e.voice===voice).map(e=>[e.id,e.midi,e.startFrame,e.endFrame]);
test('source identities survive insertion and trim at exact half-open boundaries',()=>{
  const g=getStudy('guide'),t=getStudy('transfer');
  const cuts=x=>x.shots.map(r=>[r.id,r.sourceFrom,r.sourceTo,r.atFrame,r.endFrame]);
  assert.deepEqual(cuts(g.original),[['a',0,48,0,48],['b',0,48,48,96],['c',0,24,96,120]]);
  assert.deepEqual(cuts(g.revised),[['a',0,48,0,48],['x',0,12,48,60],['b',0,48,60,108],['c',0,24,108,132]]);
  assert.deepEqual(cuts(t.original),[['a',0,48,0,48],['b',0,42,48,90],['c',0,42,90,132]]);
  assert.deepEqual(cuts(t.revised),[['a',0,48,0,48],['b',12,42,48,78],['c',0,42,78,120]]);
  assert.equal(sourceToProject('guide','original','x',0),null);
  assert.equal(sourceToProject('guide','revised','x',11),59);
  assert.equal(sourceToProject('transfer','revised','b',11),null);
  assert.equal(sourceToProject('transfer','revised','b',12),48);
  assert.equal(sourceToProject('transfer','revised','b',42),null);
  assert.equal(sourceToProject('transfer','revised','b',11.999),null);
  assert.equal(sourceToProject('transfer','revised','c','0'),null);
  assert.deepEqual(projectToSource('guide','revised',59),{shot:'x',sourceFrame:11});
  assert.deepEqual(projectToSource('guide','revised',60),{shot:'b',sourceFrame:0});
  assert.deepEqual(projectToSource('transfer','revised',48),{shot:'b',sourceFrame:12});
  assert.throws(()=>{t.revised.shots[1].atFrame=0;},TypeError);
});
test('48k calculations retain exact source-local identities and never round a seam upward',()=>{
  let frames=0,samples=0;
  for(const [id,unit] of [['guide',2000],['transfer',1600]])for(const cut of ['original','revised']){
    const total=getStudy(id)[cut].totalFrames;
    assert.equal(frameToSample(id,cut,total),null);
    assert.equal(sampleToFrame(id,cut,total*unit),null);
    assert.equal(sampleToFrame(id,cut,unit-.5),null);
    for(let f=0;f<total;f++){
      const {shot,sourceFrame}=projectToSource(id,cut,f);
      assert.equal(sourceToProject(id,cut,shot,sourceFrame),f);
      assert.equal(frameToSample(id,cut,f),f*unit);
      for(let i=0;i<unit;i++){
        assert.equal(sampleToFrame(id,cut,f*unit+i),f);
        samples++;
      }
      frames++;
    }
  }
  assert.deepEqual([frames,samples],[504,907200]);
});
test('original and revised plans contain only the actual requested hits and pad extents',()=>{
  for(const [id,old,bedA,bedB,t0,t1] of [
    ['guide',[['a',72,24,27],['b',76,62,65],['c',79,106,109]],[45,36,84],[45,36,96],240000,264000],
    ['transfer',[['a',69,24,27],['b',72,54,57],['c',76,70,73],['d',81,102,105]],[48,36,80],[48,36,68],211200,192000]
  ]){
    const d=write(id),a=auditionPlan(id,null,'original'),b=auditionPlan(id,d);
    assert.equal(a.durationSamples,t0);
    assert.equal(b.durationSamples,t1);
    assert.deepEqual(time(a,'hit'),old);
    assert.deepEqual(time(a,'bed'),[['bed-a',...bedA]]);
    assert.deepEqual(time(b,'bed'),[['bed-a',...bedB]]);
    assert.deepEqual(time(b,'hit'),old.flatMap(([key,midi],i)=>{
      const f=real[id][0][i];return f==='drop'?[]:[[key,midi,f,f+3]];
    }));
    assert.deepEqual(auditionPlan(id,d,'revised','bed').events,b.events.filter(x=>x.voice==='bed'));
    assert.deepEqual(auditionPlan(id,d,'revised','cues').events,b.events.filter(x=>x.voice==='hit'));
    assert.ok(b.events.every(e=>e.startSample===e.startFrame*b.samplesPerFrame&&e.endSample===e.endFrame*b.samplesPerFrame&&e.endSample<=b.durationSamples));
    assert.equal(grade(id,d).passed,true);
  }
});
test('same pad occupancy with two attacks and a clamped removed hit are independent rendered foils',()=>{
  for(const id of ['guide','transfer']){
    const [cues,start,end,seam]=real[id],d=write(id,cues,start,end,'restart');
    const g=grade(id,d),actual=auditionPlan(id,d).events.filter(e=>e.voice==='bed');
    assert.equal(g.bedPlacement,true);
    assert.equal(g.bedContinuity,false);
    assert.equal(g.cuePositions,true);
    assert.equal(g.passed,false);
    assert.deepEqual(actual.map(e=>[e.startFrame,e.endFrame,e.attackMs]),[[start,seam,32],[seam,end,32]]);
    assert.equal(actual[0].midi,actual[1].midi);
  }
  const clamp=write('transfer',[24,48,58,90]),p=auditionPlan('transfer',clamp);
  assert.deepEqual(time(p,'hit')[1],['b',72,48,51]);
  assert.deepEqual(grade('transfer',clamp),{...grade('transfer',write('transfer')),cueResults:{a:true,b:false,c:true,d:true},removed:false,passed:false});
  const global=grade('guide',write('guide',[36,74,118]));
  assert.deepEqual(global.cueResults,{a:false,b:true,c:true});
  assert.equal(global.bedPlacement,true);
});
test('incomplete, explicitly removed, and invalid positions cannot impersonate a correct timeline',()=>{
  const blank=emptyDraft('transfer');
  const missing=write('transfer',[24,null,58,90]),silent=write('transfer');
  assert.deepEqual(auditionPlan('transfer',missing),auditionPlan('transfer',silent));
  assert.equal(grade('transfer',missing).removed,false);
  assert.equal(grade('transfer',missing).complete,false);
  assert.equal(grade('transfer',silent).removed,true);
  assert.equal(update('transfer',blank,{type:'cue',cue:'b',value:'DROP'}),null);
  assert.equal(update('transfer',blank,{type:'cue',cue:'b',value:'48'}),null);
  assert.equal(update('transfer',blank,{type:'cue',cue:'b',value:120}),null);
  assert.equal(update('transfer',blank,{type:'cue',cue:'b',value:47.9999}),null);
  assert.equal(update('transfer',blank,{type:'cue',cue:'b',get value(){throw Error('getter');}}),null);
  assert.equal(update('guide',blank,{type:'bedStart',value:36}),null);
  assert.equal(auditionPlan('transfer',blank,'invalid'),null);
  const edge=auditionPlan('transfer',write('transfer',[119,'drop',58,90]));
  const hit=edge.events.find(e=>e.id==='a');
  assert.deepEqual([hit.startFrame,hit.endFrame],[119,120]);
  assert.ok(hit.attackMs+hit.releaseMs<=(hit.endSample-hit.startSample)/48);
});
