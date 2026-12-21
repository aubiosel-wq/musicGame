import test from 'node:test';
import assert from 'node:assert/strict';
import {getSentenceCase,createSentenceDraft,updateSentenceDraft,gradeSentenceDraft,sentencePlan,sentenceNoteName} from '../src/sentence-fragmentation-model.js';
import {renderSentence,scheduleSentence} from '../src/sentence-fragmentation-audio.js';

const truth={
  guide:{bpm:120,duration:16,target:'head',positions:[0,1,2.5],
    head:[72,76,79],tail:[72,79,76],found:[[74,78,81],[62,66,69]],
    whole:[[74,78,81],[74,81,78]],foil:[[74,69,78],[62,57,66]],cadence:[[67,74,71],[72]]},
  transfer:{bpm:150,duration:12.8,target:'tail',positions:[0,.75,2],
    head:[65,69,60],tail:[65,72,69],found:[[72,79,76],[60,67,64]],
    whole:[[72,76,67],[72,79,76]],foil:[[72,76,79],[60,64,67]],cadence:[[67,70,72],[65]]},
};
const pieces=[null,'head','tail','foil'];
const spans=[null,'split','whole'];
const draft=(id,span,bar5,bar6)=>Object.entries({span,bar5,bar6})
  .reduce((d,[field,value])=>updateSentenceDraft(d,{field,value}),createSentenceDraft(id));
const notes=(plan,bar)=>plan.events.filter((e)=>e.bar===bar&&e.role==='melody').map((e)=>e.midi);
const shown=(bars,bar)=>bars.find((b)=>b.bar===bar).notes.map((n)=>n.midi);
const ctx=(rate=48_000)=>({sampleRate:rate,createBuffer:(ch,n,s)=>{
  assert.equal(ch,1);assert.equal(rate,s);
  return {duration:n/s,length:n,getChannelData:(k)=>{assert.equal(k,0);return new Float32Array(n);}};
}});
const pcmContext=(sampleRate=48_000)=>({
  sampleRate, createBuffer(_ch,length,rate){const data=new Float32Array(length);return {length,duration:length/rate,getChannelData:()=>data};},
});

test('both authored cases expose four fixed presentation bars, a different held-out key and an independent cadence',()=>{
  for(const [id,t] of Object.entries(truth)){
    const scene=getSentenceCase(id);
    assert.equal(scene.bpm,t.bpm);
    assert.deepEqual(scene.opening.map((bar)=>bar.notes.map((n)=>n.midi)),[t.head,t.tail,t.head,t.tail]);
    assert.deepEqual(scene.opening.map((bar)=>bar.notes.map((n)=>n.beat)),Array.from({length:4},()=>t.positions));
    assert.deepEqual([shown(scene.cadence,7),shown(scene.cadence,8)],t.cadence);
    assert.ok(Object.isFrozen(scene.opening[0].notes[0]));
    assert.equal(scene.cards.length,3);
    assert.equal(scene.spans.length,2);
  }
  assert.notEqual(getSentenceCase('guide').key,getSentenceCase('transfer').key);
  assert.deepEqual([60,70,78].map(sentenceNoteName),['C4','B♭4','F♯5']);
});

for(const [id,t] of Object.entries(truth)){
  test(id+': all 48 span / slot combinations grade structure and derivation separately',()=>{
    let answers=0;
    const completeWithWrongSplit=[];
    for(const span of spans)for(const a of pieces)for(const b of pieces){
      const d=draft(id,span,a,b), score=gradeSentenceDraft(d);
      const expected=span==='split'&&a===t.target&&b===t.target;
      assert.equal(score.pass,expected);
      assert.equal(score.span,span==='split');
      if(span==='split'){
        assert.equal(score.bar5,a===t.target);
        assert.equal(score.bar6,b===t.target);
      }
      // The unsplit alternative has a real contour of its own, not the parked picks.
      if(span==='whole'){
        assert.equal(score.bar5,id==='guide');
        assert.equal(score.bar6,id==='transfer');
      }
      assert.equal(score.complete,span==='whole'||(span==='split'&&a!==null&&b!==null));
      assert.equal(sentencePlan(id,'draft',d)!==null,score.complete);
      if(score.pass)answers++;
      if(score.complete&&score.span&&!score.pass)completeWithWrongSplit.push(d);
    }
    assert.equal(answers,1);
    assert.equal(completeWithWrongSplit.length,8);
  });
  test(id+': true placements, intact whole and same-count wrong contour preserve unequal roles',()=>{
    const ref=sentencePlan(id,'reference'),correct=sentencePlan(id,'draft',draft(id,'split',t.target,t.target));
    const whole=sentencePlan(id,'draft',draft(id,'whole',t.target,t.target));
    const wrong=sentencePlan(id,'draft',draft(id,'split','foil','foil'));
    const blank=sentencePlan(id,'anchors');
    assert.deepEqual(correct.events,ref.events);
    assert.equal(correct.duration,t.duration);
    assert.deepEqual(correct.spans,[[5],[6]]);
    assert.deepEqual(whole.spans,[[5,6]]);
    assert.deepEqual(wrong.spans,[[5],[6]]);
    assert.deepEqual(blank.spans,[]);
    for(const [plan,what] of [[correct,t.found],[whole,t.whole],[wrong,t.foil]]){
      assert.deepEqual([notes(plan,5),notes(plan,6)],what);
      const actualPositions=plan.events.filter((e)=>e.role==='melody'&&e.bar===5).map((e)=>(e.at/plan.beatSeconds)-16);
      actualPositions.forEach((b,i)=>assert.ok(Math.abs(b-t.positions[i])<1e-12));
      assert.deepEqual([notes(plan,7),notes(plan,8)],t.cadence);
      assert.deepEqual(plan.events.filter((e)=>e.role!=='melody'),correct.events.filter((e)=>e.role!=='melody'));
    }
    const pitchClass=(p)=>p.map((x)=>x%12).sort((a,b)=>a-b);
    for(const bar of [5,6])assert.deepEqual(pitchClass(notes(correct,bar)),pitchClass(notes(wrong,bar)));
    assert.ok(blank.events.every((e)=>e.bar!==5&&e.bar!==6));
    assert.deepEqual(blank.events,correct.events.filter((e)=>e.bar!==5&&e.bar!==6));
  });
}

