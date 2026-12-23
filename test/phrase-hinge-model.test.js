import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHRASE_HINGE_CASES, PHRASE_HINGE_CHOICES, PHRASE_HINGE_RATE,
  blankPhraseHingeDraft, setPhraseHingeChoice, gradePhraseHinge, planPhraseHinge,
} from '../src/phrase-hinge-model.js';
import {renderPhraseHingeTimeline, schedulePhraseHinge} from '../src/phrase-hinge-audio.js';

const [guide,transfer]=PHRASE_HINGE_CASES;
const truth={
  guide:{cadence:4,theme:4,relation:'shared'},
  transfer:{cadence:5,theme:7,relation:'support-only'},
};
const known=[
  {pulse:9600,lead:[72,74,76,71,72,74,76,72],bass:[48,48,48,43,48,48,48,48],switchAt:4},
  {pulse:10800,lead:[67,69,71,74,66,67,null,67,69,71],bass:[43,43,43,50,50,43,43,43,43,43],switchAt:5},
];
const eventsAt=(score,index,track)=>score.events.filter(e=>e.index===index&&e.track===track);
const flags=grade=>[grade.cadence,grade.theme,grade.relation,grade.complete,grade.passed];

test('authored tonal arrivals really have leading voice and bass motion; only one is shared',()=>{
  for(const [i,score] of PHRASE_HINGE_CASES.entries()){
    const k=known[i],a=truth[score.id],p=k.pulse;
    assert.equal(score.frames,p*k.lead.length);
    assert.deepEqual(score.slots.map(({index})=>index),k.lead.map((_,j)=>j));
    assert.ok(score.slots.every(c=>Object.keys(c).sort().join(',')==='accompaniment,bass,harmony,index,melody'));
    assert.ok(!Object.hasOwn(score,'cadence')&&!Object.hasOwn(score,'theme')&&!Object.hasOwn(score,'relation'));
    const start=e=>e?.start, midi=e=>e?.midi??null;
    for(const [slot,note] of k.lead.entries()){
      const melody=eventsAt(score,slot,'melody'),bass=eventsAt(score,slot,'bass');
      assert.equal(melody.length,note===null?0:1);assert.equal(midi(melody[0]),note);
      assert.equal(bass.length,1);assert.equal(midi(bass[0]),k.bass[slot]);
      for(const e of [...melody,...bass])assert.deepEqual([e.start,e.end],[slot*p,slot*p+p*7/8]);
    }
    const [leadIn]=eventsAt(score,a.cadence-1,'melody'),[arrival]=eventsAt(score,a.cadence,'melody');
    assert.equal(arrival.midi-leadIn.midi,1);
    assert.equal(start(arrival),a.cadence*p);
    assert.equal(eventsAt(score,a.cadence,'accompaniment').filter(e=>e.start%p!==0).length,1);
    assert.equal(eventsAt(score,a.cadence-1,'accompaniment').filter(e=>e.start%p!==0).length,0);
    assert.equal(score.slots[a.cadence].harmony,i===0?'C':'G');
    assert.equal(score.slots[a.cadence-1].harmony,i===0?'G7':'D7');
    assert.deepEqual(score.slots.slice(a.theme,a.theme+3).map(x=>x.melody),score.cell);
    if(i===0){
      assert.equal(a.cadence,a.theme);
      assert.equal(eventsAt(score,a.theme,'melody').length,1);
      // The later C5 has the same pitch, not the beginning of the repeated cell.
      assert.equal(eventsAt(score,7,'melody')[0].midi,arrival.midi);
    }else{
      assert.notEqual(a.cadence,a.theme);
      assert.equal(eventsAt(score,a.theme,'melody')[0].midi,arrival.midi);
      assert.notEqual(eventsAt(score,a.theme,'melody')[0].id,arrival.id);
      assert.equal(eventsAt(score,6,'melody').length,0);
      assert.ok(eventsAt(score,6,'accompaniment').length>0);
    }
  }
});

