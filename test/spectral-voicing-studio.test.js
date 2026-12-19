import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan,emptyDraft,getStudy,grade,update } from '../src/spectral-voicing-studio-model.js';

const ORACLE={
  guide:{
    fundamental:[36,'C2',65.40639132514966,180,840,1190],total:5100,
    rows:[[4,60,0,720,4290],[5,64,-14,880,4450],[6,67,2,1040,4610],[7,70,-31,1200,4770]],
  },
  transfer:{
    fundamental:[45,'A2',110,150,850,1200],total:5530,
    rows:[[7,79,-31,650,4600],[4,69,0,860,4810],[6,76,2,1070,5020],[5,73,-14,1280,5230]],
  },
};
const FRACTIONS={4:0,5:-13.686286135165176,6:1.9550008653872297,7:-31.174093530875098};
const et=(midi)=>440*Math.pow(2,(midi-69)/12);
const actual=(midi,cents)=>et(midi)*Math.pow(2,cents/1200);
const err=(actual,ideal)=>1200*Math.log2(actual/ideal);
const almost=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);
const writing=(example)=>({voices:example.rows.map(([partial,midi,cents])=>({partial,midi,cents}))});
function write(id,draft,index,changes){
  return Object.entries(changes).reduce((d,[type,value])=>update(id,d,{type,index,value}),draft);
}

test('two original spectral clocks expose a fixed fundamental and part briefs, not the solved note name/cents table',()=>{
  for(const [id,e] of Object.entries(ORACLE)){
    const study=getStudy(id);
    const [midi,pitch,hz,atMs,endMs,scopeDurationMs]=e.fundamental;
    assert.deepEqual(study.fundamental,{midi,pitch,hz,atMs,endMs,durationMs:endMs-atMs,scopeDurationMs});
    assert.deepEqual(study.voices.map(({targetPartial,atMs,endMs})=>[targetPartial,atMs,endMs]),
      e.rows.map(([p,,,atMs,endMs])=>[p,atMs,endMs]));
    assert.deepEqual(study.partials,[4,5,6,7]);
    assert.deepEqual([study.midiOptions[0],study.midiOptions.at(-1),study.centsOptions[0],study.centsOptions.at(-1),study.toleranceCents],
      [48,92,-100,100,.8]);
    assert.equal(study.durationMs,e.total);
    assert.ok(study.voices.every((part)=>!Object.hasOwn(part,'midi')&&!Object.hasOwn(part,'cents')&&!Object.hasOwn(part,'hz')));
    const single=auditionPlan(id,null,'fundamental');
    assert.equal(single.durationMs,scopeDurationMs);
    assert.deepEqual(single.events,[{id:'fundamental',source:'fundamental',voice:'fundamental',index:null,partial:1,
      midi,cents:0,hz,atMs,endMs,durationMs:endMs-atMs,gain:.18,pan:0}]);
    const target=auditionPlan(id,null,'reference');
    for(const [index,event] of target.events.entries()){
      const [partial,, ,atMs,endMs]=e.rows[index];
      assert.deepEqual([event.index,event.partial,event.midi,event.cents,event.atMs,event.endMs],
        [index,partial,null,null,atMs,endMs]);
      almost(event.hz,hz*partial);
    }
    assert.ok(Object.isFrozen(study.fundamental)&&Object.isFrozen(study.voices[0]));
  }
});

test('correct signed bounded recipes pass both changed fundamentals, orderings, and alternate allowed rounded cent values',()=>{
  for(const [id,e] of Object.entries(ORACLE)){
    const draft=writing(e);
    const validation=grade(id,draft);
    assert.deepEqual(Object.entries(validation).filter(([key])=>key!=='voices').map(([,value])=>value),
      [true,true,true,true,true,true]);
    const stored=auditionPlan(id,draft,'draft');
    assert.deepEqual(stored.events.map(({voice,index})=>[voice,index]),[['a',0],['b',1],['c',2],['d',3]]);
    const alternate=write(id,draft,e.rows.findIndex(([partial])=>partial===5),{cents:-13});
    assert.equal(grade(id,alternate).passed,true);
    assert.notDeepEqual(auditionPlan(id,alternate,'draft').events,stored.events);
    for(const [i,event] of stored.events.entries()){
      const [partial,midi,cents,atMs,endMs]=e.rows[i];
      const ideal=e.fundamental[2]*partial;
      almost(err(ideal,et(midi)),FRACTIONS[partial]);
      almost(event.hz,actual(midi,cents));
      assert.deepEqual([event.partial,event.midi,event.cents,event.atMs,event.endMs,event.durationMs],
        [partial,midi,cents,atMs,endMs,endMs-atMs]);
      assert.ok(Math.abs(err(event.hz,ideal))<.8);
    }
  }
  assert.equal(grade('transfer',writing(ORACLE.guide)).passed,false);
});

