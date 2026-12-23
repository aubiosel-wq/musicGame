import test from 'node:test';
import assert from 'node:assert/strict';
import {overdubReceipt} from '../src/overdub-handoff-model.js';
import {renderOverdubSamples} from '../src/overdub-handoff-audio.js';
import {dualClockPlan,emptyDualClockDraft,gradeDualClock,inspectDualClock} from '../src/dual-clock-model.js';

// These fixtures transcribe the original examples independently of the new
// model. The take positions are already shifted by the approved whole-take move.
const cases={
  guide:{tempo:500000,shift:960,frames:72000,
    notes:[48,55,53,57,55,59,48,55,48,60],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]],
    snaps:{500000:[12000,24000,36000,48000],600000:[14400,28800,43200,43200]},
    foilDiffs:[62158,21733,48235],
  },
  transfer:{tempo:600000,shift:-720,frames:84000,
    notes:[52,59,48,55,50,57,52,59,52,64],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]],
    snaps:{500000:[12000,24000,48000,60000],600000:[14400,28800,43200,57600]},
    foilDiffs:[62158,34120,57835],
  },
};
const startTicks=[0,0,240,240,480,480,720,720,960,960];
const lengthTicks=[192,192,192,192,192,192,192,192,240,240];
const methods=['native-audio','event-reading'];
const tempos=[500000,600000];
const divisions=['480','960-scaled','960-header-only'];
const takes=['preserve','snap'];
const options=(caseId,draft={})=>({tempo:cases[caseId].tempo,division:'480',take:'preserve',...draft});
const receipt=(caseId,method='native-audio')=>({
  ...overdubReceipt(caseId,{revision:'r2',bundle:'both',placement:cases[caseId].shift,permission:'handoff'}),
  method,
});

function writtenGuide(data,division) {
  const scale=division==='960-scaled'?2:1;
  return data.notes.map((midi,i)=>({track:'bed',midi,tick:startTicks[i]*scale,length:lengthTicks[i]*scale}));
}
function eventGuide(data,draft) {
  // The four effective original-notation frame lengths per tick are literal,
  // not calculated by the implementation's PPQ/tempo formula.
  const shortened=draft.division==='960-header-only';
  const ratio=draft.tempo===500000?(shortened?25:50):(shortened?30:60);
  return {
    bed:data.notes.map((midi,i)=>({track:'bed',midi,at:startTicks[i]*ratio,length:lengthTicks[i]*ratio})),
    take:data.take.map(([at,length,midi],i)=>({track:'take',midi,length,
      at:draft.take==='preserve'?at:data.snaps[draft.tempo][i]})),
  };
}
function independentPcm(frames,events) {
  const samples=new Float64Array(frames);
  for (const {track,midi,at,length} of events) {
    const step=Math.PI*440*2**((midi-69)/12)/24000;
    for (let n=0;n<length;n++) {
      const level=n<96 ? n/96 : n>length-240 ? (length-n)/240 : 1;
      const s=Math.sin(step*n), c=Math.cos(step*n);
      // Algebraic second and third harmonics, independent of the renderer.
      const signal=track==='bed' ? s/10 : .14*(s+.56*s*c+.11*s*(3-4*s*s));
      samples[at+n]+=level*signal;
    }
  }
  return samples;
}
function different(a,b) {
  assert.equal(a.length,b.length);
  let n=0;
  for (let i=0;i<a.length;i++) if (Math.abs(a[i]-b[i])>1e-7) n++;
  return n;
}

test('fresh empty drafts preserve missing selections instead of inventing zero or defaults',()=>{
  const a=emptyDualClockDraft(),b=emptyDualClockDraft();
  assert.notEqual(a,b);
  assert.deepEqual(a,{tempo:null,division:null,take:null});
  a.tempo=500000;
  assert.equal(b.tempo,null);
  const proof=receipt('guide');
  assert.equal(inspectDualClock(proof,a),null);
  assert.equal(dualClockPlan(proof,b),null);
  assert.deepEqual(gradeDualClock(proof,a).checks,{tempo:true,division:false,take:false});
  assert.deepEqual(gradeDualClock(proof,null).checks,{tempo:false,division:false,take:false});
});

