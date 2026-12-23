import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OVERDUB_RATE, OVERDUB_CASES, OVERDUB_BUNDLES, OVERDUB_PERMISSIONS,
  emptyOverdubDraft, gradeOverdubDraft, overdubPlan, overdubReceipt,
} from '../src/overdub-handoff-model.js';
import {renderOverdubSamples, playOverdub} from '../src/overdub-handoff-audio.js';

const independent = {
  guide:{
    frames:72000, dest:12000, source:11040, shift:960,
    bed:[[0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],
      [36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60]],
    take:[[11136,7300,72],[22920,7800,74],[35260,6200,76],[47040,8400,67]],
    old:[[11136,7300,72],[22920,7800,74],[35260,6200,77],[47040,8400,67]],
    expected:[12096,23880,36220,48000],
  },
  transfer:{
    frames:84000, dest:14400, source:15120, shift:-720,
    bed:[[0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],
      [43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64]],
    take:[[15000,8560,67],[29760,7120,66],[43836,8280,64],[58440,9600,71]],
    old:[[15000,8560,67],[29760,7120,68],[43836,8280,64],[58440,9600,71]],
    expected:[14280,29040,43116,57720],
  },
};

const valid = caseId => ({revision:'r2',bundle:'both',placement:independent[caseId].shift,permission:'handoff'});
const events = (track,rows,shift=0) => rows.map(([at,length,midi])=>({track,midi,at:at+shift,length}));

test('source markers and both revisions are immutable and independently transcribed',()=>{
  assert.equal(OVERDUB_RATE,48000);
  assert.deepEqual(OVERDUB_CASES.map(c=>c.id),['guide','transfer']);
  for(const c of OVERDUB_CASES) {
    const base=independent[c.id], [old,current]=c.revisions;
    assert.equal(old.title,current.title);
    assert.notEqual(old.id,current.id);
    assert.notDeepEqual(old.events,current.events);
    assert.deepEqual([c.requiredMarker,old.marker,current.marker], [base.dest,base.source,base.source]);
    assert.deepEqual(old.events,events('take',base.old));
    assert.deepEqual(current.events,events('take',base.take));
    assert.deepEqual(c.bed,events('bed',base.bed));
    assert.throws(()=>{c.bed[0].at=1;},TypeError);
  }
});

test('exhaustive signed-placement, identity, bundle and permission matrix has one passing receipt per case',()=>{
  let total=0;
  for(const c of OVERDUB_CASES){
    let passed=0, complete=0;
    const shift=independent[c.id].shift;
    for(const revision of ['r1','r2',null])
    for(const bundle of ['bed-only','both','take-only',null])
    for(const placement of [0,-shift,shift-1,shift,shift+1,null])
    for(const permission of ['handoff','audition-only','unfiled',null]) {
      const draft={revision,bundle,placement,permission};
      const result=gradeOverdubDraft(c.id,draft);
      const checks={revision:revision==='r2',bundle:bundle==='both',placement:placement===shift,permission:permission==='handoff'};
      assert.deepEqual(result.checks,checks);
      assert.equal(result.complete,Object.values(draft).every(x=>x!==null));
      assert.equal(result.passed,Object.values(checks).every(Boolean));
      assert.equal(!!overdubReceipt(c.id,draft),result.passed);
      if(result.passed)passed++;
      if(result.complete)complete++;
      total++;
    }
    assert.equal(passed,1);
    assert.equal(complete,90);
  }
  assert.equal(total,576);
});

test('monitor listens independently of claimed delivery and receipt reflects current plan only',()=>{
  for(const c of OVERDUB_CASES){
    const draft=valid(c.id), truth=independent[c.id];
    const immutable = overdubReceipt(c.id,draft);
    assert.deepEqual(immutable.take.map(e=>e.at),truth.expected);
    assert.deepEqual(immutable.take,events('take',truth.take,truth.shift));
    assert.deepEqual(immutable.bed,events('bed',truth.bed));
    assert.deepEqual([...immutable.bed,...immutable.take],overdubPlan(c.id,draft,'mix').events);
    const first=overdubPlan(c.id,draft,'bed');
    assert.deepEqual(first,overdubPlan(c.id,emptyOverdubDraft(),'bed'));
    assert.deepEqual(first,overdubPlan(c.id,{revision:'r1',placement:0,bundle:'take-only',permission:'unfiled'},'bed'));
    for(const bundle of OVERDUB_BUNDLES)for(const permission of OVERDUB_PERMISSIONS) {
      const other={...draft,bundle:bundle.id,permission:permission.id};
      assert.deepEqual(overdubPlan(c.id,other,'mix'),overdubPlan(c.id,draft,'mix'));
    }
    assert.notDeepEqual(overdubPlan(c.id,{...draft,revision:'r1'},'mix'),overdubPlan(c.id,draft,'mix'));
    assert.equal(overdubReceipt(c.id,{...draft,revision:'r1'}),null);
    draft.placement++;
    assert.equal(overdubReceipt(c.id,draft),null);
    assert.deepEqual(immutable.take.map(e=>e.at),truth.expected);
    assert.throws(()=>{immutable.take[0].at=4;},TypeError);
  }
});

