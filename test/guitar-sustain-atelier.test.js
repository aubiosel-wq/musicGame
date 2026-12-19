import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,realizeStringTimeline,auditionPlan} from '../src/guitar-sustain-atelier-model.js';

const guide=[[5,3,6],[4,2,4],[4,3,6],[3,0,8]];
const transfer=[[5,10,5],[4,8,3],[4,7,5],[3,7,9]];
const alternate=[[6,15,5],[5,13,3],[5,12,5],[4,12,9]];
const source={
  guide:[[48,0,6],[52,2,4],[53,4,6],[55,6,8]],
  transfer:[[55,0,5],[58,1,3],[57,3,5],[62,5,9]],
};
const setup=(id,rows)=>rows.reduce((d,[string,fret,releaseTick],note)=>{
  let result=update(id,d,{kind:'string',note,value:string});
  result=update(id,result,{kind:'fret',note,value:fret});
  return update(id,result,{kind:'release',note,value:releaseTick});
},emptyDraft(id));
const bits=a=>a.events.map(e=>[e.midi,e.startTick,e.endTick]);
const acousticBits=a=>a.events.map(e=>[e.part,e.midi,e.atMs,e.durationMs]);
const noDouble=events=>events.every(e=>!events.some(o=>o.id!==e.id&&o.string===e.string&&Math.max(e.startTick,o.startTick)<Math.min(e.endTick,o.endTick)));

test('authored immutable four-note score has genuine overlap, defined lengths, and no published tab answers',()=>{
  for(const [id,tickMs,maxTick,duration] of [['guide',250,8,2200],['transfer',230,9,2270]]){
    const s=getStudy(id),fixed=auditionPlan(id);
    assert.deepEqual(s.notes.map(n=>[n.midi,n.startTick,n.endTick]),source[id]);
    assert.deepEqual(s.notes.map(n=>n.part),['bass','melody','melody','melody']);
    assert.equal(s.tickMs,tickMs);assert.equal(s.maxTick,maxTick);assert.equal(s.durationMs,duration);
    assert.deepEqual(s.releaseTicks,Array.from({length:maxTick},(_,i)=>i+1));
    assert(s.notes.every(n=>!Object.hasOwn(n,'string')&&!Object.hasOwn(n,'fret')));
    assert.deepEqual(bits(fixed),source[id]);
    assert(fixed.events.every(e=>e.voice==='reference'&&e.string===null&&e.fret===null));
    assert.deepEqual(fixed.events.map(e=>[e.atMs,e.durationMs]),source[id].map(([,a,z])=>[a*tickMs,(z-a)*tickMs]));
    assert(fixed.events[0].endTick>fixed.events[1].startTick);
  }
});

test('signed positive paths hold the bass without repluck and reuse a string at exact release',()=>{
  for(const [id,rows] of [['guide',guide],['transfer',transfer],['transfer',alternate]]){
    const d=setup(id,rows),report=grade(id,d),plan=auditionPlan(id,'draft',d);
    assert(report.complete&&report.pass&&report.pitchPass&&report.intentPass&&report.actualPass&&report.positionPass);
    assert.deepEqual(plan.events.map(e=>[e.string,e.fret,e.intendedEndTick]),rows);
    assert.deepEqual(bits(plan),source[id]);
    assert.deepEqual(acousticBits(plan),acousticBits(auditionPlan(id)));
    assert.equal(plan.events.filter(e=>e.part==='bass').length,1);
    assert.equal(plan.events[1].string,plan.events[2].string);
    assert.equal(plan.events[1].endTick,plan.events[2].startTick);
    assert.deepEqual(plan.clips,[]);
    assert(noDouble(plan.events));
  }
});

test('finite independent geometric oracle finds known multiple legal solutions only inside local units',()=>{
  const open={6:40,5:45,4:50,3:55,2:59,1:64};
  for(const id of ['guide','transfer']){
    const {notes,window,maxTick}=getStudy(id);
    const choices=notes.map(({midi,endTick})=>Object.entries(open).flatMap(([s,m])=>{
      const f=midi-m;return f>=window.minFret&&f<=window.maxFret?[[Number(s),f,endTick]]:[];
    }));
    const solutions=[];
    for(const A of choices[0])for(const B of choices[1])for(const C of choices[2])for(const D of choices[3]){
      const rows=[A,B,C,D];let legal=true;
      for(let t=0;t<maxTick;t++){
        const voices=rows.filter((_,i)=>notes[i].startTick<=t&&notes[i].endTick>t);
        const positives=voices.map(r=>r[1]).filter(f=>f>0);
        if(new Set(voices.map(r=>r[0])).size!==voices.length||
          positives.length&&Math.max(...positives)-Math.min(...positives)>4)legal=false;
      }
      if(legal)solutions.push(rows);
    }
    assert.equal(solutions.length,id==='guide'?2:4);
    assert(solutions.every(rows=>grade(id,setup(id,rows)).pass));
    assert(solutions.some(rows=>JSON.stringify(rows)===JSON.stringify(id==='guide'?guide:transfer)));
    const finalOptions=new Set(solutions.map(rows=>rows[3].slice(0,2).join(':')));
    assert.deepEqual([...finalOptions].sort(),id==='guide'?['3:0','4:5']:['3:7','4:12']);
  }
});

