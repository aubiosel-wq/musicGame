import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,getPerspective,emptyDraft,update,grade,auditionPlan} from '../src/arcade-graphic-score-model.js';

const oracle={
  guide:{arrow:'west-east',windows:{p:[1,5],q:[4,6],r:[8,11]}},
  transfer:{arrow:'east-west',windows:{p:[7,11],q:[6,8],r:[1,4],s:[5,6]}},
};
const tables={
  p:['ring',1,5,-.66,.40,[48,52],'triangle',.11,-.30],
  q:['drop',4,6,.54,.78,[67,71],'sine',.08,.28],
  r:['grain',8,11,-.17,.56,[57,60],'triangle',.09,-.05],
  s:['arc',6,7,.91,.35,[74,76],'sine',.06,.05],
};
function rendition(id,version,profile,where=oracle[id].windows,direction=oracle[id].arrow,draft=emptyDraft(id)){
  draft=update(id,draft,{type:'read',version,direction});
  for(const [i,[plate,[startTick,endTick]]] of Object.entries(where).entries()){
    draft=update(id,draft,{type:'write',version,plate,startTick,endTick,midi:tables[plate][5][(profile>>i)&1]});
  }
  return draft;
}
const solved=id=>rendition(id,'b',1,undefined,undefined,rendition(id,'a',0));
const plan=(id,draft,version='a',scope='all')=>auditionPlan(id,draft,{version,scope});
const timeline=events=>events.map(e=>[e.plate,e.startTick,e.endTick,e.midi]);
const active=(events,t)=>events.filter(e=>e.startMs<=t && t<e.endMs).map(n=>n.plate);

test('public world coordinates/camera projection stay separate from authored time',()=>{
  for(const [id,{arrow,windows}] of Object.entries(oracle)){
    const v=getStudy(id), west=getPerspective(id,'west'), east=getPerspective(id,'east');
    assert.deepEqual([v.width,v.tickMs,v.durationMs,v.authorDirection],[12,200,2400,arrow]);
    assert.deepEqual([west.authorDirection,east.authorDirection],[arrow,arrow]);
    assert.deepEqual(v.plates.map(p=>p.id),Object.keys(windows));
    const initial=plan(id,solved(id));
    for(const [i,p] of v.plates.entries()){
      const [kind,x0,x1,depth,height,pitches]=tables[p.id];
      assert.deepEqual([p.kind,p.xWest,p.xEast,p.depth,p.height,p.allowedMidi],[kind,x0,x1,depth,height,pitches]);
      assert.deepEqual([west.plates[i].viewStart,west.plates[i].viewEnd],[x0,x1]);
      assert.deepEqual([east.plates[i].viewStart,east.plates[i].viewEnd],[12-x1,12-x0]);
      assert.deepEqual([east.plates[i].xWest,east.plates[i].xEast],[x0,x1]);
      assert.equal(Object.hasOwn(east.plates[i],'startTick'),false);
    }
    assert.throws(()=>{v.plates[0].allowedMidi[0]=80;},TypeError);
    assert.deepEqual(plan(id,solved(id)),initial);
  }
  assert.equal(getPerspective('guide','north'),null);
  assert.equal(getStudy('__proto__'),null);
});

test('independent enumeration: two versions must have genuinely different emitted pitches',()=>{
  for(const [id,{windows}] of Object.entries(oracle)){
    const ways=2**Object.keys(windows).length;
    let passed=0;
    for(let a=0;a<ways;a++)for(let b=0;b<ways;b++){
      const draft=rendition(id,'b',b,undefined,undefined,rendition(id,'a',a));
      const result=grade(id,draft);
      assert.equal(result.versions.a.passed,true);
      assert.equal(result.versions.b.passed,true);
      assert.equal(result.distinct,a!==b);
      assert.equal(result.passed,a!==b);
      const pa=plan(id,draft,'a').events, pb=plan(id,draft,'b').events;
      assert.deepEqual(pa.map(e=>[e.plate,e.startTick,e.endTick]),pb.map(e=>[e.plate,e.startTick,e.endTick]));
      assert.equal(pa.some((e,i)=>e.hz!==pb[i].hz),a!==b);
      if(result.passed) passed++;
    }
    assert.equal(passed,id==='guide'?56:240);
  }
});

test('exact physical playback, independent role decomposition and half-open intervals',()=>{
  const g=plan('guide',solved('guide')), t=plan('transfer',solved('transfer'));
  assert.deepEqual(timeline(g.events),[['p',1,5,48],['q',4,6,67],['r',8,11,57]]);
  assert.deepEqual(timeline(t.events),[['r',1,4,57],['s',5,6,74],['q',6,8,67],['p',7,11,48]]);
  assert.deepEqual(t.events.map(e=>[e.startMs,e.endMs]),[[200,800],[1000,1200],[1200,1600],[1400,2200]]);
  assert.deepEqual([799,800,999,1000,1199,1200,1399,1400,1599,1600,2200].map(n=>active(t.events,n)),
    [['r'],[],[],['s'],['s'],['q'],['q'],['q','p'],['q','p'],['p'],[]]);
  for(const e of t.events){
    const scope=plan('transfer',solved('transfer'),'a',e.plate);
    const [role,,,,,,wave,gain,pan]=tables[e.plate];
    assert.equal(scope.durationMs,2400);
    assert.deepEqual(scope.events,[e]);
    assert.deepEqual([e.role,e.wave,e.gain,e.pan],[role,wave,gain,pan]);
  }
  assert.ok(Math.abs(t.events[0].hz-220)<1e-10);
  assert.ok(Math.abs(t.events[1].hz-587.3295358348151)<1e-10);
  assert.equal(g.durationMs,2400);
  assert.equal(t.durationMs,2400);
  assert.equal(plan('guide',solved('guide'),'a','s'),null);
});

