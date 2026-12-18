import test from'node:test';import assert from'node:assert/strict';
import{RATE,GAP,CASES,FACTORS,clipSpec,renderClip,measureClip,actualDifferences,classify,orderedPair,orderedPreview,designAudit,freshDesign}from'../src/listening-experiment-model.js';
const measure=(c,f=[])=>orderedPair(c,f).map(measureClip);
const bank={guide:['confounded','absent','isolated'],transfer:['isolated','confounded','absent']};
const near=(a,b,t=1e-6)=>assert.ok(Math.abs(a-b)<t,a+' != '+b);
test('guide moves middle onsets only while matching pitch, envelope, spectrum, sample length and digital signal level',()=>{
 const c=CASES.guide,[a,b]=measure(c,['spacing']),diff=actualDifferences(a,b);
 assert.deepEqual(Object.keys(diff).filter(k=>diff[k]),['spacing']);
 near(a.events[0].onset,b.events[0].onset);near(a.events[3].onset,b.events[3].onset);
 near(a.seconds,b.seconds);near(a.rms,b.rms,1e-6);near(a.activeRms,b.activeRms,1e-6);
 assert.ok(Math.abs(a.events[1].onset-b.events[1].onset)>.15);assert.ok(a.peak<.14&&b.peak<.14);
});
test('independent held-out changes pitch order but not pitch collection, onset spacing or monitored control factors',()=>{
 const c=CASES.transfer,[a,b]=measure(c,['pitch']),diff=actualDifferences(a,b);
 assert.deepEqual(Object.keys(diff).filter(k=>diff[k]),['pitch']);
 near(a.events[1].hz,b.events[2].hz,.01);near(a.events[2].hz,b.events[1].hz,.01);
 near(a.rms,b.rms);near(a.seconds,b.seconds);
 const wrong=actualDifferences(...measure(c,['spacing']));assert.equal(classify(wrong,c.target),'absent');
});
test('levels, sample lengths, whole phrase delay and pitch collection are separable from the requested cue',()=>{
 const c=CASES.guide;const level=actualDifferences(...measure(c,['spacing','level']));
 assert.ok(level.level&&level.spacing&&!level.length);assert.equal(classify(level,c.target),'confounded');
 const length=actualDifferences(...measure(c,['length']));assert.ok(length.length&&!length.level);
 const s=clipSpec(c),a=measureClip(renderClip(s));
 const shifted=actualDifferences(a,measureClip(renderClip({...s,onsets:s.onsets.map(t=>t+.04)})));
 assert.ok(shifted.delay&&!shifted.spacing);
 const transposed=actualDifferences(a,measureClip(renderClip({...s,pitches:s.pitches.map(p=>p+3)})));
 assert.ok(transposed.pitchSet&&transposed.pitch);assert.equal(classify(transposed,'pitch'),'confounded');
});
test('analysis detects unexpected audio corruption from the PCM instead of relying on switched labels',()=>{
 const c=CASES.transfer,[a,b]=orderedPair(c,['pitch']);assert.equal(a.rate,RATE);
 const amplified={...b,samples:b.samples.map(x=>x*1.5)};
 const bad=actualDifferences(measureClip(a),measureClip(amplified));
 assert.ok(bad.level&&bad.pitch);assert.equal(classify(bad,c.target),'confounded');
 const cut={...b,samples:b.samples.slice()};cut.samples.fill(0,Math.floor(RATE*1.32),Math.ceil(RATE*1.67));
 const incomplete=actualDifferences(measureClip(a),measureClip(cut));assert.equal(incomplete.eventCount,true);
});
test('all six 2/2 allocations pass, but 3/1, unassigned, and old target on the new prompt fail independently',()=>{
 for(const [k,c]of Object.entries(CASES)){
  let n=0;for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
   const d={flags:[c.target],order:Array.from({length:4},(_,k)=>k===i||k===j?'AB':'BA'),labels:bank[k]};assert.equal(designAudit(c,d).pass,true);n++;
  }assert.equal(n,6);
  const d={flags:[c.target],order:['AB','AB','AB','BA'],labels:bank[k]},bad=designAudit(c,d);
  assert.ok(bad.stimulus&&!bad.balance&&!bad.pass);assert.equal(designAudit(c,freshDesign()).pass,false);
 }
 const bad=designAudit(CASES.transfer,{flags:['spacing'],order:['AB','AB','BA','BA'],labels:bank.transfer});assert.ok(bad.balance&&!bad.stimulus&&!bad.pass);
});
test('archival bank changes condition combinations and rejects missing-target or mixed classifications',()=>{
 for(const [k,c]of Object.entries(CASES)){
  const labels=c.bank.map(row=>classify(actualDifferences(...measure(c,row.patch)),c.target));assert.deepEqual(labels,bank[k]);
  const d={flags:[c.target],order:['AB','BA','AB','BA'],labels:[...labels]};d.labels[1]=d.labels[1]==='isolated'?'confounded':'isolated';
  const bad=designAudit(c,d);assert.deepEqual(bad.archival,[true,false,true]);assert.ok(bad.balance&&bad.stimulus&&!bad.pass);
 }
});
test('A/B buffer previews swap actual PCM and preserve the gap after the first actual file length',()=>{
 const pair=orderedPair(CASES.transfer,['pitch','length']);
 const a=orderedPreview(pair,'AB'),b=orderedPreview(pair,'BA');
 assert.deepEqual(a.map(e=>e.letter),['A','B']);assert.equal(a[0].clip.samples,pair[0].samples);assert.equal(b[0].clip.samples,pair[1].samples);
 near(a[1].at,pair[0].samples.length/RATE+GAP);near(b[1].at,pair[1].samples.length/RATE+GAP);
 assert.notEqual(a[1].at,b[1].at);assert.throws(()=>orderedPreview(pair,'AA'),RangeError);
 assert.deepEqual(FACTORS,['spacing','pitch','timbre','level','length']);
});
