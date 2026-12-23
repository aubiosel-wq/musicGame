import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CASES,SAMPLE_RATE,STRINGS,STOPS,TUNINGS,createDraft,createPlan,evaluateDraft,
  pitchName,readNote,renderPCM,setNote,setTuning,
} from '../src/cello-retune-bench-model.js';

const witnesses = {
  guide:{
    lens:'written',frames:72_000,
    rows:[[4800,16800,57,55,'I',0],[24000,39000,59,57,'I',2],[47040,63120,55,55,'II',5]],
  },
  transfer:{
    lens:'concert',frames:86_400,
    rows:[[3600,16320,57,55,'I',0],[21840,39120,55,55,'II',5],[50760,75000,60,58,'I',3]],
  },
};
const actions = [['I',0],['I',2],['I',3],['I',5],['II',0],['II',2],['II',3],['II',5]];
const letter = {I:57,II:50};
const lowest = {standard:{I:57,II:50},drop:{I:55,II:50}};
const proposal = (id,tuning,pairs) => pairs.reduce((d,[string,stop],i) =>
  setNote(d,i,string,stop),setTuning(createDraft(id),tuning));
const solution = id => witnesses[id].rows.map(row => row.slice(4));
const reference = id => createPlan(id,null,'reference');

test('M449 named string transposition changes I alone; action spelling remains nominal',()=>{
  assert.equal(SAMPLE_RATE,48_000);
  assert.deepEqual(STRINGS,['I','II']);
  assert.deepEqual(STOPS,[0,2,3,5]);
  assert.deepEqual(TUNINGS,lowest);
  for(const [string,stop] of actions) {
    const written=letter[string]+stop;
    assert.deepEqual(readNote('standard',string,stop),{written,sounding:written});
    assert.deepEqual(readNote('drop',string,stop),{written,sounding:written-(string==='I'?2:0)});
  }
  assert.deepEqual([pitchName(50),pitchName(55),pitchName(57),pitchName(58),pitchName(59),pitchName(60)],
    ['D3','G3','A3','B♭3','B3','C4']);
  assert.equal(readNote('drop','III',0),null);
  assert.equal(readNote('drop','II',-2),null);
  assert.equal(readNote('drop','I','0'),null);
  assert.equal(readNote('__proto__','I',0),null);
});

test('M449 fixtures lock independent written/sounding witnesses and distinguish original score lenses',()=>{
  for(const [id,data] of Object.entries(witnesses)) {
    const c=CASES[id];
    assert.equal(c.lens,data.lens);
    assert.equal(c.frameCount,data.frames);
    assert.deepEqual(c.notes.map(({startFrame,endFrame,expectedWritten,expectedSounding,expectedString,expectedStop}) =>
      [startFrame,endFrame,expectedWritten,expectedSounding,expectedString,expectedStop]),data.rows);
    assert.deepEqual(reference(id).events,data.rows.map(([startFrame,endFrame,,midi]) =>
      ({startFrame,endFrame,midi})));
    const g=evaluateDraft(id,proposal(id,'drop',solution(id)));
    assert.deepEqual([g.passed,g.complete,g.tuningOK,g.writtenOK,g.soundingOK,g.actionOK],
      [true,true,true,id==='guide'?true:null,true,true]);
  }
});

test('M449 grading exhausts 2,048 concrete complete proposals; wrong setup can preserve guide sound',()=>{
  let checked=0;
  const goodSounds={guide:0,transfer:0};
  const goodSubmissions={guide:0,transfer:0};
  for(const [id,{rows}] of Object.entries(witnesses))
    for(const tuning of ['standard','drop'])
      for(const a of actions) for(const b of actions) for(const c of actions) {
        const pairs=[a,b,c];
        const actual=evaluateDraft(id,proposal(id,tuning,pairs));
        const written=id==='guide'?pairs.every(([s,n],i)=>letter[s]+n===rows[i][2]):null;
        const sounding=pairs.every(([s,n],i)=>lowest[tuning][s]+n===rows[i][3]);
        const assignment=pairs.every(([s,n],i)=>s===rows[i][4]&&n===rows[i][5]);
        const passed=tuning==='drop'&&(written??true)&&sounding&&assignment;
        assert.deepEqual([actual.tuningOK,actual.writtenOK,actual.soundingOK,actual.actionOK,actual.passed],
          [tuning==='drop',written,sounding,assignment,passed],JSON.stringify({id,tuning,pairs}));
        checked++;
        goodSounds[id]+=Number(sounding);
        goodSubmissions[id]+=Number(actual.passed);
      }
  assert.equal(checked,2048);
  assert.deepEqual(goodSounds,{guide:5,transfer:4});
  assert.deepEqual(goodSubmissions,{guide:1,transfer:1});
  const counterexample=evaluateDraft('guide',proposal('guide','standard',[['II',5],['I',0],['II',5]]));
  assert.equal(counterexample.soundingOK,true);
  assert.equal(counterexample.tuningOK,false);
  assert.equal(counterexample.passed,false);
});

