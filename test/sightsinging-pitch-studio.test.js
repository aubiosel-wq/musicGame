import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  getStudy,referencePlan,estimatePitchFrame,createPitchAttempt,observePitchAttempt,finishPitchAttempt,grade,demoPitch
} from '../src/sightsinging-pitch-studio-model.js';

const count=4096, source={guide:[60,62,64],transfer:[55,63,58]};
const hz=m=>440*2**((m-69)/12);
function tone(rate,harmonicHz,amps=[.38],offset=.14){
  return Float32Array.from({length:count},(_,i)=>amps.reduce((acc,g,h)=>
    acc+g*Math.sin(2*Math.PI*harmonicHz*(h+1)*i/rate+offset*(h+1)),0));
}
function noise(seed,amplitude){
  let state=seed>>>0;
  return Float32Array.from({length:count},()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return amplitude*(2*state/2**32-1);
  });
}
const atMidi=(m,{rate=48000,cents=0,phase=.14,amps}={})=>estimatePitchFrame(tone(rate,hz(m)*2**(cents/1200),amps,phase),rate);
const see=(a,elapsedMs,estimate)=>observePitchAttempt(a,{elapsedMs,estimate});
function frames(id,index,midis,time=[400,500,600,700,800,900,1000,1100,1200,1300,1400,1500]){
  return midis.reduce((a,m,i)=>see(a,time[i],atMidi(m,{phase:.12+.07*i})),createPitchAttempt(id,index));
}

test('two authored pitch scores and explicit separate reference plans differ in pitch/contour',()=>{
  for(const id of ['guide','transfer']){
    const s=getStudy(id),r=referencePlan(id);
    assert.deepEqual(s.notes.map(n=>n.midi),source[id]);
    assert.deepEqual(r.events.map(n=>[n.atMs,n.durationMs]),[[0,400],[540,400],[1080,400]]);
    assert.equal(r.durationMs,1590);
    assert.deepEqual(referencePlan(id,1).events.map(n=>[n.midi,n.atMs,n.durationMs]),[[source[id][1],0,400]]);
    assert.equal(referencePlan(id,1).durationMs,510);
    assert.deepEqual([s.frameSize,s.windowStartMs,s.windowEndMs,s.attemptDurationMs],[4096,300,1500,1650]);
    assert.deepEqual([s.minimumFrameSpacingMs,s.minimumMatchingFrames,s.minimumMatchSpanMs,s.minimumVoicedAgreement,s.toleranceCents],
      [70,5,320,.60,45]);
    assert.equal(referencePlan(id,3),null);
    assert(!s.capturesRaw);
  }
  assert.deepEqual(getStudy('transfer').notes.map(n=>n.pitch),['G3','E♭4','B♭3']);
});

test('local periodicity matches original named pitches at 44.1/48/96 kHz without raw output',()=>{
  for(const rate of [44100,48000,96000]){
    for(const midi of [55,58,60,62,63,64]){
      const x=atMidi(midi,{rate,phase:.69});
      assert.equal(x.status,'pitch');assert.equal(x.midi,midi);
      assert(Math.abs(x.cents)<2);
      assert(x.confidence>.92);
      assert.equal(x.frameMs,1000*count/rate);
      assert.deepEqual(Object.keys(x),['status','frequencyHz','midi','cents','confidence','rms','frameMs','source']);
      assert(!Object.values(x).some(v=>v instanceof Float32Array));
    }
  }
});

test('fundamental with strong overtones differs from an isolated genuine octave',()=>{
  for(const rate of [44100,48000,96000]){
    for(const midi of [48,55,60]){
      for(const amps of [[.07,.55],[.12,.55,.02],[0,.57,.18]]){
        const x=atMidi(midi,{rate,amps,phase:.51});
        assert.equal(x.status,'pitch');
        assert.equal(x.midi,midi);
        assert(Math.abs(x.cents)<2.5);
      }
    }
    assert.equal(atMidi(72,{rate}).midi,72,'never halve a pure C5 to match written C4');
    assert.equal(atMidi(43,{rate}).midi,43,'never octave-fold actual G2 to G3');
  }
});