test('same widths/speed but old direction misses every transfer onset',()=>{
  const raw={p:[1,5],q:[4,6],r:[8,11],s:[6,7]};
  const correct=solved('transfer');
  const wrong=rendition('transfer','a',0,raw,'west-east',correct);
  const a=grade('transfer',wrong).versions.a;
  assert.deepEqual([a.complete,a.direction,a.entry,a.release,a.pitch,a.passed],[true,false,false,false,true,false]);
  assert.ok(Object.values(a.notes).every(n=>n.pitch&&!n.entry&&!n.release));
  const base=Object.fromEntries(plan('transfer',correct).events.map(n=>[n.plate,n.durationMs]));
  for(const event of plan('transfer',wrong).events) assert.equal(event.durationMs,base[event.plate]);
  assert.equal(plan('transfer',wrong).durationMs,2400);
  const wrongLabel=update('transfer',correct,{type:'read',version:'a',direction:'west-east'});
  assert.deepEqual(plan('transfer',wrongLabel),plan('transfer',correct));
  assert.deepEqual([grade('transfer',wrongLabel).versions.a.direction,grade('transfer',wrongLabel).passed],[false,false]);
});

function mono(events) {
  const result=new Float32Array(2400*48);
  for(const event of events) {
    const a=event.startMs*48,b=event.endMs*48;
    for(let i=a;i<b;i++){
      const x=i-a,y=b-i,s=Math.sin(2*Math.PI*event.hz*x/48000);
      const sample=event.wave==='triangle'?2*Math.asin(s)/Math.PI:s;
      result[i]+=event.gain*sample*Math.min(1,x/192,y/288);
    }
  }
  return result;
}

test('correct onset with overlong tail destroys the original silence; wrong octave changes sound but not timing',()=>{
  const original=solved('transfer');
  const tail=update('transfer',original,{type:'write',version:'a',plate:'r',startTick:1,endTick:5,midi:57});
  const note=grade('transfer',tail).versions.a.notes.r;
  assert.deepEqual(note,{complete:true,entry:true,release:false,pitch:true});
  const good=mono(plan('transfer',original).events), late=mono(plan('transfer',tail).events);
  assert.ok(good.subarray(800*48,1000*48).every(x=>x===0));
  assert.ok(late.subarray(840*48,960*48).some(x=>Math.abs(x)>.018));
  assert.ok(good.subarray(1300*48,1600*48).every((x,i)=>x===late[1300*48+i]));
  const octave=update('transfer',original,{type:'write',version:'a',plate:'r',startTick:1,endTick:4,midi:69});
  assert.deepEqual(grade('transfer',octave).versions.a.notes.r,{complete:true,entry:true,release:true,pitch:false});
  assert.equal(plan('transfer',octave,'a','r').events[0].hz,440);
  const early=update('transfer',original,{type:'write',version:'a',plate:'r',startTick:0,endTick:4,midi:57});
  assert.deepEqual(grade('transfer',early).versions.a.notes.r,{complete:true,entry:false,release:true,pitch:true});
});

test('partial or malformed input never fabricates a note, a second take, or a proof',()=>{
  const id='transfer', blank=emptyDraft(id), ready=solved(id);
  assert.equal(grade(id,blank).passed,false);
  assert.deepEqual(plan(id,blank).events,[]);
  const partially=update(id,blank,{type:'write',version:'a',plate:'s',startTick:5,endTick:6,midi:null});
  assert.deepEqual(plan(id,partially).events,[]);
  assert.deepEqual(blank.a.notes.s,{startTick:null,endTick:null,midi:null});
  assert.throws(()=>{partially.a.notes.s.midi=74;},TypeError);
  assert.equal(update(id,ready,{type:'write',version:'a',plate:'p',startTick:7,endTick:7,midi:48}),null);
  assert.equal(update(id,ready,{type:'write',version:'a',plate:'p',startTick:7,endTick:13,midi:48}),null);
  assert.equal(update(id,ready,{type:'write',version:'a',plate:'p',startTick:7,endTick:11,midi:85}),null);
  assert.equal(update(id,ready,{type:'read',version:'a',direction:'east-west',camera:'west'}),null);
  assert.equal(grade(id,{...ready,pass:true}),null);
  assert.equal(auditionPlan(id,ready,{version:'a',scope:'all',camera:'west'}),null);
  const missing=update(id,ready,{type:'write',version:'a',plate:'s',startTick:null,endTick:null,midi:null});
  assert.equal(grade(id,missing).versions.a.complete,false);
  assert.equal(grade(id,missing).passed,false);
  assert.equal(plan(id,missing).events.length,3);
});