test('both receipt methods must match canonical R2 bundle, position, scope, rate and ordered events',()=>{
  let rejected=0;
  for (const caseId of Object.keys(cases)) {
    const good=receipt(caseId);
    const draft=options(caseId);
    const allTrue={tempo:true,division:true,take:true};
    for (const method of methods) {
      // Structural validity is not liveness; the host must still hold a lease.
      const clone=structuredClone({...good,method});
      const score=gradeDualClock(clone,draft);
      assert.equal(score.complete,true);
      assert.equal(score.passed,true);
      assert.deepEqual(score.checks,allTrue);
      assert.deepEqual(dualClockPlan(clone,draft).events,[...good.bed,...good.take]);
      clone.take[0].at+=1;
      assert.equal(dualClockPlan(clone,draft),null);
    }
    const variants=[undefined,null,true,[],{},
      ...Object.entries({
        caseId:caseId==='guide'?'transfer':'guide',method:'audio',revision:'r1',bundle:'bed-only',
        placement:-good.placement,permission:'audition-only',rate:44100,frames:good.frames-1,
      }).map(([key,value])=>({...good,[key]:value})),
      {...good,method:undefined},
    ];
    for (const track of ['bed','take']) {
      const events=good[track];
      variants.push(
        {...good,[track]:null},
        {...good,[track]:events.slice(1)},
        {...good,[track]:[...events].reverse()},
        {...good,[track]:Array(events.length)},
      );
      for (const [key,value] of Object.entries({track:'other',midi:61,at:events[0].at+1,length:events[0].length-1})) {
        variants.push({...good,[track]:[{...events[0],[key]:value},...events.slice(1)]});
      }
    }
    for (const proof of variants) {
      assert.equal(inspectDualClock(proof,draft),null);
      assert.equal(dualClockPlan(proof,draft),null);
      const score=gradeDualClock(proof,draft);
      assert.equal(score.complete,false);
      assert.equal(score.passed,false);
      assert.deepEqual(score.checks,{tempo:false,division:false,take:false});
      rejected++;
    }
  }
  assert.equal(rejected,60);
});

test('320 selections across cases and receipt modalities have independent field checks',()=>{
  let total=0,complete=0,passed=0;
  for (const [caseId,data] of Object.entries(cases))
  for (const method of methods) {
    const proof=receipt(caseId,method);
    for (const tempo of [null,'500000',...tempos])
    for (const division of [null,480,...divisions])
    for (const take of [null,'quantize',...takes]) {
      const draft={tempo,division,take};
      const expected={
        tempo:tempo===data.tempo,division:division==='480'||division==='960-scaled',take:take==='preserve',
      };
      const full=tempos.includes(tempo)&&divisions.includes(division)&&takes.includes(take);
      const pass=Object.values(expected).every(Boolean);
      const score=gradeDualClock(proof,draft);
      assert.deepEqual(score.checks,expected);
      assert.equal(score.complete,full);
      assert.equal(score.passed,pass);
      assert.equal(Boolean(inspectDualClock(proof,draft)),full);
      assert.equal(Boolean(dualClockPlan(proof,draft)),full);
      assert.ok(Object.values(score.feedback).every(value=>typeof value==='string'&&value.length>0));
      total++;
      if (full) complete++;
      if (pass) passed++;
    }
  }
  assert.deepEqual({total,complete,passed},{total:320,complete:48,passed:8});
});