test('silence, DC, high seeded noise, sparse impulses, too-short and supplied invalid frames do not get a scoreable pitch',()=>{
  for(const rate of [44100,48000,96000]){
    for(const buf of [new Float32Array(count),Float32Array.from({length:count},()=>.5),tone(rate,220,[.004])]){
      const x=estimatePitchFrame(buf,rate);assert.equal(x.status,'silence');assert.equal(x.frequencyHz,null);
    }
    for(const seed of [1,314159,32452843,99991]){
      const x=estimatePitchFrame(noise(seed,.45),rate);
      assert.equal(x.status,'unvoiced');assert.equal(x.midi,null);
    }
    const impulse=new Float32Array(count);impulse[1234]=1;
    assert.equal(estimatePitchFrame(impulse,rate).midi,null);
    assert.equal(estimatePitchFrame(tone(rate,1200),rate).midi,null);
  }
  const invalid=tone(48000,220);invalid[22]=Infinity;
  assert.equal(estimatePitchFrame(invalid,48000).status,'invalid');
  assert.equal(estimatePitchFrame(new Float32Array(1024),48000).status,'invalid');
  assert.equal(estimatePitchFrame(new Float32Array(4096),NaN).status,'invalid');
  assert.equal(estimatePitchFrame(new Float64Array(4096),48000).status,'invalid');
});

test('scoring requires complete in-window nonoverlapping frame histories and actual monotone elapsed time',()=>{
  const f=atMidi(60), make=()=>atMidi(60);
  let a=createPitchAttempt('guide',0);
  for(const t of [100,200,300,350,380])a=see(a,t,make());
  assert.equal(a.observedFrames,0,'analyzer history still overlaps quiet preparation at these timestamps');
  a=see(a,400,f);assert.equal(a.observedFrames,1);
  for(const t of [400,410,425,475,484])a=see(a,t,make());
  assert.equal(a.observedFrames,1,'timestamps must advance and full native histories may not overlap');
  a=see(a,500,f);assert.equal(a.observedFrames,1,'a previously admitted same estimate object is not a new frame');
  for(const t of [600,700,800,900])a=see(a,t,make());
  assert.equal(a.matchingFrames,5);
  assert.equal(finishPitchAttempt(a,1000).status,'incomplete');
  assert.equal(finishPitchAttempt(a,1650).status,'pass');
  const later=see(a,1501,make());
  assert.equal(later.observedFrames,5);
  assert.equal(finishPitchAttempt(later,1500).status,'incomplete','finish cannot use an older clock than its latest observation');
  assert.equal(finishPitchAttempt(later,1650).status,'pass');
});

test('repeated real pitch presence passes; scant/no signal stays no-data, ample wrong octave is retry',()=>{
  const pass=finishPitchAttempt(frames('guide',0,[60,60,60,60,60]),1650);
  assert(pass.pass&&pass.matchingFrames===5&&pass.matchSpanMs===400&&pass.agreement===1);
  assert.equal(finishPitchAttempt(frames('guide',0,[60,60,60,60]),1650).status,'no-data');
  assert.equal(finishPitchAttempt(createPitchAttempt('guide',0),1650).status,'no-data');
  let quiet=createPitchAttempt('guide',0);
  for(const t of [400,500,600,700,800,900])quiet=see(quiet,t,estimatePitchFrame(new Float32Array(count),48000));
  const no=finishPitchAttempt(quiet,1650);
  assert.equal(no.status,'no-data');
  assert(no.observedFrames===6&&no.voicedFrames===0&&no.agreement===null);
  const actualOctave=finishPitchAttempt(frames('guide',0,[72,72,72,72,72,72]),1650);
  assert.equal(actualOctave.status,'retry');
  assert.equal(actualOctave.lastMidi,72);assert(actualOctave.lastCents>1190);
  const inconsistent=finishPitchAttempt(frames('guide',0,[60,60,60,60,60,72,72,72,72]),1650);
  assert.equal(inconsistent.status,'retry');
  assert.equal(inconsistent.agreement,5/9);
});

