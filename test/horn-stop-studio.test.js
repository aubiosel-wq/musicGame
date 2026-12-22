import test from 'node:test';
import assert from 'node:assert/strict';
import {AXES,CASES,getCase,emptyDraft,grade,makePlan,makeReferencePlan,renderPcm} from '../src/horn-stop-studio-model.js';

// Independent frozen reference for the bounded nominal-pitch cases.
const fixtures={
 guide:{targetHand:'full',targetFinger:'lower',written:67,concert:60,
  reference:[80,720],instrument:[1000,1640],duration:1760},
 transfer:{targetHand:'half',targetFinger:'higher',written:72,concert:65,
  reference:[80,800],instrument:[1120,1840],duration:1960},
};
const hand=[['open',0],['half',-1],['full',1]],
 finger=[['lower',-1],['written',0],['higher',1]],prediction=['below','match','above'];
const draft=(hand,finger,prediction='match')=>({hand,finger,prediction});
const checked=(id,hand,finger,prediction)=>makePlan(id,draft(hand,finger,prediction));
const relation=n=>n<0?'below':n>0?'above':'match';
const midiHz=m=>440*2**((m-69)/12);

test('F-horn written notes and concert references are distinct by a descending perfect fifth',()=>{
 assert.deepEqual(AXES,['hand','finger','prediction']);
 assert.deepEqual(CASES.map(c=>c.id),['guide','transfer']);
 for(const [id,f] of Object.entries(fixtures)){
  const c=getCase(id);
  assert.equal(c.written.midi,f.written);assert.equal(c.concert.midi,f.concert);
  assert.equal(c.written.midi-c.concert.midi,7);
  assert.equal(Object.hasOwn(c,'requiredHand'),false);
  assert.deepEqual(c.choices.hand.map(x=>x.id),hand.map(x=>x[0]));
  assert.deepEqual(c.choices.finger.map(x=>x.id),finger.map(x=>x[0]));
  assert.deepEqual(c.choices.prediction.map(x=>x.id),prediction);
 }
 assert.deepEqual([getCase('guide').written.note,getCase('guide').concert.note,
  getCase('transfer').written.note,getCase('transfer').concert.note],['G4','C4','C5','F4']);
});

test('each of 54 possible drafts is independently classified; exactly one per case passes',()=>{
 let count=0;
 for(const [id,f] of Object.entries(fixtures)){
  const matches=[];
  for(const [h,ho] of hand)for(const [g,fo] of finger)for(const p of prediction){
   const d=draft(h,g,p),delta=ho+fo,report=grade(id,d),plan=makePlan(id,d);
   const axes={hand:h===f.targetHand,finger:delta===0,prediction:p===relation(delta)};
   assert.equal(report.ready,true);assert.deepEqual(report.axes,axes);
   assert.equal(plan.output.midi,f.concert+delta);
   assert.equal(plan.output.relation,relation(delta));
   assert.equal(plan.fingered.midi,f.written+fo);
   assert.equal(plan.handOffset,ho);
   if(report.passed)matches.push(d);
   count++;
  }
  assert.deepEqual(matches,[draft(f.targetHand,f.targetFinger)]);
 }
 assert.equal(count,54);
});

test('on-pitch wrong color, out-of-tune right color, and incorrect pitch judgment are three different foils',()=>{
 for(const [id,f] of Object.entries(fixtures)){
  assert.deepEqual(grade(id,draft('open','written')).axes,{hand:false,finger:true,prediction:true});
  const bad=f.targetFinger==='lower'?'higher':'lower',p=f.targetHand==='full'?'above':'below';
  const rule=grade(id,draft(f.targetHand,bad,p));
  assert.deepEqual(rule.axes,{hand:true,finger:false,prediction:true});
  assert.deepEqual(grade(id,draft(f.targetHand,f.targetFinger,p)).axes,{hand:true,finger:true,prediction:false});
 }
});

test('the two opposite corrections return nominal unison; using the previous direction misses by two semitones',()=>{
 const guide=checked('guide','full','lower'),transfer=checked('transfer','half','higher');
 assert.deepEqual([guide.fingered,guide.output,guide.handOffset],
  [{midi:66,note:'F♯4'},{midi:60,note:'C4',relation:'match'},1]);
 assert.deepEqual([transfer.fingered,transfer.output,transfer.handOffset],
  [{midi:73,note:'D♭5'},{midi:65,note:'F4',relation:'match'},-1]);
 assert.deepEqual(checked('guide','full','higher').output,{midi:62,note:'D4',relation:'above'});
 assert.deepEqual(checked('transfer','half','lower').output,{midi:63,note:'E♭4',relation:'below'});
});

