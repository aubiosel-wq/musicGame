import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES, RULES, gradeDraft, isSequenceStaircasePreview, makeDraft, makePreview,
  NOTE_AMPLITUDE, NOTE_EDGE_FRAMES, SAMPLE_RATE, setNote, setRule, TOTAL_FRAMES,
} from '../src/sequence-staircase-model.js';
import {
  createSequenceStaircaseBuffer, createSequenceStaircaseTransport, scheduleSequenceStaircasePreview,
} from '../src/sequence-staircase-audio.js';

// Independent score and clock fixtures for the two selected exercises.
const score = {
  guide: {
    source:['C4','D4','E4'], tonal:['E4','F4','G4'], real:['E4','F#4','G#4'],
    frames:[0,12000,30000,48000], targetRule:'tonal', semitones:4,
    choices:[['F4','F#4','Gb4'],['G4','G#4','Ab4']],
  },
  transfer: {
    source:['F4','A4','G4'], tonal:['D4','F4','E4'], real:['D4','F#4','E4'],
    frames:[0,14400,26400,48000], targetRule:'real', semitones:-3,
    choices:[['F4','F#4','Gb4'],['Eb4','E4','Fb4']],
  },
};
const midi = {C4:60,D4:62,Eb4:63,E4:64,Fb4:64,F4:65,'F#4':66,Gb4:66,G4:67,'G#4':68,Ab4:68,A4:69};
const draft = (id,rule,n0,n1) => setNote(setNote(setRule(makeDraft(id),rule),0,n0),1,n1);
const near = (a,b,tolerance=1e-8) => assert.ok(Math.abs(a-b)<=tolerance,`${a} != ${b}`);

test('original scale-step and fixed-semitone versions share anchor and original times, but are not the same sequence', () => {
  assert.deepEqual(RULES,['tonal','real']);
  for (const [id,x] of Object.entries(score)) {
    const c = CASES[id];
    for (const kind of ['source','tonal','real']) {
      assert.deepEqual(c[kind].map(n=>n.id),x[kind]);
      assert.deepEqual(c[kind].map(n=>n.midi),x[kind].map(n=>midi[n]));
    }
    assert.equal(c.anchor,c.tonal[0]);
    assert.equal(c.anchor,c.real[0]);
    assert.equal(c.semitones,x.semitones);
    assert.deepEqual(c.frames,x.frames);
    assert.deepEqual(c.choices.map(bank=>bank.map(n=>n.id)),x.choices);
    assert.deepEqual(c.real.map((n,i)=>n.midi-c.source[i].midi),Array(3).fill(x.semitones));
    assert.ok(c.tonal.some((n,i)=>n.midi-c.source[i].midi!==x.semitones));
  }
});

test('96 possible draft combinations grade independently, including actual pitch versus written accidental', () => {
  for (const [id,x] of Object.entries(score)) {
    const [,want0,want1] = x[x.targetRule];
    let count=0,passed=0;
    for (const rule of [null,...RULES])
      for (const n0 of [null,...x.choices[0]])
        for (const n1 of [null,...x.choices[1]]) {
          const actual=gradeDraft(id,draft(id,rule,n0,n1));
          const notes=[[n0,want0],[n1,want1]].map(([got,want])=>({pitch:midi[got]===midi[want],spelling:got===want}));
          assert.deepEqual(actual,{rule:rule===x.targetRule,notes,passed:rule===x.targetRule&&n0===want0&&n1===want1});
          count++;passed+=Number(actual.passed);
        }
    assert.equal(count,48);
    assert.equal(passed,1);
  }
  assert.deepEqual(gradeDraft('transfer',draft('transfer','real','Gb4','Fb4')),
    {rule:true,notes:[{pitch:true,spelling:false},{pitch:true,spelling:false}],passed:false});
  assert.deepEqual(gradeDraft('transfer',draft('transfer','real','F4','E4')),
    {rule:true,notes:[{pitch:false,spelling:false},{pitch:true,spelling:true}],passed:false});
});

