import test from 'node:test';
import assert from 'node:assert/strict';
import { AXES, CASES, RATE, CUE_FRAMES, getCase, emptyDraft, grade, makePlan,
 makeReferencePlan, makeDryCuePlan, overlapFrames, placementEvidence, renderPcm } from '../src/bunraku-cue-evidence-model.js';

const solution={
 guide:{role:'before-narration',placement:'a',provenance:'documented-role'},
 transfer:{role:'carry-story',placement:'b',provenance:'role-only'},
};
const literal={
 guide:{length:124800,narrators:[['opening',52800,67200,223]],cues:[[24000,43200],[72000,91200]]},
 transfer:{length:153600,narrators:[['previous',28800,55680,186],['next',124800,144000,264]],
  cues:[[48000,67200],[105600,124800]]},
};
const flip=id=>id==='a'?'b':'a';
const frames=(x)=>[x.startFrame,x.endFrame];
const cut=(startFrame,endFrame)=>({startFrame,endFrame});
const bytes=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength);
const exact=(x,y)=>assert.ok(bytes(x).equals(bytes(y)),'expected bitwise sample identity');
const quiet=x=>assert.ok(x.every(t=>t===0),'expected no signal');
const loud=x=>assert.ok(x.some(t=>Math.abs(t)>.05),'expected nontrivial signal');

test('two cases expose authored marker spans and equal-width cue choices but no grade truth',()=>{
 assert.deepEqual(AXES,['role','placement','provenance']);
 assert.equal(RATE,48000);assert.equal(CUE_FRAMES,19200);
 assert.deepEqual(CASES.map(c=>c.id),['guide','transfer']);
 for(const c of CASES){
  const k=literal[c.id];
  assert.equal(c.durationFrames,k.length);
  assert.deepEqual(c.narratorWindows.map(w=>[w.id,...frames(w)]),k.narrators.map(row=>row.slice(0,3)));
  assert.deepEqual(c.cueWindows.map(frames),k.cues);
  assert.ok(c.cueWindows.every(w=>w.endFrame-w.startFrame===CUE_FRAMES));
  assert.ok(Object.isFrozen(c)&&Object.isFrozen(c.choices.placement[0]));
  assert.equal(Object.hasOwn(c,'claim'),false);
  assert.equal(Object.hasOwn(c,'correct'),false);
 }
 assert.equal(getCase('guide').characterFrame,110400);
 assert.equal(getCase('transfer').characterFrame,null);
 assert.equal(getCase('transfer').previousStaleEndFrame,46080);
 assert.notDeepEqual(CASES[0].choices.placement.map(w=>w.id),CASES[1].choices.placement.map(w=>w.id));
 assert.equal(getCase('missing'),null);
});

test('all 36 offered configurations give exactly one independent three-axis pass per case',()=>{
 const inspected=[];
 for(const c of CASES){
  const passes=[];
  for(const role of c.choices.role)for(const placement of c.choices.placement)
    for(const provenance of c.choices.provenance){
     const draft={role:role.id,placement:placement.id,provenance:provenance.id};
     const result=grade(c.id,draft);
     const expected=Object.fromEntries(AXES.map(axis=>[axis,draft[axis]===solution[c.id][axis]]));
     assert.ok(result.ready);
     assert.deepEqual(result.axes,expected);
     assert.equal(result.passed,Object.values(expected).every(Boolean));
     assert.deepEqual(Object.keys(result.feedback),AXES);
     if(result.passed)passes.push(draft);
     inspected.push([c.id,draft]);
    }
  assert.deepEqual(passes,[solution[c.id]]);
 }
 assert.equal(inspected.length,36);
 assert.match(grade('guide',solution.guide).feedback.role,/ソナエ/);
 assert.match(grade('transfer',solution.transfer).feedback.provenance,/愁ワリ三重.*旁注.*オクリ/);
 assert.match(grade('transfer',{...solution.transfer,provenance:'recording-identified'}).feedback.provenance,/不能用旁注/);
 for(const invalid of [emptyDraft(),{...solution.guide,other:true},{...solution.guide,placement:'stale'},
   Object.create(solution.guide),null,[]]){
  assert.equal(grade('guide',invalid).ready,false);
  assert.equal(makePlan('guide',invalid),null);
 }
 assert.equal(grade('missing',solution.guide).ready,false);
});

test('character entrance is not the narration boundary; a quiet late placement can still be wrong',()=>{
 const a=placementEvidence('guide',24000,43200),b=placementEvidence('guide',72000,91200);
 assert.deepEqual(a,{fits:true,overlap:[{id:'opening',frames:0}],
  beforeFirstNarration:true,beforeCharacter:true,fitsStaleGap:null});
 assert.equal(b.fits,false);
 assert.equal(b.beforeFirstNarration,false);
 assert.equal(b.beforeCharacter,true);
 assert.deepEqual(b.overlap,[{id:'opening',frames:0}]);
 assert.equal(overlapFrames(cut(43200,52800),cut(52800,67200)),0);
});

test('stale transfer cue overlaps 7,680 frames; exact adjacency passes but one-frame overrun fails',()=>{
 const stale=placementEvidence('transfer',48000,67200),exactCue=placementEvidence('transfer',105600,124800);
 assert.equal(stale.fitsStaleGap,true);
 assert.equal(stale.fits,false);
 assert.deepEqual(stale.overlap,[{id:'previous',frames:7680},{id:'next',frames:0}]);
 assert.equal(exactCue.fits,true);
 assert.deepEqual(exactCue.overlap,[{id:'previous',frames:0},{id:'next',frames:0}]);
 const one=placementEvidence('transfer',105601,124801);
 assert.equal(one.fits,false);
 assert.deepEqual(one.overlap,[{id:'previous',frames:0},{id:'next',frames:1}]);
 assert.equal(placementEvidence('transfer',105600,124799),null);
 assert.equal(placementEvidence('transfer',-1,CUE_FRAMES-1),null);
 assert.equal(placementEvidence('guide',null,19200),null);
});