test('reference is available when blank, comparison needs a complete physical draft, scoring waits for a pitch judgment',()=>{
 const d=emptyDraft();
 assert.deepEqual(d,{hand:null,finger:null,prediction:null});
 assert.equal(makePlan('guide',d),null);
 assert.equal(makePlan('transfer',draft('half','higher','bad')),null);
 assert.equal(grade('guide',d).ready,false);
 const partial=draft('full','lower',null);
 assert.ok(makePlan('guide',partial));assert.equal(grade('guide',partial).ready,false);
 const ref=makeReferencePlan('guide');
 assert.equal(ref.output,null);assert.equal(ref.fingered,null);assert.equal(ref.events.length,1);
 assert.equal(ref.events[0].midi,60);
 assert.equal(makeReferencePlan('made-up'),null);
 assert.throws(()=>renderPcm({...ref,durationMs:320}),TypeError);
 const spoof={toString(){throw Error('must not coerce tokens');}};
 assert.equal(makePlan('guide',draft(spoof,'lower')),null);
 assert.equal(makePlan('guide',Object.assign({...partial},{injected:true})),null);
});

test('authored PCM honors independent guard, reference, comparison and tail frames',()=>{
 const rate=48000,srms=(samples,start,end)=>Math.sqrt(samples.slice(start,end).reduce((p,x)=>p+x*x,0)/(end-start));
 for(const [id,f] of Object.entries(fixtures)){
  const plan=checked(id,f.targetHand,f.targetFinger),ref=makeReferencePlan(id);
  assert.equal(plan.durationMs,f.duration);
  assert.deepEqual(plan.events.map(e=>[e.role,e.startMs,e.endMs]),[
   ['reference',...f.reference],['instrument',...f.instrument]]);
  const both=renderPcm(plan),a=renderPcm(plan,rate,'reference'),b=renderPcm(plan,rate,'instrument');
  assert.equal(both.length,f.duration*48);
  assert.deepEqual(a,renderPcm(ref));
  const intervals=[f.reference,f.instrument].map(bounds=>bounds.map(x=>x*48));
  for(let i=0;i<both.length;i++){
   const first=intervals[0][0]<=i&&i<intervals[0][1],second=intervals[1][0]<=i&&i<intervals[1][1];
   assert.ok(Number.isFinite(both[i]));
   if(!first)assert.equal(a[i],0);
   if(!second)assert.equal(b[i],0);
   assert.equal(both[i],a[i]+b[i]);
  }
  for(const [start,end] of intervals){
   assert.equal(both[start],0);assert.equal(both[end-1],0);
   assert.ok(srms(both,start+4800,end-4800)>.08);
  }
 }
});

function frequencyProjection(x, rate, fromMs, toMs, hz){
 const from=Math.round(fromMs*rate/1000),to=Math.round(toMs*rate/1000),L=to-from;
 let real=0,imag=0;
 for(let i=0;i<L;i++){
  const theta=2*Math.PI*hz*i/rate,w=(1-Math.cos(2*Math.PI*i/(L-1)))/2;
  real+=w*x[from+i]*Math.cos(theta);imag-=w*x[from+i]*Math.sin(theta);
 }
 return Math.hypot(real,imag);
}
test('same MIDI unison has distinct synthetic harmonics; uncorrected full-stopping shifts the actual fundamental',()=>{
 const rate=48000,id='guide',from=1100,to=1530,base=midiHz(60);
 const note=(h,f)=>renderPcm(checked(id,h,f));
 const ratio=xs=>frequencyProjection(xs,rate,from,to,2*base)/frequencyProjection(xs,rate,from,to,base);
 const open=note('open','written'),half=note('half','higher'),full=note('full','lower');
 for(const [xs,expected] of [[open,.38],[half,.18],[full,.62]])assert.ok(Math.abs(ratio(xs)-expected)<.002);
 assert.deepEqual(open.slice(0,48000),half.slice(0,48000));
 assert.deepEqual(half.slice(0,48000),full.slice(0,48000));
 assert.notDeepEqual(open.slice(48000,51000),full.slice(48000,51000));
 const uncorrected=note('full','written');
 assert.ok(frequencyProjection(uncorrected,rate,from,to,midiHz(61))>
   10*frequencyProjection(uncorrected,rate,from,to,base));
 assert.deepEqual(full,renderPcm(checked(id,'full','lower','above')));
});

test('audio plans and receipts are immutable and unsupported rates or mismatched note metadata are rejected',()=>{
 const d=draft('full','lower'),plan=makePlan('guide',d),receipt=grade('guide',d);
 d.finger='higher';
 assert.equal(plan.output.midi,60);assert.equal(receipt.passed,true);
 for(const object of [AXES,CASES,CASES[0].choices.hand[0],plan,plan.output,plan.events[0],receipt,receipt.axes])
  assert.ok(Object.isFrozen(object));
 for(const rate of [8000,22050,44100,48000,96000,192000])
  assert.equal(renderPcm(plan,rate).length,Math.round(1.760*rate));
 for(const rate of [7999,44100.1,192001])assert.throws(()=>renderPcm(plan,rate),RangeError);
 assert.throws(()=>renderPcm(plan,48000,'neither'),RangeError);
 const forged={...plan,events:[plan.events[0],{...plan.events[1],note:'C♯4'}]};
 assert.throws(()=>renderPcm(forged),TypeError);
});