test('all 24 complete variants reconstruct exact bounded events and match independent 48 kHz PCM',()=>{
  let compared=0,maxError=0;
  for (const [caseId,data] of Object.entries(cases))
  for (const tempo of tempos)
  for (const division of divisions)
  for (const take of takes) {
    const proof=receipt(caseId),draft={tempo,division,take};
    const expected=eventGuide(data,draft);
    const inspection=inspectDualClock(proof,draft);
    assert.deepEqual(inspection,{
      caseId,rate:48000,frames:data.frames,division,ppq:division==='480'?480:960,tempo,
      bedTicks:writtenGuide(data,division),bed:expected.bed,take:expected.take,events:[...expected.bed,...expected.take],
    });
    assert.ok(inspection.events.every(e=>e.at>=0&&e.at+e.length<=data.frames));
    const plan=dualClockPlan(proof,draft);
    assert.deepEqual(plan,{caseId,mode:'mix',frames:data.frames,events:inspection.events});
    const actual=renderOverdubSamples(plan), independent=independentPcm(data.frames,[...expected.bed,...expected.take]);
    assert.equal(actual.length,data.frames);
    for (let i=0;i<actual.length;i++) maxError=Math.max(maxError,Math.abs(actual[i]-independent[i]));
    compared+=actual.length;
  }
  assert.equal(compared,1872000);
  assert.ok(maxError<6e-8,String(maxError));
});

test('both valid PPQ forms match the approved frames byte-for-byte, unlike the three isolated foils',()=>{
  for (const [caseId,data] of Object.entries(cases)) {
    const proof=receipt(caseId),draft=options(caseId);
    const expected=renderOverdubSamples({frames:proof.frames,events:[...proof.bed,...proof.take]});
    const original=inspectDualClock(proof,draft);
    const fine=inspectDualClock(proof,{...draft,division:'960-scaled'});
    assert.deepEqual(fine.bed,original.bed);
    assert.deepEqual(fine.take,original.take);
    assert.notDeepEqual(fine.bedTicks,original.bedTicks);
    assert.deepEqual(renderOverdubSamples(dualClockPlan(proof,draft)),expected);
    assert.deepEqual(renderOverdubSamples(dualClockPlan(proof,{...draft,division:'960-scaled'})),expected);
    for (const [i,extra] of [
      {tempo:caseId==='guide'?600000:500000},{take:'snap'},{division:'960-header-only'},
    ].entries()) {
      const foil={...draft,...extra};
      const grade=gradeDualClock(proof,foil);
      assert.equal(grade.passed,false);
      assert.deepEqual(Object.keys(grade.checks).filter(k=>!grade.checks[k]),Object.keys(extra));
      assert.equal(different(expected,renderOverdubSamples(dualClockPlan(proof,foil))),data.foilDiffs[i]);
    }
  }
});

test('tempo swap may reach the enclosure end but does not reapply placement or truncate',()=>{
  const proof=receipt('guide');
  for (const division of ['480','960-scaled']) {
    const foil=options('guide',{tempo:600000,division});
    const {bed,take}=inspectDualClock(proof,foil);
    assert.deepEqual([bed.at(-1).at,bed.at(-1).length,bed.at(-1).at+bed.at(-1).length],[57600,14400,72000]);
    assert.deepEqual(take.map(e=>e.at),cases.guide.take.map(e=>e[0]));
    const pcm=renderOverdubSamples(dualClockPlan(proof,foil));
    assert.equal(pcm.length,72000);
    assert.notEqual(pcm[71999],0);
  }
});

test('inspection and render plans do not retain mutable supplied PCM event rows',()=>{
  const copy=structuredClone(receipt('transfer','event-reading')), draft=options('transfer');
  const view=inspectDualClock(copy,draft), plan=dualClockPlan(copy,draft);
  assert.notEqual(plan.events[0],copy.bed[0]);
  assert.notEqual(plan.events.at(-1),copy.take.at(-1));
  copy.bed[0].midi=60;copy.take.at(-1).length=1;draft.take='snap';
  assert.equal(plan.events[0].midi,52);
  assert.equal(plan.events.at(-1).length,9600);
  assert.equal(view.take.at(-1).at,57720);
  assert.throws(()=>{view.bedTicks[0].tick=1;},TypeError);
  assert.throws(()=>{view.take[0].at=1;},TypeError);
  assert.throws(()=>{plan.events[0].at=1;},TypeError);
  assert.throws(()=>{plan.events.pop();},TypeError);
});