test('preserves event-to-marker microtiming and half-open lengths, including one-frame foils',()=>{
  for(const c of OVERDUB_CASES){
    const truth=independent[c.id], draft=valid(c.id);
    const take=overdubPlan(c.id,draft,'take'), old=overdubPlan(c.id,{...draft,revision:'r1'},'take');
    assert.equal(take.frames,truth.frames);
    assert.deepEqual(take.events.map(x=>x.at-truth.dest),truth.take.map(x=>x[0]-truth.source));
    assert.deepEqual(take.events.map(x=>x.at),old.events.map(x=>x.at));
    for(const delta of [-1,1]){
      const foil={...draft,placement:draft.placement+delta};
      const shifted=overdubPlan(c.id,foil,'take');
      shifted.events.forEach((e,i)=>{
        const original=take.events[i];
        assert.deepEqual([e.at,e.at+e.length,e.midi],[original.at+delta,original.at+original.length+delta,original.midi]);
      });
      assert.equal(gradeOverdubDraft(c.id,foil).checks.placement,false);
    }
  }
});

const synthOracle = (frames,bed,take,shift=0) => {
  const result=new Float64Array(frames), R=48000;
  for(const [kind,rows] of [['bed',bed],['take',take]]) {
    for(const [source,N,k] of rows) {
      const start=source+(kind==='take'?shift:0), w=2*Math.PI*440*Math.pow(2,(k-69)/12)/R;
      for(let i=start;i<start+N;i++) {
        const n=i-start, envelope=n<96 ? n/96 : n>N-240 ? (N-n)/240 : 1;
        // Third harmonic expressed through the trigonometric identity, not
        // the synthesis implementation's direct harmonic oscillator.
        const s=Math.sin(w*n), c=Math.cos(w*n);
        const wave=kind==='bed' ? s/10 : .14*(s+.56*s*c+.11*(3*s-4*s*s*s));
        result[i]+=envelope*wave;
      }
    }
  }
  return result;
};

test('all 48 kHz enclosures match an independent folded-harmonic oracle and render deterministic mix',()=>{
  let compared=0;
  for(const c of OVERDUB_CASES){
    const f=independent[c.id], draft=valid(c.id);
    const independentPlans=[
      ['bed','r2',f.shift,f.bed,[]],
      ['take','r2',f.shift,[],f.take],
      ['mix','r2',f.shift,f.bed,f.take],
      ['mix','r1',f.shift,f.bed,f.old],
      ['mix','r2',f.shift-1,f.bed,f.take],
      ['mix','r2',f.shift+1,f.bed,f.take],
    ];
    for(const [mode,revision,placement,bed,take] of independentPlans){
      const plan=overdubPlan(c.id,{...draft,revision,placement},mode);
      const actual=renderOverdubSamples(plan), expected=synthOracle(f.frames,bed,take,placement);
      assert.deepEqual(actual,renderOverdubSamples(plan));
      for(let i=0;i<f.frames;i++){
        assert.ok(Math.abs(actual[i]-expected[i])<6e-8,`${c.id}/${mode}/${revision}/${placement} sample ${i}`);
        compared++;
      }
    }
    const take=renderOverdubSamples(overdubPlan(c.id,draft,'take'));
    for(const [at,length] of f.take) {
      assert.equal(take[at+f.shift+length],0,'exclusive end');
      assert.equal(take[at+f.shift-1],0,'no pre-roll');
      assert.notEqual(take[at+f.shift+length-1],0,'last sample exists');
    }
  }
  assert.equal(compared,936000);
});

