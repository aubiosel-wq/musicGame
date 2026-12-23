import test from 'node:test';
import assert from 'node:assert/strict';
import {overdubPlan, overdubReceipt} from '../src/overdub-handoff-model.js';
import {renderOverdubSamples} from '../src/overdub-handoff-audio.js';
import {
  SEND_PATCH_RATE,SEND_PATCH_DELAY_FRAMES,SEND_PATCH_LEVEL,SEND_PATCH_CASES,SEND_PATCH_ROUTES,SEND_PATCH_GAINS,
  inspectSendPatch,sendPatchPlan,renderSendPatchSamples,playSendPatch,gradeSendPatch,sendPatchReceipt,
} from '../src/send-patch-model.js';

// Test-only transcription of the two M441 aligned sessions. These rows do not
// feed the application; the production renderer calls the M441 renderer.
const originals={
  guide:{shift:960,frames:72000,route:'post',takeEnd:56400,returnEnd:63600,
    bed:[[0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],
      [36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60]],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]]},
  transfer:{shift:-720,frames:84000,route:'pre',takeEnd:67320,returnEnd:74520,
    bed:[[0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],
      [43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64]],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]]},
};
const cases=Object.keys(originals);
const draft=caseId=>({revision:'r2',bundle:'both',permission:'handoff',placement:originals[caseId].shift});
const proof=caseId=>overdubReceipt(caseId,draft(caseId));

test('only the named current case, R2, exact placement and complete local-only handoff can supply source material',()=>{
  assert.deepEqual(SEND_PATCH_CASES.map(c=>c.id),cases);
  assert.deepEqual([SEND_PATCH_RATE,SEND_PATCH_DELAY_FRAMES,SEND_PATCH_LEVEL],[48000,7200,.25]);
  for(const caseId of cases) {
    const good=proof(caseId), {shift,frames}=originals[caseId];
    const bad=[null,undefined,'guide',{},JSON.stringify(good),draft(caseId),
      {...good,caseId:'constructor'},{...good,caseId:caseId==='guide'?'transfer':'guide'},
      {...good,revision:'r1'},{...good,placement:0},{...good,placement:shift+1},{...good,placement:shift-1},
      {...good,placement:String(shift)},{...good,permission:'audition-only'},{...good,permission:'unfiled'},
      {...good,bundle:'bed-only'},{...good,bundle:'take-only'},{...good,rate:44100},{...good,frames:frames-1},
      {...good,bed:[]},{...good,take:[]},{...good,take:Array(good.take.length)},
      {...good,bed:good.bed.map((event,i)=>i===0?{...event,midi:event.midi+1}:event)},
      {...good,take:good.take.map((event,i)=>i===0?{...event,at:event.at+1}:event)},
      {...good,take:good.take.map((event,i)=>i===0?{...event,length:event.length+1}:event)},
      {...good,take:[...good.take].reverse()}];
    for(const invalid of bad) {
      assert.equal(sendPatchPlan(invalid,'pre',1),null);
      assert.equal(inspectSendPatch(invalid,'post',.5),null);
      assert.equal(gradeSendPatch(invalid,'pre').complete,false);
      assert.equal(sendPatchReceipt(invalid,'post','native-audio'),null);
    }
    for(const route of [null,[],new String('pre'),'PRE','toString']) assert.equal(sendPatchPlan(good,route,1),null);
    for(const gain of [NaN,Infinity,0,null,'0.5',2]) assert.equal(sendPatchPlan(good,'pre',gain),null);
    assert.equal(sendPatchPlan(good,'pre',1,'wet+dry?'),null);
    const plan=sendPatchPlan(good,'pre',1);
    assert.deepEqual(plan.bedPlan,overdubPlan(caseId,draft(caseId),'bed'));
    assert.deepEqual(plan.takePlan,overdubPlan(caseId,draft(caseId),'take'));
    assert.throws(()=>{plan.takePlan.events[0].at=21;},TypeError);
    assert.throws(()=>{plan.wetCoefficient=.8;},TypeError);
    assert.throws(()=>renderSendPatchSamples({...plan}),/authored send patch/);
  }
});