test('cadence, recurrent melodic entrance and role evidence are independently checked',()=>{
  for(const score of PHRASE_HINGE_CASES){
    const good=truth[score.id];
    assert.deepEqual(flags(gradePhraseHinge(score,good)),[true,true,true,true,true]);
    assert.deepEqual(flags(gradePhraseHinge(score,{...good,cadence:good.cadence-1})),[false,true,true,true,false]);
    assert.deepEqual(flags(gradePhraseHinge(score,{...good,theme:score===guide?7:5})),[true,false,true,true,false]);
    assert.deepEqual(flags(gradePhraseHinge(score,{...good,relation:score===guide?'support-only':'shared'})),
      [true,true,false,true,false]);
    assert.deepEqual(flags(gradePhraseHinge(score,{...good,theme:null})),[true,false,true,false,false]);
  }
});

test('all typed study annotations obey the independent authored marker, relation and completeness oracle',()=>{
  for(const score of PHRASE_HINGE_CASES){
    const expected=truth[score.id];
    const starts=[null,...score.slots.map(s=>s.index)],roles=[null,...PHRASE_HINGE_CHOICES.relation];
    let typed=0,complete=0,passing=0;
    const originallyBlank=blankPhraseHingeDraft();
    for(const cadence of starts)for(const theme of starts)for(const relation of roles){
      const d={cadence,theme,relation};
      const checked=gradePhraseHinge(score,d);
      const valid=d.cadence!==null&&d.theme!==null&&d.relation!==null;
      const correct=Object.keys(d).map(k=>d[k]===expected[k]);
      assert.deepEqual(flags(checked),[...correct,valid,correct.every(Boolean)]);
      typed++;if(checked.complete)complete++;if(checked.passed)passing++;
    }
    assert.deepEqual([typed,complete,passing],score===guide?[243,128,1]:[363,200,1]);
    assert.deepEqual(originallyBlank,{cadence:null,theme:null,relation:null});
  }
});

test('malformed values do not become valid notes, acceptances or mutable defaults',()=>{
  const d=blankPhraseHingeDraft(), kept=setPhraseHingeChoice(d,'theme',4);
  assert.notEqual(kept,d);
  assert.equal(kept.theme,4);assert.equal(d.theme,null);
  for(const x of ['4',NaN,Infinity,4.51,16,-1,{},undefined])assert.equal(setPhraseHingeChoice(d,'theme',x),d);
  assert.equal(setPhraseHingeChoice(d,'score','guide'),d);
  assert.equal(setPhraseHingeChoice(d,'relation','both'),d);
  const misplaced=setPhraseHingeChoice({...truth.guide},'theme',9);
  assert.equal(gradePhraseHinge(guide,misplaced).complete,false);
  assert.equal(setPhraseHingeChoice(kept,'theme',4),kept);
  assert.equal(setPhraseHingeChoice(kept,'theme',null).theme,null);
  assert.throws(()=>gradePhraseHinge('unknown',d),RangeError);
  assert.throws(()=>planPhraseHinge(guide,d,'improv'),RangeError);
  assert.ok(Object.isFrozen(guide)&&Object.isFrozen(guide.events)&&Object.isFrozen(guide.events[0]));
});

test('the same authored clip is sample-identical for blank, correct and wrong annotation drafts',()=>{
  for(const score of PHRASE_HINGE_CASES){
    const good=truth[score.id],base=planPhraseHinge(score,good);
    assert.equal(base.marks,null);
    const source=renderPhraseHingeTimeline(base);
    assert.equal(base.rate,PHRASE_HINGE_RATE);
    assert.equal(source.length,score.frames);
    assert.ok(source.some(x=>Math.abs(x)>.07));
    assert.ok(source.every(x=>Number.isFinite(x)&&Math.abs(x)<.35));
    for(const d of [blankPhraseHingeDraft(),good,{...good,cadence:good.cadence-1},
      {...good,theme:0},{...good,relation:score===guide?'support-only':'shared'}]){
      const edited=planPhraseHinge(score,d,'draft');
      assert.deepEqual(edited.marks,d);
      assert.equal(edited.events,base.events);
      assert.deepEqual(renderPhraseHingeTimeline(edited),source);
    }
    for(let n=0;n<score.slots.length;n++){
      const end=(n+1)*score.pulseFrames;
      assert.ok(source.subarray(end-score.pulseFrames/8,end).every(x=>x===0));
    }
  }
});