test('same-string new attack really cuts the held bass at its onset with no phantom reattack',()=>{
  const rows=[[5,10,5],[5,13,3],[4,7,5],[3,7,9]], d=setup('transfer',rows), r=grade('transfer',d);
  assert(r.complete&&r.pitchPass&&r.intentPass&&r.positionPass&&!r.actualPass&&!r.pass);
  assert.deepEqual(r.clips,[{id:'n1',index:0,string:5,tick:1,intendedEndTick:5,actualEndTick:1,clippedBy:'n2',byIds:['n2']}]);
  assert.deepEqual(r.notes.map(n=>n.actualEndTick),[1,3,5,9]);
  assert(r.notes[0].clipped&&!r.notes[1].clipped);
  const plan=auditionPlan('transfer','draft',d);
  assert(noDouble(plan.events));
  assert.deepEqual(bits(plan),[[55,0,1],[58,1,3],[57,3,5],[62,5,9]]);
  assert.equal(plan.events[0].durationMs,230);
  assert.equal(auditionPlan('transfer','fixed',d).events[0].durationMs,1150);
  assert.equal(plan.events.filter(e=>e.midi===55).length,1);
});

test('audio-equivalent rendered note ends cannot hide wrong intended release',()=>{
  const d=setup('transfer',[[5,10,5],[4,8,4],[4,7,5],[3,7,9]]);
  const r=grade('transfer',d);
  assert(r.pitchPass&&r.actualPass&&r.positionPass&&!r.intentPass&&!r.pass);
  assert.equal(r.notes[1].intendedEndTick,4);
  assert.equal(r.notes[1].actualEndTick,3);
  assert.equal(r.notes[1].clippedBy,'n3');
  assert.deepEqual(acousticBits(auditionPlan('transfer','draft',d)),acousticBits(auditionPlan('transfer','fixed',d)));
});

test('generic single-string timeline uses earliest attack, never renders simultaneous conflicts, and respects exact meeting',()=>{
  const n=(id,index,string,fret,startTick,intendedEndTick)=>({id,index,string,fret,startTick,intendedEndTick});
  const r=realizeStringTimeline([n('a',0,5,3,0,8),n('c',2,5,9,3,6),n('b',1,5,7,2,4),n('d',3,5,8,6,7)]);
  assert.deepEqual(r.events.map(e=>[e.id,e.startTick,e.endTick]),[['a',0,2],['b',2,3],['c',3,6],['d',6,7]]);
  assert.deepEqual(r.clips.map(c=>[c.id,c.tick,c.clippedBy]),[['a',2,'b'],['b',3,'c']]);
  assert(noDouble(r.events));
  const colliding=realizeStringTimeline([
    n('a',0,5,3,0,8),n('b',1,5,7,2,4),n('c',2,5,8,2,6),n('x',3,4,2,2,5),n('d',4,5,8,6,7),
  ]);
  assert.deepEqual(colliding.events.map(e=>[e.id,e.startTick,e.endTick]),[['a',0,2],['x',2,5],['d',6,7]]);
  assert.deepEqual(colliding.collisions,[{tick:2,string:5,ids:['b','c']}]);
  assert.deepEqual(colliding.clips[0].byIds,['b','c']);
  assert.equal(colliding.clips[0].clippedBy,null);
  assert(noDouble(colliding.events));
  assert.equal(realizeStringTimeline([n('bad',0,1,4,3,3)]),null);
});

test('correct timing does not rescue an octave error or too-wide simultaneous span',()=>{
  const high=setup('transfer',[[2,8,5],[4,8,3],[4,7,5],[3,7,9]]);
  const octave=grade('transfer',high);
  assert(!octave.pitchPass&&octave.intentPass&&octave.actualPass&&octave.positionPass&&!octave.pass);
  assert.equal(octave.notes[0].soundingMidi,67);
  const reach=grade('transfer',setup('transfer',[[6,15,5],[4,8,3],[4,7,5],[3,7,9]]));
  assert(reach.pitchPass&&reach.intentPass&&reach.actualPass&&reach.windowPass&&!reach.spanPass&&!reach.positionPass&&!reach.pass);
  assert.deepEqual(reach.spanViolations.map(v=>[v.tick,v.span]),[[1,7],[2,7],[3,8],[4,8]]);
});

test('invalid, partial and foreign-case coordinates never add imaginary notes or change the fixed source',()=>{
  const base=emptyDraft('guide');
  for(const a of [
    {kind:'string',note:0,value:'5'},{kind:'release',note:0,value:9},{kind:'fret',note:0,value:-1},
    {kind:'release',note:7,value:6},{kind:'fret',note:0,value:'3'}
  ])assert.deepEqual(update('guide',base,a),base);
  const draft=update('guide',setup('guide',guide),{kind:'release',note:1,value:2});
  assert(grade('guide',draft).complete&&!grade('guide',draft).intentPass&&!grade('guide',draft).actualPass);
  assert(!auditionPlan('guide','draft',draft).events.some(e=>e.id==='n2'));
  assert.deepEqual(auditionPlan('guide','fixed',draft),auditionPlan('guide','fixed',base));
  assert(!grade('transfer',draft).complete);
  for(const id of [null,undefined,'__proto__','constructor','missing']){
    assert.equal(getStudy(id),null);assert.equal(grade(id,base),null);assert.equal(auditionPlan(id),null);
  }
  const meta=getStudy('guide');
  meta.notes[0].endTick=99;meta.window.maxSpan=99;meta.strings[0].openMidi=99;
  assert.equal(getStudy('guide').notes[0].endTick,6);
  assert.equal(getStudy('guide').window.maxSpan,4);
  assert.equal(getStudy('guide').strings[0].openMidi,40);
});