test('a blank or forged draft cannot create a written playback or cross cases',()=>{
  const blank=createSentenceDraft('guide');
  assert.equal(updateSentenceDraft(blank,{field:'caseId',value:'transfer'}),blank);
  assert.equal(updateSentenceDraft(blank,{field:'bar5',value:'bogus'}),blank);
  assert.equal(updateSentenceDraft({...blank},{field:'span',value:'split'}),null);
  assert.equal(createSentenceDraft('__proto__'),null);
  assert.equal(gradeSentenceDraft({...blank}),null);
  assert.equal(sentencePlan('transfer','draft',draft('guide','whole',null,null)),null);
  assert.equal(sentencePlan('guide','other-mode',blank),null);
  const split=updateSentenceDraft(blank,{field:'span',value:'split'});
  assert.notEqual(blank,split);
  assert.equal(blank.span,null);
  assert.equal(split.span,'split');
  assert.ok(Object.isFrozen(split));
});

test('48 kHz PCM has honest silent anchor gap, independent audible continuation, and a fixed ending',()=>{
  const rate=48_000;
  const render=p=>renderSentence(pcmContext(rate),p).getChannelData(0);
  for(const [id,t] of Object.entries(truth)){
    const ref=sentencePlan(id,'reference'), window=[16,24].map(b=>Math.round(b*ref.beatSeconds*rate));
    const solved=render(ref), blank=render(sentencePlan(id,'anchors'));
    const wrong=render(sentencePlan(id,'draft',draft(id,'split','foil','foil')));
    assert.equal(solved.length,Math.round(t.duration*rate));
    assert.deepEqual(solved.slice(0,window[0]),blank.slice(0,window[0]));
    assert.deepEqual(solved.slice(window[1]),blank.slice(window[1]));
    assert.deepEqual(solved.slice(window[1]),wrong.slice(window[1]));
    assert.ok(blank.slice(...window).every(v=>v===0));
    assert.ok(solved.slice(...window).some((v,i)=>Math.abs(v-wrong[window[0]+i])>.1));
    assert.equal(solved.at(-1),0);
    assert.ok(solved.every(v=>Number.isFinite(v)&&Math.abs(v)<.36));
    // Independent exact sample witness after attack on the first note of bar 6.
    const primary=ref.events.find(e=>e.bar===6&&e.role==='melody');
    const lean=render({...ref,events:[primary]});
    const start=Math.round(ref.beatSeconds*20*rate);
    const shift=1017,exact=.18*Math.sin(2*Math.PI*(440*2**((t.found[1][0]-69)/12))*shift/rate);
    assert.equal(lean[start-1],0);
    assert.ok(Math.abs(lean[start+shift]-exact)<1e-7);
  }
});

test('sample scheduler bounds plan content and starts a single native buffer source',()=>{
  const plan=sentencePlan('guide','anchors');
  assert.throws(()=>renderSentence(ctx(),{...plan,duration:22}),RangeError);
  assert.throws(()=>renderSentence(ctx(),{...plan,events:[{role:'melody',midi:72,at:15.95,duration:.1}]}),RangeError);
  let made=0,scheduled=null,connected=null,ended=null,disconnected=0;
  const dest={},fake={...pcmContext(),destination:dest,
    createBufferSource(){
      made++;
      return {connect:x=>{connected=x;},start:t=>{scheduled=t;},disconnect:()=>{disconnected++;},
        addEventListener:(name,fn,opts)=>{assert.equal(name,'ended');assert.equal(opts.once,true);ended=fn;}};
    }};
  const source=scheduleSentence(fake,plan,.211);
  assert.equal(made,1);
  assert.equal(scheduled,.211);
  assert.equal(connected,dest);
  assert.equal(source.buffer.length,768000);
  ended();
  assert.equal(disconnected,1);
  assert.throws(()=>scheduleSentence(fake,plan,-1),RangeError);
});
