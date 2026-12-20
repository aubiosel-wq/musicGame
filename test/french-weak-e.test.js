import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/french-weak-e-model.js';

const ids=['guide','transfer'];
const targets=['brume','ending'];
const oracle={
  guide:{
    score:[[0,1,62],[1,3,65],[3,4,64],[4,5,62],[5,7,65],[7,8,62]],
    piano:[[0,460,50],[920,1380,57],[1840,2070,50],[1840,2300,57]],
    ticks:[230,8,2300],verse:[true,false],anchor:['n3','n6'],
  },
  transfer:{
    score:[[0,1,67],[1,2,70],[2,3,69],[3,4,67],[4,5,69],[5,6,67]],
    piano:[[0,620,55],[930,1550,62],[1860,2170,55],[1860,2480,62]],
    ticks:[310,6,2480],verse:[false,false],anchor:['none','n6'],
  },
};
const sound=(id,draft,scope='mix')=>auditionPlan(id,draft,{scope});
function write(id,v,a,draft=emptyDraft(id)){
  for(let i=0;i<targets.length;i++){
    draft=update(id,draft,{type:'verse',target:targets[i],value:v[i]});
    draft=update(id,draft,{type:'anchor',target:targets[i],value:a[i]});
  }
  return draft;
}
const good=id=>write(id,oracle[id].verse,oracle[id].anchor);
const pitches=e=>[e.startMs,e.endMs,e.midi];

test('public fixed voice score, source slur and piano answer without expected target classes',()=>{
  for(const id of ids){
    const s=getStudy(id);
    assert.deepEqual([s.tickMs,s.answerTick,s.durationMs],oracle[id].ticks);
    assert.deepEqual(s.notes.map(n=>[n.atTick,n.endTick,n.midi]),oracle[id].score);
    assert.deepEqual(s.notes.filter(n=>n.syllabic==='continue').map(n=>n.id),id==='guide'?[]:['n3']);
    assert.deepEqual(s.targets.map(n=>Object.keys(n)),[['id','word'],['id','word']]);
    assert.ok(s.notes.every(n=>!Object.hasOwn(n,'target')));
    assert.deepEqual(sound(id,emptyDraft(id),'piano').events.map(pitches),oracle[id].piano);
    assert.deepEqual(sound(id,good(id),'piano').events.map(pitches),oracle[id].piano);
    assert.throws(()=>{s.notes[2].midi=75;},TypeError);
  }
  assert.equal(getStudy('unknown'),null);
});

test('authored per-note lyrics are independently visible and the melismatic word is not a second entry',()=>{
  const g=getStudy('guide'), x=getStudy('transfer');
  assert.deepEqual(g.notes.map(n=>n.lyric),['La','bru','me','se','lè','ve']);
  assert.deepEqual(x.notes.map(n=>[n.lyric,n.syllabic]),[['La','entry'],['bru','entry'],['bru','continue'],['a','entry'],['van','entry'],['ce','entry']]);
  assert.ok(x.notes.every(n=>!Object.hasOwn(n,'expected')));
  assert.equal(x.notes[2].atTick*x.tickMs,620);
});

test('exhaustively distinguishes verse judgement, actual score anchors, and explicitly absent answers',()=>{
  const verses=[null,true,false], anchors=[null,'none','n1','n2','n3','n4','n5','n6'];
  let swept=0;
  for(const id of ids){
    let passed=0;
    for(const v1 of verses)for(const v2 of verses)for(const a1 of anchors)for(const a2 of anchors){
      const v=[v1,v2], a=[a1,a2], result=grade(id,write(id,v,a));
      const vv=targets.every((_,i)=>v[i]===oracle[id].verse[i]);
      const aa=targets.every((_,i)=>a[i]===oracle[id].anchor[i]);
      const complete=targets.every((_,i)=>v[i]!==null&&a[i]!==null);
      assert.equal(result.complete,complete);
      assert.equal(result.verse,vv);
      assert.equal(result.score,aa);
      assert.equal(result.passed,vv&&aa&&complete);
      if(result.passed)passed++;
      swept++;
    }
    assert.equal(passed,1);
  }
  assert.equal(swept,1152);
  const truth=good('transfer');
  const empty=update('transfer',truth,{type:'anchor',target:'brume',value:null});
  const none=update('transfer',truth,{type:'anchor',target:'ending',value:'none'});
  assert.deepEqual(grade('transfer',empty).targets.brume,{complete:false,verse:true,score:false,passed:false});
  assert.deepEqual(grade('transfer',none).targets.ending,{complete:true,verse:true,score:false,passed:false});
  const onlyVerse=grade('transfer',write('transfer',[false,false],['none','none']));
  assert.equal(onlyVerse.verse,true);
  assert.equal(onlyVerse.score,false);
  const onlyScore=grade('transfer',write('transfer',[true,true],['none','n6']));
  assert.equal(onlyScore.verse,false);
  assert.equal(onlyScore.score,true);
});