test('tolerance is relative to exact written MIDI and preserves a distinct learned/held-out state',()=>{
  for(const [cents,want] of [[42,'pass'],[-42,'pass'],[48,'retry'],[-48,'retry']]){
    let attempt=createPitchAttempt('transfer',1);
    for(const t of [400,500,600,700,800])attempt=see(attempt,t,atMidi(63,{cents,phase:t/1200}));
    assert.equal(finishPitchAttempt(attempt,1650).status,want);
  }
  const r=source.transfer.map((m,i)=>finishPitchAttempt(frames('transfer',i,Array(5).fill(m)),1650));
  assert(grade('transfer',r).pass);
  assert.equal(grade('transfer',r).passed,3);
  assert(!grade('guide',r).pass);
  assert(!grade('transfer',[r[0],r[0],r[2]]).pass);
  assert(!grade('transfer',[r[0],null,r[2]]).pass);
});

test('no-microphone keyboard comparison and mutable copied summaries cannot become a microphone grade',()=>{
  const examples=source.guide.map((m,i)=>demoPitch('guide',i,m));
  assert(examples.every(e=>e.source==='demo'&&e.assessment===false&&e.pitchMatch));
  assert(!grade('guide',examples).pass);
  assert(!grade('guide',examples.map(x=>({...x,pass:true,source:'microphone'}))).pass);
  const real=source.guide.map((m,i)=>finishPitchAttempt(frames('guide',i,Array(5).fill(m)),1650));
  assert(grade('guide',real).pass);
  assert(!grade('guide',JSON.parse(JSON.stringify(real))).pass);
  assert(!grade('guide',real.map(r=>({...r}))).pass);
  const attempt=createPitchAttempt('guide',0);
  const clonedEstimate={...atMidi(60)};
  assert.equal(see(attempt,500,clonedEstimate).matchingFrames,0);
  assert.equal(see({...attempt},500,atMidi(60)),null);
  assert.equal(finishPitchAttempt({...attempt},1650),null);
  assert(!Object.keys(real[0]).some(k=>k==='samples'||k==='pcm'||k==='media'));
});

test('half-grid harmonic troughs never sign a true upper octave as an authored target',()=>{
  const halfGrid=estimatePitchFrame(tone(32000,820,[.11,.18,.07,.03],.21),32000);
  assert.equal(halfGrid.status,'pitch');
  assert(Math.abs(halfGrid.frequencyHz-820)<1);
  const formerlyFolded=atMidi(70,{rate:44100,amps:[.07,.23,.16,.1],phase:.21});
  assert.equal(formerlyFolded.status,'pitch');
  assert.equal(formerlyFolded.midi,70);
  const profiles=[
    [.38],[.11,.18,.07,.03],[.07,.23,.16,.1],[.18,.18,.12,.1],
    [.3,.17,.13,.09],[.07,.55,.04,.02],[.12,.5,.09,.07],[.1,.3,.15,.09]
  ];
  let total=0,voiced=0;
  for(const rate of [22050,32000,44100,48000,96000]){
    for(const target of [55,58,60,62,63,64]){
      for(const amps of profiles)for(const phase of [.2,.7]){
        const pcm=tone(rate,hz(target+12),amps,phase).map(v=>v+.02);
        const x=estimatePitchFrame(pcm,rate);
        assert(x.status==='unvoiced'||x.midi===target+12,
          `rich octave ${target+12} @${rate} read ${x.midi} (${x.frequencyHz})`);
        total++;
        if(x.status==='pitch')voiced++;
      }
    }
  }
  assert.equal(total,480);
  assert(voiced>=380,'allow conservative abstention, not near-total refusal');
});

test('strong out-of-band carriers around the discrete image do not alias into any neighboring target',()=>{
  for(const rate of [32000,44100,48000,96000]){
    const downRate=rate/Math.floor(rate/12000);
    for(const midi of [55,58,60,62,63,64]){
      for(const image of [1,2,3]){
        for(const direction of [-1,1]){
          const f=image*downRate+direction*hz(midi);
          if(f>=rate/2)continue; // physical input must actually be below original-rate Nyquist
          for(const amp of [.1,.3,.7]){
            const frame=tone(rate,f,[amp],.42);
            const x=estimatePitchFrame(frame,rate);
            assert.equal(x.status,'unvoiced',
              `out-of-band ${f.toFixed(3)}Hz at ${rate} aliased into ${x.midi}`);
          }
        }
      }
    }
  }
});