test('both production requirements and immutable proof receipts distinguish the transfer solution and evidence modality',()=>{
  for(const caseId of cases) {
    const p=proof(caseId),expected=originals[caseId];
    const incomplete=gradeSendPatch(p,null);
    assert.deepEqual([incomplete.complete,incomplete.passed],[false,false]);
    for(const route of SEND_PATCH_ROUTES) {
      const grade=gradeSendPatch(p,route), pass=route===expected.route;
      assert.deepEqual([grade.complete,grade.passed],[true,pass]);
      assert.ok(grade.feedback.length>10);
      for(const method of ['native-audio','event-reading',null,'listened','constructor']) {
        const receipt=sendPatchReceipt(p,route,method);
        if (!pass || !['native-audio','event-reading'].includes(method)) assert.equal(receipt,null);
        else {
          assert.equal(receipt.modality,method);
          assert.deepEqual([receipt.caseId,receipt.revision,receipt.placement,receipt.route],[caseId,'r2',expected.shift,route]);
          assert.deepEqual([receipt.delayFrames,receipt.sendLevel,receipt.frames],[7200,.25,expected.frames]);
          assert.deepEqual(receipt.unity,inspectSendPatch(p,route,1));
          assert.deepEqual(receipt.half,inspectSendPatch(p,route,.5));
          assert.deepEqual([receipt.unity.dryCoefficient,receipt.half.dryCoefficient],[1,.5]);
          assert.deepEqual([receipt.unity.wetCoefficient,receipt.half.wetCoefficient],[.25,route==='pre'?.25:.125]);
          assert.deepEqual([receipt.half.takeEndFrame,receipt.half.returnEndFrame],[expected.takeEnd,expected.returnEnd]);
          assert.throws(()=>{receipt.half.wetCoefficient=27;},TypeError);
        }
      }
    }
  }
});

function oracleStem(rows,frames,harmonic) {
  const signal=new Float64Array(frames);
  for(const [start,length,midi] of rows) {
    const radians=(Math.PI/24000)*440*Math.pow(2,(midi-69)/12);
    for(let i=1;i<length;i++) {
      const a=i<96?i/96:i>length-240?(length-i)/240:1;
      const s=Math.sin(i*radians),c=Math.cos(i*radians);
      // Independent sine identities and branch order, no production PCM input.
      const waveform=harmonic ? .14*(1.33*s+.56*s*c-.44*s*s*s) : s/10;
      signal[start+i]+=a*waveform;
    }
  }
  return signal;
}

test('both gains and paths match an independent 48 kHz rendering of all 1,248,000 samples',()=>{
  let count=0,max=0;
  for(const caseId of cases) {
    const {frames,bed,take}=originals[caseId],p=proof(caseId);
    const b=oracleStem(bed,frames,false),t=oracleStem(take,frames,true);
    for(const route of SEND_PATCH_ROUTES) for(const gain of SEND_PATCH_GAINS) for(const mode of ['master','return']) {
      const output=renderSendPatchSamples(sendPatchPlan(p,route,gain,mode));
      assert.equal(output.length,frames);
      for(let n=0;n<frames;n++) {
        const dry=t[n]*gain,at=n-7200;
        const delayed=at<0?0:t[at] / 4;
        const echo=route==='pre'?delayed:delayed*gain;
        const expected=mode==='return'?echo:dry+echo+b[n];
        const delta=Math.abs(output[n]-expected);
        if(delta>max) max=delta;
        assert.ok(delta<6e-8,`${caseId}/${route}/${gain}/${mode}, n ${n}: ${delta}`);
        count++;
      }
    }
  }
  assert.equal(count,1248000);
  assert.ok(max>0 && max<6e-8);
});