test('declared partial, signed cents and exact ET register remain separate from actual audio frequency',()=>{
  for(const [id,e] of Object.entries(ORACLE)){
    const base=writing(e),i=e.rows.findIndex(([p])=>p===5),[,midi,cents]=e.rows[i];
    const original=auditionPlan(id,base);
    const wrongLabel=write(id,base,i,{partial:6});
    const missingLabel=write(id,base,i,{partial:null});
    for(const variant of [wrongLabel,missingLabel]){
      const result=grade(id,variant);
      assert.equal(result.partialIdentity,false);
      assert.ok(result.register&&result.detuning&&result.frequency&&!result.passed);
      assert.equal(auditionPlan(id,variant).events[i].hz,original.events[i].hz);
    }
    const otherEncoding=write(id,base,i,{midi:midi-1,cents:cents+100});
    const equivalent=grade(id,otherEncoding);
    assert.ok(equivalent.partialIdentity&&equivalent.frequency);
    assert.ok(!equivalent.register&&!equivalent.detuning&&!equivalent.passed);
    assert.equal(auditionPlan(id,otherEncoding).events[i].hz,original.events[i].hz);
    const wrongOctave=write(id,base,i,{midi:midi+12});
    const octave=grade(id,wrongOctave);
    assert.ok(octave.partialIdentity&&octave.detuning&&!octave.register&&!octave.frequency&&!octave.passed);
    almost(auditionPlan(id,wrongOctave).events[i].hz,original.events[i].hz*2);
  }
});

test('same pitch-class and exact timing with ET or mirrored cents do genuinely yield wrong frequencies',()=>{
  for(const [id,e] of Object.entries(ORACLE)){
    const base=writing(e),i=e.rows.findIndex(([p])=>p===7),[partial,midi,signed,atMs,endMs]=e.rows[i];
    const targetHz=e.fundamental[2]*partial;
    const pitches=[];
    for(const cents of [signed,0,-signed]){
      const draft=write(id,base,i,{cents}),g=grade(id,draft);
      assert.ok(g.register&&g.partialIdentity);
      assert.deepEqual([g.detuning,g.frequency,g.passed],Array(3).fill(cents===signed));
      const e=auditionPlan(id,draft).events[i];
      assert.deepEqual([e.midi,e.atMs,e.endMs],[midi,atMs,endMs]);
      pitches.push(e.hz);
    }
    assert.ok(pitches[0]<pitches[1]&&pitches[1]<pitches[2]);
    assert.ok(Math.abs(pitches[0]-targetHz)<.1);
    assert.ok(pitches[1]-targetHz>8&&pitches[2]-targetHz>16);
  }
});

function samplePair(separation,relative,center,width=.026){
  const points=Array.from({length:Math.round(48000*width)},(_,i)=>{
    const t=center-width*.5+i/48000;
    return relative.reduce((sum,event)=>sum+event.gain*Math.sin(2*Math.PI*event.hz*t),0);
  });
  const rms=Math.sqrt(points.reduce((s,x)=>s+x*x,0)/points.length);
  assert.ok(separation>0);
  return rms;
}