test('M449 swapping equal-pitch G3 actions leaves exact concert plan and PCM but fails transfer proof',()=>{
  const correct=proposal('transfer','drop',solution('transfer'));
  const swapped=proposal('transfer','drop',[['II',5],['I',0],['I',3]]);
  const score=evaluateDraft('transfer',swapped);
  assert.deepEqual(score.rows.map(row=>[row.written,row.sounding,row.writtenOK,row.actionOK]),
    [[55,55,null,false],[57,55,null,false],[60,58,null,true]]);
  assert.deepEqual([score.passed,score.tuningOK,score.soundingOK,score.actionOK,score.writtenOK],
    [false,true,true,false,null]);
  const plan=createPlan('transfer',swapped);
  assert.deepEqual(plan,createPlan('transfer',correct));
  assert.deepEqual(plan,reference('transfer'));
  assert.deepEqual(renderPCM(plan),renderPCM(createPlan('transfer',correct)));
  assert.deepEqual(renderPCM(plan),renderPCM(reference('transfer')));
});

test('M449 retune changes sounding data in only I rows; partial drafts never earn a receipt',()=>{
  const draft=createDraft('guide');
  assert.deepEqual(draft,{tuning:'standard',notes:[null,null,null]});
  const edited=setNote(setNote(draft,1,'I',2),2,'II',5);
  const drop=setTuning(edited,'drop');
  assert.deepEqual(edited.notes,[null,{string:'I',stop:2},{string:'II',stop:5}]);
  assert.deepEqual(drop.notes,edited.notes);
  assert.notEqual(drop,edited);
  assert.equal(edited.tuning,'standard');
  assert.equal(drop.tuning,'drop');
  assert.deepEqual(evaluateDraft('guide',drop).rows,[
    {written:null,sounding:null,writtenOK:false,soundingOK:false,actionOK:false},
    {written:59,sounding:57,writtenOK:true,soundingOK:true,actionOK:true},
    {written:55,sounding:55,writtenOK:true,soundingOK:true,actionOK:true},
  ]);
  assert.deepEqual([evaluateDraft('guide',drop).complete,evaluateDraft('guide',drop).passed],[false,false]);
  assert.deepEqual(createPlan('guide',drop).events,[
    {startFrame:24000,endFrame:39000,midi:57},{startFrame:47040,endFrame:63120,midi:55},
  ]);
  assert.deepEqual(createPlan('guide',edited).events.map(({midi})=>midi),[59,55]);
  assert.equal(createPlan('guide',draft).events.length,0);
  assert.equal(renderPCM(createPlan('guide',draft)).some(sample=>sample!==0),false);
});

test('M449 immutable state and malformation guards do not import or score fictional evidence',()=>{
  const original=createDraft('transfer');
  const update=setNote(original,0,'I',0);
  assert.ok(Object.isFrozen(CASES.transfer.notes[0]));
  assert.ok(Object.isFrozen(update.notes[0]));
  assert.throws(()=>{update.notes[0].stop=3;},TypeError);
  assert.equal(original.notes[0],null);
  const withIterator=[null,null,null];
  Object.defineProperty(withIterator,Symbol.iterator,{get(){throw new Error('Do not read this iterator');}});
  const alternatePrototype=Object.setPrototypeOf([null,null,null],{});
  const extra=Object.assign([null,null,null],{extra:true});
  for(const bad of [null,{},...([withIterator,alternatePrototype,extra].map(notes=>({tuning:'drop',notes}))),
    {tuning:'drop',notes:[{string:'I',stop:0},,null]},
    {tuning:'standard',notes:[{string:'I',stop:99},null,null]},
    {tuning:'drop',notes:[{string:'I',stop:0,sounding:99},null,null]},
    {tuning:'toString',notes:[null,null,null]}]) {
    assert.equal(createPlan('transfer',bad),null);
    assert.equal(evaluateDraft('transfer',bad).passed,false);
  }
  assert.equal(createDraft('__proto__'),null);
  assert.equal(createPlan('transfer',update,'other'),null);
  assert.equal(setNote(update,3,'I',0),update);
  assert.equal(setTuning(update,'other'),update);
  assert.equal(renderPCM(null).length,0);
  assert.equal(renderPCM({sampleRate:48000,frameCount:1_000_000,events:[]}).length,0);
  assert.equal(renderPCM({sampleRate:48000,frameCount:128,events:[{startFrame:1,endFrame:100,midi:55},
    {startFrame:99,endFrame:120,midi:55}]}).length,0);
});

test('M449 finite 48 kHz mono plans stay silent outside the exact gated windows',()=>{
  let samples=0;
  for(const [id,{frames,rows}] of Object.entries(witnesses)) {
    const pcm=renderPCM(reference(id));
    assert.ok(pcm instanceof Float32Array);
    assert.equal(pcm.length,frames);
    const expected=new Float32Array(frames);
    for(const [first,last,,midi] of rows) {
      const duration=last-first;
      const omega=2*Math.PI*440*2**((midi-69)/12)/48_000;
      for(let i=0;i<duration;i++) {
        const rise=i<720?i/720:1, fall=i>=duration-1440?(duration-1-i)/1440:1;
        const phase=omega*i;
        expected[i+first]=rise*fall*(.21*Math.sin(phase)+.045*Math.sin(2*phase));
      }
      assert.equal(pcm[first],0);
      assert.equal(pcm[last-1],0);
      assert.ok(pcm.subarray(first,last).some(v=>Math.abs(v)>.1));
    }
    let diff=0;
    for(let i=0;i<frames;i++) {
      assert.ok(Number.isFinite(pcm[i]));
      diff=Math.max(diff,Math.abs(pcm[i]-expected[i]));
      if(expected[i]===0) assert.equal(pcm[i],0);
    }
    assert.ok(diff<2e-8,id+': '+diff);
    samples+=frames;
  }
  assert.equal(samples,158_400);
});