test('foreign cases, invalid plans, and scalar coercion cannot produce an accepted receipt',()=>{
  assert.equal(overdubPlan('toString',valid('guide'),'bed'),null);
  assert.equal(overdubPlan('guide',emptyOverdubDraft(),'mix'),null);
  assert.equal(overdubPlan('guide',valid('guide'),'constructor'),null);
  assert.equal(overdubReceipt('guide',valid('transfer')),null);
  assert.equal(overdubReceipt('guide',{...valid('guide'),placement:'960'}),null);
  assert.equal(overdubReceipt('guide',{...valid('guide'),revision:['r2']}),null);
  assert.equal(overdubReceipt('guide',{...valid('guide'),permission:'__proto__'}),null);
  const bad={frames:8,events:[{at:4,length:5,track:'bed',midi:69}]};
  assert.throws(()=>renderOverdubSamples(bad),/in-range/);
});

function fakeAudio({failStart=false}={}){
  let channel;
  const calls=[], listeners=new Map();
  const node=name=>({connect(x){calls.push([name,'connect',x]);},disconnect(){calls.push([name,'disconnect']);}});
  const source={
    ...node('source'),
    addEventListener(type,fn,opts){calls.push(['listen',type,opts]);listeners.set(type,fn);},
    removeEventListener(type,fn){assert.equal(fn,listeners.get(type));calls.push(['unlisten',type]);listeners.delete(type);},
    start(...a){calls.push(['start',...a]);if(failStart)throw new Error('start error');},
    stop(...a){calls.push(['stop',...a]);},
  };
  const ctx={
    currentTime:.02,destination:{kind:'destination'},
    createBuffer(count,frames,rate){
      calls.push(['buffer',count,frames,rate]);channel=new Float32Array(frames);return {getChannelData:()=>channel};
    },
    createBufferSource(){calls.push(['create-source']);return source;},
    createGain(){calls.push(['create-master']);return node('master');},
  };
  return {ctx,calls,listeners,getBuffer:()=>channel};
}
const kinds = (a,k) => a.calls.filter(x=>x[0]===k);

test('single native-buffer scheduler uses exact horizon and never registers an offline completion callback',()=>{
  const plan=overdubPlan('guide',valid('guide'),'mix');
  const a=fakeAudio();
  const control=playOverdub(a.ctx,plan,{at:.375});
  assert.deepEqual(kinds(a,'buffer'),[['buffer',1,72000,48000]]);
  assert.equal(kinds(a,'create-source').length,1);
  assert.equal(kinds(a,'create-master').length,1);
  assert.deepEqual(kinds(a,'start'),[['start',.375]]);
  assert.equal(a.listeners.size,0);
  assert.deepEqual(a.getBuffer(),renderOverdubSamples(plan));
  control.stop();control.stop();
  assert.equal(kinds(a,'stop').length,1);
});

test('native ended, user cancellation, and source start error are separate lifecycle paths',()=>{
  const plan=overdubPlan('transfer',valid('transfer'),'take');
  let ended=0;
  const a=fakeAudio();
  const x=playOverdub(a.ctx,plan,{onEnded:()=>ended++});
  const stale=a.listeners.get('ended');
  assert.equal(typeof stale,'function');
  stale({isTrusted:false});
  assert.equal(ended,0);
  assert.equal(a.listeners.get('ended'),stale,'scripted ended does not consume the listener');
  x.stop();stale({isTrusted:true});x.stop();
  assert.equal(ended,0);
  assert.equal(kinds(a,'stop').length,1);
  const b=fakeAudio(), y=playOverdub(b.ctx,plan,{onEnded:()=>ended++});
  const natural=b.listeners.get('ended');
  natural({isTrusted:false});
  assert.equal(ended,0);
  natural({isTrusted:true});
  assert.equal(b.listeners.size,0);
  natural({isTrusted:true});
  y.stop();
  assert.equal(ended,1);
  assert.equal(kinds(b,'stop').length,0);
  assert.equal(b.calls.filter(x=>x[1]==='disconnect').length,2);
  const c=fakeAudio({failStart:true});
  assert.throws(()=>playOverdub(c.ctx,plan,{onEnded:()=>ended++}),/start error/);
  assert.equal(c.listeners.size,0);
  assert.equal(c.calls.filter(x=>x[1]==='disconnect').length,2);
  assert.equal(ended,1);
});