test('selected reference and draft are deliberately co-located with a real mono beat, not separately panned meters',()=>{
  for(const [id,e] of Object.entries(ORACLE)){
    const i=e.rows.findIndex(([p])=>p===5),[partial,midi,correct,atMs,endMs]=e.rows[i];
    const base=writing(e),tempered=write(id,base,i,{cents:0});
    const both=auditionPlan(id,tempered,'compare',i);
    assert.deepEqual([both.scope,both.voiceIndex,both.durationMs],['compare',i,e.total]);
    const [ref,user]=both.events;
    assert.deepEqual([ref.source,user.source,ref.voice,user.voice,ref.index,user.index],
      ['reference','draft','abcd'[i],'abcd'[i],i,i]);
    assert.deepEqual(both.events.map(({partial,atMs,endMs,pan,gain})=>[partial,atMs,endMs,pan,gain]),
      [[partial,atMs,endMs,0,.17],[partial,atMs,endMs,0,.17]]);
    assert.deepEqual([ref.midi,ref.cents,user.midi,user.cents],[null,null,midi,0]);
    almost(user.hz,et(midi));
    almost(ref.hz,e.fundamental[2]*partial);
    const d=user.hz-ref.hz;
    assert.ok(d>2);
    const audibleModelHigh=samplePair(d,both.events,1/d);
    const audibleModelNull=samplePair(d,both.events,.5/d);
    assert.ok(audibleModelHigh>.20&&audibleModelNull<.07);
    const closePair=auditionPlan(id,base,'compare',i).events;
    const d2=Math.abs(closePair[1].hz-closePair[0].hz);
    const shallowAtSamePoint=samplePair(d2,closePair,.5/d);
    assert.ok(shallowAtSamePoint>.20);
    assert.equal(base.voices[i].cents,correct);
  }
});

test('independent narrow-ET algebra and authored audio agree on all cents across a three-register local grid',()=>{
  for(const [id,e] of Object.entries(ORACLE)){
    const baseline=writing(e);
    for(const [i,[partial,nearest]] of e.rows.entries()){
      const trueHz=e.fundamental[2]*partial;
      let matchedFrequency=0;
      for(const midi of [nearest-1,nearest,nearest+1])for(let cents=-100;cents<=100;cents++){
        const edit=write(id,baseline,i,{midi,cents});
        const model=grade(id,edit).voices[i];
        const expectedRegister=midi===nearest;
        const expectedDetune=Math.abs(FRACTIONS[partial]-cents)<=.8;
        const expectedFrequency=Math.abs(err(actual(midi,cents),trueHz))<=.8;
        if(expectedFrequency)matchedFrequency++;
        assert.deepEqual([model.register,model.detuning,model.frequency],
          [expectedRegister,expectedDetune,expectedFrequency]);
      }
      assert.ok(matchedFrequency>=2);
    }
  }
});

test('blank MIDI/cents never emit a substituted target, bounds reject covert labels or oversized shapes',()=>{
  const empty=emptyDraft('guide');
  assert.deepEqual(auditionPlan('guide',empty,'draft').events,[]);
  assert.equal(auditionPlan('guide',empty,'compare',0),null);
  const first=write('guide',empty,1,{partial:5,midi:64});
  assert.deepEqual(auditionPlan('guide',first).events,[]);
  const written=write('guide',first,1,{cents:0});
  assert.deepEqual(auditionPlan('guide',written).events.map(({voice,midi,cents,hz})=>[voice,midi,cents,hz]),[['b',64,0,et(64)]]);
  assert.equal(auditionPlan('guide',written,'compare',0),null);
  assert.equal(auditionPlan('guide',written,'compare','1'),null);
  assert.equal(auditionPlan('guide',written,'compare',4),null);
  assert.equal(auditionPlan('guide',written,'phase'),null);
  assert.equal(getStudy('constructor'),null);
  assert.equal(emptyDraft('unknown'),null);
  const invalid=[{type:'cents',index:1,value:'-2'},{type:'cents',index:1,value:-101},{type:'cents',index:1,value:2.2},
    {type:'midi',index:1,value:93},{type:'midi',index:4,value:60},{type:'partial',index:1,value:1}];
  for(const action of invalid)assert.strictEqual(update('guide',written,action),written);
  for(const bad of [null,{...written,result:true},{voices:Array(4)},{voices:[...written.voices,{partial:6,midi:67,cents:2}]},
    {voices:written.voices.map((row)=>({...row,audio:'completed'}))}]){
    assert.equal(grade('guide',bad),null);
    assert.equal(auditionPlan('guide',bad,'draft'),null);
  }
  assert.ok(Object.isFrozen(written.voices[1]));
  assert.equal(empty.voices[1].midi,null);
});