test('complete plan moves only the selected cue and keeps the separate narration rails constant',()=>{
 for(const c of CASES){
  const reference=makeReferencePlan(c.id);
  assert.equal(reference.placement,null);
  assert.equal(reference.durationFrames,literal[c.id].length);
  assert.deepEqual(reference.events.map(e=>[e.id,...frames(e),e.frequency]),literal[c.id].narrators);
  assert.ok(reference.events.every(e=>e.track==='narrator'));
  for(const placement of ['a','b']){
   const p=makePlan(c.id,{...solution[c.id],placement});
   const cue=p.events.find(e=>e.track==='cue');
   assert.deepEqual(frames(cue),literal[c.id].cues[placement==='a'?0:1]);
   assert.deepEqual(p.events.filter(e=>e.track==='narrator'),reference.events);
   assert.ok(Object.isFrozen(p.events)&&Object.isFrozen(cue.partials[0]));
  }
 }
 assert.equal(makeReferencePlan('missing'),null);
});

test('changing only the evidence or role does not change the actual sound',()=>{
 for(const c of CASES){
  const intended=solution[c.id],base=renderPcm(makePlan(c.id,intended));
  exact(base,renderPcm(makePlan(c.id,{...intended,provenance:'recording-identified'})));
  exact(base,renderPcm(makePlan(c.id,{...intended,role:'before-character'})));
  assert.ok(!bytes(base).equals(bytes(renderPcm(makePlan(c.id,{...intended,placement:flip(intended.placement)})))));
 }
});

test('every location contains the exact same dry waveform and does not reshape narrator markers',()=>{
 const dry=renderPcm(makeDryCuePlan(),RATE,'cue');
 assert.equal(dry.length,CUE_FRAMES);loud(dry);
 exact(dry,renderPcm(makeDryCuePlan()));
 quiet(renderPcm(makeDryCuePlan(),RATE,'narrator'));
 for(const c of CASES){
  const r=makeReferencePlan(c.id);
  const narration=renderPcm(r,RATE,'narrator');
  quiet(renderPcm(r,RATE,'cue'));
  exact(narration,renderPcm(r));
  for(const placement of ['a','b']){
   const ap=makePlan(c.id,{...solution[c.id],placement});
   const nar=renderPcm(ap,RATE,'narrator'),cue=renderPcm(ap,RATE,'cue'),mix=renderPcm(ap);
   const w=c.cueWindows.find(w=>w.id===placement);
   exact(narration,nar);
   exact(dry,cue.subarray(w.startFrame,w.endFrame));
   quiet(cue.subarray(0,w.startFrame));quiet(cue.subarray(w.endFrame));
   for(let i=0;i<mix.length;i++)assert.ok(Math.abs(mix[i]-(cue[i]+nar[i]))<4e-8);
  }
 }
});

test('an independent waveform oracle verifies emitted timing, oscillators and interval silence',()=>{
 const f=(offset,length,hz,amp,attack,release,weights)=>{
  const unit=2*Math.PI*hz*offset/RATE;
  return weights.reduce((sum,[k,weight])=>sum+Math.sin(unit*k)*weight,0)*
   Math.min(1,offset/attack,(length-offset-1)/release)*amp;
 };
 for(const c of CASES){
  const k=literal[c.id];
  for(let i=0;i<2;i++){
   const placement=['a','b'][i],draft={...solution[c.id],placement};
   const [a,b]=k.cues[i],audio=renderPcm(makePlan(c.id,draft));
   assert.equal(audio.length,k.length);
   let maxError=0,peak=0;
   for(let n=0;n<k.length;n++){
    let expected=0;
    for(const [,start,end,hz] of k.narrators)
     if(n>=start&&n<end)expected+=f(n-start,end-start,hz,.075,960,1440,[[1,1],[1.33,.22]]);
    if(n>=a&&n<b)expected+=f(n-a,b-a,410,.12,240,19200,[[1,1],[1.58,.31],[2.46,.16]]);
    maxError=Math.max(maxError,Math.abs(audio[n]-expected));peak=Math.max(peak,Math.abs(audio[n]));
   }
   assert.ok(maxError<3.5e-8&&peak>.08&&peak<.3,JSON.stringify({maxError,peak}));
  }
 }
});

test('other sample rates preserve windows and invalid audio inputs fail closed',()=>{
 for(const c of CASES){
  const plan=makePlan(c.id,solution[c.id]),sound=renderPcm(plan,44100,'cue');
  const w=c.cueWindows.find(w=>w.id===solution[c.id].placement);
  const at=n=>Math.round(n*44100/RATE);
  assert.equal(sound.length,at(c.durationFrames));
  quiet(sound.subarray(0,at(w.startFrame)));quiet(sound.subarray(at(w.endFrame)));
  loud(sound.subarray(at(w.startFrame),at(w.endFrame)));
 }
 assert.throws(()=>renderPcm(makeDryCuePlan(),47999.5),RangeError);
 assert.throws(()=>renderPcm(makeDryCuePlan(),48000,'speech'),RangeError);
 assert.throws(()=>renderPcm({id:'guide',durationFrames:124800,events:[]}),TypeError);
 assert.equal(renderPcm(null).length,0);
});