test('unity is a PCM null, half affects only the appropriate wet path, and the full half-open echo survives',()=>{
  for(const caseId of cases) {
    const p=proof(caseId), {frames,take,takeEnd,returnEnd}=originals[caseId];
    const pcm=(route,gain,mode)=>renderSendPatchSamples(sendPatchPlan(p,route,gain,mode));
    const preHalf=pcm('pre',.5,'return'),postHalf=pcm('post',.5,'return');
    const preHalfMaster=pcm('pre',.5,'master'),postHalfMaster=pcm('post',.5,'master');
    const dryTake=renderOverdubSamples(overdubPlan(caseId,draft(caseId),'take'));
    const bed=renderOverdubSamples(overdubPlan(caseId,draft(caseId),'bed'));
    assert.deepEqual(pcm('pre',1,'master'),pcm('post',1,'master'));
    assert.deepEqual(pcm('pre',1,'return'),pcm('post',1,'return'));
    assert.deepEqual(preHalf,pcm('pre',1,'return'));
    const first=take[0][0]+7200;
    let firstDifferent=-1,lastDifferent=-1,distinct=0,tailDifferent=0,peak=0;
    for(let i=0;i<frames;i++) {
      assert.ok(preHalf[i]===2*postHalf[i]);
      if (i<first || i>=returnEnd) assert.equal(preHalf[i],0);
      const dry=bed[i]+.5*dryTake[i];
      assert.ok(preHalfMaster[i]===Math.fround(dry+preHalf[i]));
      assert.ok(postHalfMaster[i]===Math.fround(dry+postHalf[i]));
      const delta=Math.abs(preHalfMaster[i]-postHalfMaster[i]);
      if (delta>peak) peak=delta;
      if (delta>1e-7) distinct++;
      if (delta!==0) {
        if(firstDifferent<0)firstDifferent=i;
        lastDifferent=i;
        if(i>=takeEnd)tailDifferent++;
      }
    }
    assert.equal(preHalf[first],0,'first authored frame rises from zero');
    assert.notEqual(preHalf[first+1],0);
    assert.notEqual(preHalf[returnEnd-1],0);
    assert.equal(firstDifferent,first+1);
    assert.equal(lastDifferent,returnEnd-1);
    assert.equal(tailDifferent,7200);
    assert.ok(distinct>29000 && peak>.019 && peak<.020);
  }
});

function harness(fail) {
  let channel,handler;
  const calls=[];
  const source={
    connect(dest){calls.push(['connect',dest]);},disconnect(){calls.push(['disconnect']);},
    addEventListener(name,cb){assert.equal(name,'ended');handler=cb;calls.push(['add']);},
    removeEventListener(name,cb){assert.equal(name,'ended');assert.equal(cb,handler);handler=null;calls.push(['remove']);},
    start(...args){calls.push(['start',...args]);if(fail)throw new Error('native failure');},
    stop(...args){calls.push(['stop',...args]);},
  };
  const ctx={currentTime:.075,destination:{output:'native'},createBuffer(channels,frames,hz){
    calls.push(['buffer',channels,frames,hz]);channel=new Float32Array(frames);
    return {getChannelData(i){assert.equal(i,0);return channel;}};
  },createBufferSource(){calls.push(['source']);return source;}};
  return {ctx,calls,channel:()=>channel,handler:()=>handler};
}

test('native and offline paths use one exact frame-count source, one start argument and no unnecessary listener',()=>{
  const audio=harness(),plan=sendPatchPlan(proof('transfer'),'pre',.5,'return');
  const destination={output:'custom'};
  const life=playSendPatch(audio.ctx,plan,{at:.25,destination});
  assert.deepEqual(audio.calls,[['buffer',1,84000,48000],['source'],['connect',destination],['start',.25]]);
  assert.deepEqual(audio.channel(),renderSendPatchSamples(plan));
  life.stop();life.stop();
  assert.deepEqual(audio.calls.slice(-2),[['stop'],['disconnect']]);
  for(const at of [-1,NaN,Infinity,'0.1']) assert.throws(()=>playSendPatch(audio.ctx,plan,{at}),/audio clock/);
});

test('scripted ended is inert, natural ended counts once, and cancel or native start failure cannot mark a play',()=>{
  const plan=sendPatchPlan(proof('guide'),'post',1),cancelled=harness();
  let completed=0;
  const onEnded=()=>completed++;
  const life=playSendPatch(cancelled.ctx,plan,{onEnded});
  const old=cancelled.handler();
  old({isTrusted:false});
  assert.equal(cancelled.handler(),old);
  assert.equal(completed,0);
  life.stop();life.stop();old({isTrusted:true});
  assert.equal(completed,0);
  assert.deepEqual(cancelled.calls.slice(-3),[['stop'],['remove'],['disconnect']]);
  const native=harness();
  const already=playSendPatch(native.ctx,plan,{onEnded}),ended=native.handler();
  ended({isTrusted:false});ended({isTrusted:true});ended({isTrusted:true});already.stop();
  assert.equal(completed,1);
  assert.deepEqual(native.calls.slice(-3),[['start',.075],['remove'],['disconnect']]);
  const failed=harness(true);
  assert.throws(()=>playSendPatch(failed.ctx,plan,{onEnded}),/native failure/);
  assert.deepEqual(failed.calls.slice(-3),[['start',.075],['remove'],['disconnect']]);
  assert.equal(completed,1);
});