test('draft edits and authentic previews stay immutable, case-owned, and separate from grades', () => {
  const blank=makeDraft('transfer');
  assert.deepEqual(blank,{rule:null,noteIds:[null,null]});
  const complete=draft('transfer','tonal','F#4','E4');
  assert.ok(Object.isFrozen(blank)&&Object.isFrozen(complete.noteIds)&&Object.isFrozen(CASES.transfer.choices[0]));
  assert.equal(setNote(complete,-1,'D4'),complete);
  assert.equal(setNote(complete,'0','Gb4'),complete);
  assert.equal(setNote(complete,1,'F#4'),complete);
  assert.equal(setRule(complete,'chromatic'),complete);
  assert.equal(setNote(complete,0,'F#4'),complete);
  assert.deepEqual(setNote(complete,0,null),{rule:'tonal',noteIds:[null,'E4']});
  assert.equal(setRule(complete,null).rule,null);
  assert.equal(setNote({...complete},0,'Gb4'),null);
  assert.equal(makeDraft('__proto__'),null);
  assert.equal(gradeDraft('guide',complete),null);
  assert.equal(makePreview('transfer',blank),null);
  assert.equal(makePreview('guide',complete,{kind:'real'}),null);
  assert.equal(makePreview('transfer',{...complete},{kind:'source'}),null);
  assert.equal(makePreview('transfer',complete,{kind:'bad'}),null);
  assert.equal(makePreview('transfer',complete,{kind:null}),null);
  const play=makePreview('transfer',complete);
  assert.ok(isSequenceStaircasePreview(play)&&Object.isFrozen(play.notes));
  assert.equal(isSequenceStaircasePreview({...play}),false);
  assert.deepEqual(play.notes.map(n=>n.id),score.transfer.real);
  assert.equal(gradeDraft('transfer',complete).rule,false);
  assert.deepEqual(makePreview('transfer',setRule(complete,'real')).notes,play.notes);
});

class Source extends EventTarget {
  constructor(){super();this.starts=[];this.stops=0;this.disconnects=0;}
  connect(destination){this.destination=destination;}
  disconnect(){this.disconnects++;}
  start(...args){this.starts.push(args);}
  stop(){this.stops++;this.end();}
  end(){this.dispatchEvent(new Event('ended'));}
}
class Context extends EventTarget {
  static contexts=[];
  constructor(){
    super();this.currentTime=2;this.state='running';this.destination={};this.sources=[];
    Context.contexts.push(this);
  }
  createBuffer(channels,length,rate){
    assert.equal(channels,1);
    const data=new Float32Array(length);
    return {length,rate,duration:length/rate,getChannelData(channel){assert.equal(channel,0);return data;}};
  }
  createBufferSource(){const s=new Source();this.sources.push(s);return s;}
  setState(state){this.state=state;this.dispatchEvent(new Event('statechange'));}
}
async function withAudio(Audio,fn){
  const prev=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  Object.defineProperty(globalThis,'AudioContext',{configurable:true,writable:true,value:Audio});
  try{return await fn();}
  finally{if(prev)Object.defineProperty(globalThis,'AudioContext',prev);else delete globalThis.AudioContext;}
}
const pcm = plan => createSequenceStaircaseBuffer(new Context(),plan).getChannelData(0);

test('fixed timing and 48k PCM across input, key-preserving, and interval-preserving previews', () => {
  assert.deepEqual([SAMPLE_RATE,TOTAL_FRAMES,NOTE_EDGE_FRAMES,NOTE_AMPLITUDE],[48000,48000,240,.18]);
  for (const [id,x] of Object.entries(score)) {
    for (const kind of ['source','tonal','real']) {
      const plan=makePreview(id,makeDraft(id),{kind});
      assert.deepEqual(plan.frames,x.frames);
      assert.equal(plan.notes.length,3);
      const samples=pcm(plan);
      const maxError=[0,0,0];
      x[kind].forEach((name,index)=>{
        const start=x.frames[index],n=x.frames[index+1]-start;
        const hz=440 * Math.pow(2,(midi[name]-69)/12);
        for(let j=0;j<n;j++){
          const gain=Math.min(j,n-1-j,240)/240;
          const value=.18*gain*Math.sin(2*Math.PI*(j/48000)*hz);
          maxError[index]=Math.max(maxError[index],Math.abs(samples[start+j]-value));
        }
        assert.equal(samples[start],0);
        assert.equal(samples[start+n-1],0);
      });
      maxError.forEach(e=>near(e,0));
      assert.ok(samples.some(v=>v>.179)&&samples.every(v=>Number.isFinite(v)&&Math.abs(v)<=.18000001));
    }
  }
  const exact=pcm(makePreview('transfer',draft('transfer','real','F#4','E4')));
  const enharmonic=pcm(makePreview('transfer',draft('transfer','real','Gb4','Fb4')));
  assert.deepEqual(exact,enharmonic);
  const tonal=pcm(makePreview('transfer',makeDraft('transfer'),{kind:'tonal'}));
  assert.deepEqual(exact.slice(0,14400),tonal.slice(0,14400));
  assert.notDeepEqual(exact.slice(14400,26400),tonal.slice(14400,26400));
  assert.deepEqual(exact.slice(26400),tonal.slice(26400));
});