function proxy(events,durationMs) {
  // Independent numerical synthesis only; a carrier keeps its phase through a step.
  const rate=48000, result=new Float64Array(durationMs*48);
  for(const e of events){
    const start=e.startMs*48,end=e.endMs*48;
    let phase=0, index=0, freq=e.hz;
    for(let i=start;i<end;i++){
      if(index+1<e.steps.length && i>=e.steps[index+1].atMs*48) freq=e.steps[++index].hz;
      const s=Math.sin(phase), wave=e.wave==='triangle'?2*Math.asin(s)/Math.PI:s;
      const env=Math.min(1,(i-start)/(48*e.attackMs),(end-i)/(48*e.releaseMs));
      result[i]+=wave*e.gain*env;
      phase+=2*Math.PI*freq/rate;
    }
  }
  return result;
}
const span=(samples,ms0,ms1)=>samples.slice(48*ms0,48*ms1);
const quiet=buffer=>buffer.every(x=>x===0);

test('same marker count but wrong e: moves real synthetic cue t5 to t2 without moving score/piano',()=>{
  const id='transfer', right=good(id), wrong=write(id,[false,false],['n3','none']);
  const before=sound(id,right,'marks'), moved=sound(id,wrong,'marks');
  assert.deepEqual(before.events.map(n=>[n.target,n.note,n.startMs,n.endMs,n.hz]),[['ending','n6',1550,1574,1050]]);
  assert.deepEqual(moved.events.map(n=>[n.target,n.note,n.startMs,n.endMs,n.hz]),[['brume','n3',620,644,1050]]);
  const g=grade(id,wrong);
  assert.equal(g.complete,true);
  assert.equal(g.verse,true);
  assert.equal(g.score,false);
  assert.equal(g.targets.brume.score,false);
  assert.equal(g.targets.ending.score,false);
  assert.equal(g.passed,false);
  for(const scope of ['score','voice','piano'])assert.deepEqual(sound(id,right,scope),sound(id,wrong,scope));
  const a=proxy(before.events,before.durationMs), b=proxy(moved.events,moved.durationMs);
  assert.ok(quiet(span(a,620,644)) && !quiet(span(b,620,644)));
  assert.ok(!quiet(span(a,1550,1574)) && quiet(span(b,1550,1574)));
  const score=sound(id,right,'score'), combined=sound(id,wrong);
  assert.deepEqual(combined.events.filter(e=>e.role!=='marker'),score.events);
  assert.deepEqual(combined.events.filter(e=>e.role==='marker'),moved.events);
});

test('re-pitching at 620ms uses the same voice carrier; fixed next vowel remains 930ms',()=>{
  const id='transfer', v=sound(id,good(id),'voice');
  assert.equal(v.events.length,5);
  const sustained=v.events[1];
  assert.deepEqual([sustained.startMs,sustained.endMs],[310,930]);
  assert.deepEqual(sustained.steps.map(n=>[n.note,n.atMs,n.midi]),[['n2',310,70],['n3',620,69]]);
  assert.equal(v.events[2].startMs,930);
  assert.deepEqual(v.events.flatMap(n=>n.steps.map(step=>step.midi)),oracle.transfer.score.map(row=>row[2]));
  const buffer=proxy([sustained],v.durationMs),
    firstPhase=2*Math.PI*(.31*466.1637615180899),
    secondPhase=firstPhase+2*Math.PI*440/48000;
  assert.ok(Math.abs(buffer[620*48]-.095*Math.sin(firstPhase))<1e-9);
  assert.ok(Math.abs(buffer[620*48+1]-.095*Math.sin(secondPhase))<1e-9);
  assert.ok(Math.abs(buffer[620*48])>.004);
  assert.equal(buffer[930*48],0);
  assert.equal(sound('guide',good('guide'),'voice').events.length,6);
});

test('zero markers for incomplete/none and strict immutable state',()=>{
  const known=good('guide'), d=emptyDraft('guide');
  assert.deepEqual(sound('guide',d,'marks').events,[]);
  assert.deepEqual(sound('guide',write('guide',[true,false],['none','none']),'marks').events,[]);
  assert.equal(update('guide',known,{type:'anchor',target:'brume',value:'n7'}),null);
  assert.equal(update('guide',known,{type:'verse',target:'brume',value:'false'}),null);
  assert.equal(update('guide',known,{type:'verse',target:'brume',value:false,score:true}),null);
  assert.equal(auditionPlan('guide',known,{scope:'mix',hidden:true}),null);
  assert.equal(grade('guide',{...known,result:true}),null);
  const after=update('guide',known,{type:'verse',target:'brume',value:false});
  assert.equal(known.verse.brume,true);
  assert.equal(after.verse.brume,false);
  assert.deepEqual(sound('guide',known),sound('guide',after));
  assert.throws(()=>{known.anchors.brume='none';},TypeError);
});