test('guide note at shared frame is one real attack; transfer repeats same-pitch attack later',()=>{
  const a=renderPhraseHingeTimeline(planPhraseHinge(guide,{}));
  const b=renderPhraseHingeTimeline(planPhraseHinge(transfer,{}));
  assert.deepEqual(a.subarray(0,2000),a.subarray(4*guide.pulseFrames,4*guide.pulseFrames+2000));
  const p=transfer.pulseFrames;
  assert.deepEqual(b.subarray(5*p,6*p),b.subarray(7*p,8*p));
  const onlyLead={...planPhraseHinge(transfer,{}),events:transfer.events.filter(e=>e.track==='melody')};
  const isolated=renderPhraseHingeTimeline(onlyLead);
  assert.ok(isolated.subarray(5*p,6*p).some(x=>Math.abs(x)>.07));
  assert.ok(isolated.subarray(6*p,7*p).every(x=>x===0));
  assert.ok(isolated.subarray(7*p,8*p).some(x=>Math.abs(x)>.07));
  assert.ok(b.subarray(6*p,7*p).some(x=>Math.abs(x)>.07)); // support doesn't stop merely because melody rests.
});

function audioWitness() {
  const source={starts:[],stops:[],edges:[],disconnected:0,callback:null,
    start(...a){this.starts.push(a);},stop(...a){this.stops.push(a);},connect(...a){this.edges.push(a);},
    disconnect(){this.disconnected++;},addEventListener(kind,cb){assert.equal(kind,'ended');this.callback=cb;},
    notify(real){this.callback?.({isTrusted:real});}};
  const gain={gain:{value:null},edges:[],disconnected:0,connect(...a){this.edges.push(a);},disconnect(){this.disconnected++;}};
  const buffers=[];let sourceCount=0,gainCount=0;
  const context={currentTime:.05,createGain(){gainCount++;return gain;},
    createBuffer(channels,frames,rate){
      const bytes=new Float32Array(frames);
      buffers.push({channels,frames,rate,bytes});
      return {getChannelData(i){assert.equal(i,0);return bytes;}};
    },createBufferSource(){sourceCount++;return source;}};
  return {source,gain,buffers,context,counts:()=>[sourceCount,gainCount]};
}
test('native schedule starts one bounded clip; waveform and live/offline lifecycle remain separate',()=>{
  const p=planPhraseHinge(guide,truth.guide,'draft');
  const live=audioWitness(),dest={};let completed=0;
  const graph=schedulePhraseHinge(live.context,dest,p,.2,()=>completed++);
  assert.deepEqual(live.counts(),[1,1]);
  assert.deepEqual(live.source.starts,[[.2]]);assert.equal(graph.endTime,.2+76800/48000);
  assert.deepEqual(live.buffers.map(x=>[x.channels,x.frames,x.rate]),[[1,76800,48000]]);
  assert.deepEqual(live.buffers[0].bytes,renderPhraseHingeTimeline(p));
  assert.deepEqual(live.source.edges,[[live.gain]]);assert.deepEqual(live.gain.edges,[[dest]]);
  live.source.notify(false);assert.equal(completed,0);
  live.source.notify(true);live.source.notify(true);graph.stop();
  assert.equal(completed,1);
  assert.equal(live.source.disconnected,1);assert.equal(live.gain.disconnected,1);
  assert.deepEqual(live.source.stops,[]);

  const cancel=audioWitness(),cut=schedulePhraseHinge(cancel.context,dest,p,.4,()=>completed++);
  cut.stop();cut.stop();cancel.source.notify(true);
  assert.equal(completed,1);
  assert.deepEqual(cancel.source.stops,[[.05]]);
  assert.equal(cancel.source.disconnected,1);assert.equal(cancel.gain.disconnected,1);

  const offline=audioWitness();
  const render=schedulePhraseHinge(offline.context,dest,p,0);
  assert.equal(offline.source.callback,null);
  render.stop();
  assert.deepEqual(offline.source.stops,[[.05]]);
});

test('the renderer rejects malformed event placement and duplicate identity before scheduling',()=>{
  const p=planPhraseHinge(guide,{}),f=audioWitness();
  for(const broken of [{...p,rate:44100},{...p,events:[]},{...p,frames:0},
    {...p,events:[...p.events,p.events[0]]},
    {...p,events:[{...p.events[0],end:p.frames+1}]},
    {...p,events:[{...p.events[0],track:'markers'}]}]){
    assert.throws(()=>schedulePhraseHinge(f.context,{},broken,.04),RangeError);
  }
  assert.throws(()=>schedulePhraseHinge(f.context,{},p,-.01),RangeError);
  assert.deepEqual(f.counts(),[0,0]);
});