test('exactly one scheduled native buffer, no timed stop or unbranded waveform', () => {
  const context = new Context();
  const plan=makePreview('guide',makeDraft('guide'),{kind:'source'});
  assert.throws(()=>createSequenceStaircaseBuffer(context,{...plan}),/Invalid sequence staircase preview/);
  assert.throws(()=>scheduleSequenceStaircasePreview(context,context.destination,plan,-1),/Invalid.*clock/);
  assert.throws(()=>scheduleSequenceStaircasePreview(context,context.destination,plan,Infinity),/Invalid.*clock/);
  const scheduled=scheduleSequenceStaircasePreview(context,context.destination,plan,.25);
  assert.deepEqual(scheduled.source.starts,[[.25]]);
  assert.equal(scheduled.source.buffer.length,48000);
  assert.equal(scheduled.endTime,1.25);
  scheduled.source.end();
  assert.equal(scheduled.source.disconnects,1);
});

test('transport does not credit old, suspended, or deliberately stopped sources', async () => {
  await withAudio(Context,async()=>{
    const plan=makePreview('guide',makeDraft('guide'),{kind:'source'});
    let completions=0,interruptions=0;
    const transport=createSequenceStaircaseTransport(()=>interruptions++);
    const play=()=>transport.play(plan,()=>completions++);
    const first=await play();
    near(first.start,2.065);near(first.end,3.065);near(transport.time(),2);
    const ctx=Context.contexts.at(-1);
    const old=ctx.sources.at(-1);
    await play();
    const fresh=ctx.sources.at(-1);
    assert.equal(old.stops,1);
    old.end();assert.equal(completions,0);
    fresh.end();fresh.end();assert.equal(completions,1);
    await play();const stopped=ctx.sources.at(-1);
    transport.stop();stopped.end();assert.equal(completions,1);assert.equal(interruptions,0);
    await play();const interrupted=ctx.sources.at(-1);
    ctx.setState('suspended');interrupted.end();
    assert.equal(interruptions,1);assert.equal(completions,1);
    ctx.setState('running');
    await play();const latest=ctx.sources.at(-1);
    // Safari may deliver this event even after the audio context has changed.
    ctx.state='interrupted';latest.end();
    assert.equal(interruptions,2);assert.equal(completions,1);
  });
});

test('resuming an audio context after another action cannot commit a stale preview', async () => {
  class DeferredContext extends Context {
    constructor(){super();this.state='suspended';this.pending=[];}
    resume(){return new Promise(resolve=>this.pending.push(resolve));}
  }
  await withAudio(DeferredContext,async()=>{
    const plan=makePreview('guide',makeDraft('guide'),{kind:'source'});
    let ended=0;
    const transport=createSequenceStaircaseTransport();
    const old=transport.play(plan,()=>ended++);
    const ctx=Context.contexts.at(-1);
    transport.stop();
    const latest=transport.play(plan,()=>ended++);
    assert.equal(ctx.pending.length,2);
    ctx.setState('running');
    ctx.pending[0]();
    assert.equal(await old,null);
    assert.equal(ctx.sources.length,0);
    ctx.pending[1]();
    assert.ok(await latest);
    assert.equal(ctx.sources.length,1);
    ctx.sources[0].end();
    assert.equal(ended,1);
  });
});
