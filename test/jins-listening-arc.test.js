import test from 'node:test';
import assert from 'node:assert/strict';
import {ROUNDS,FAMILIES,AXIS_HZ,STEP,SLOTS,TUNING_START_CENTS,CENT_TOLERANCE,blindMeta,emptyDraft,grade,frequency,referencePlan,draftPlan,notationEvidence} from '../src/jins-listening-arc-model.js';

const first=ROUNDS.transferRast,second=ROUNDS.transferBayati;
const known=Object.values(ROUNDS);
const near=(actual,expected,tolerance=1e-10)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} vs ${expected}`);
const notesOf=p=>p.events.filter(n=>n.kind==='tone');
const solve=(round,neutralAt=round.evidenceNeutralTicks[0])=>({family:round.family,neutralAt,neutralCents:round.neutralCents,returnAt:round.returnTick,centerCents:round.centerCents});
const triples=x=>x.events.map(({at,length,cents})=>[at,length,cents]);
const approved={
 'guide-rast':[[0,2,0],[2,1,356],[3,1,204],[4,1,356],[5,1,498],[6,2,702],[8,1,498],[9,1,204],[10,2,0]],
 'guide-bayati':[[0,2,204],[2,1,498],[3,1,330],[4,2,702],[6,1,498],[7,1,330],[8,2,204]],
 'transfer-rast':[[0,1,498],[1,1,702],[2,1,498],[3,1,356],[4,1,204],[5,2,0],[8,1,204],[9,1,498],[10,1,702]],
 'transfer-bayati':[[0,1,498],[1,1,330],[2,1,0],[3,1,204],[4,1,498],[5,1,330],[6,2,204],[9,1,498],[10,1,702]],
};

test('the four original author fixtures, centers, surrounding note, and unequal local tuners are exact',()=>{
 assert.deepEqual(FAMILIES.rast.cents,[0,204,356,498,702]);
 assert.deepEqual(FAMILIES.bayati.cents,[204,330,498,702]);
 assert.deepEqual(FAMILIES.bayati.cents.map(x=>x-204),[0,126,294,498]);
 assert.equal(FAMILIES.rast.neutralCents-FAMILIES.bayati.neutralCents,26);
 assert.equal(FAMILIES.rast.ghammazCents,FAMILIES.bayati.ghammazCents);
 assert.deepEqual(Object.fromEntries(known.map(r=>[r.id,triples(r)])),approved);
 for(const round of known){
  assert.equal(round.events.find(e=>e.role==='return').at,round.returnTick);
  assert.equal(round.events.find(e=>e.role==='return').cents,round.centerCents);
  assert.deepEqual(round.events.filter(e=>e.role==='neutral').map(e=>e.at),round.evidenceNeutralTicks);
  assert.ok(Object.isFrozen(round.events)&&Object.isFrozen(round.events[0]));
 }
 assert.deepEqual(second.events.find(n=>n.role==='surrounding'),{at:2,length:1,cents:0,role:'surrounding'});
});

test('both withheld melodies share all public metadata, octave choices, outer notes and total activity',()=>{
 const expected={slots:12,step:.42,seconds:5.04};
 for(const round of known)assert.deepEqual(blindMeta(round),expected);
 assert.ok(Object.isFrozen(blindMeta()));
 assert.deepEqual(Object.keys(blindMeta()).sort(),['seconds','slots','step']);
 assert.deepEqual(first.axes,['F3','F4']);assert.deepEqual(second.axes,first.axes);
 for(const r of [first,second]){assert.equal(r.events.length,9);assert.equal(r.events.reduce((q,n)=>q+n.length,0),10);}
 assert.deepEqual(triples(first).at(0),triples(second).at(0));
 assert.deepEqual(triples(first).at(-1),triples(second).at(-1));
 assert.notDeepEqual(triples(first).slice(1,-1),triples(second).slice(1,-1));
});

test('each declared example has multiple valid local offsets; Bayati accepts either performed neutral evidence event',()=>{
 assert.equal(TUNING_START_CENTS,343);assert.equal(CENT_TOLERANCE,4);
 for(const r of known){
  for(const t of r.evidenceNeutralTicks){
   for(let delta=-6;delta<=6;delta++){
    const x=grade(r,{...solve(r,t),neutralCents:r.neutralCents+delta});
    assert.equal(x.pass,Math.abs(delta)<=4);
    assert.deepEqual(x.issues,Math.abs(delta)<=4?[]:['tuning']);
   }
  }
 }
 assert.ok(grade(second,solve(second,1)).pass);
 assert.ok(grade(second,solve(second,5)).pass);
 assert.deepEqual(grade(second,solve(second,2)).issues,['neutralTime']);
});

test('intonation, played evidence location, cadence time, center, and name cannot compensate for each other',()=>{
 for(const r of [first,second]){
  const d=solve(r),other=r.family==='rast'?'bayati':'rast';
  const claims={family:other,neutralAt:0,neutralCents:FAMILIES[other].neutralCents,returnAt:10,centerCents:702};
  for(const [field,value] of Object.entries(claims)){
   const expected={family:'family',neutralAt:'neutralTime',neutralCents:'tuning',returnAt:'returnTime',centerCents:'centerPitch'}[field];
   const b=grade(r,{...d,[field]:value});assert.equal(b.pass,false);assert.deepEqual(b.issues,[expected]);
   assert.equal(Object.values(b.checks).filter(Boolean).length,4);
  }
  assert.deepEqual(grade(r,{...d,neutralCents:350}).issues,['tuning']); // equal-grid comparison, not a style judgement
  assert.deepEqual(grade(r,{...d,family:other}),{pass:false,checks:{family:false,neutralTime:true,tuning:true,returnTime:true,centerPitch:true},issues:['family']});
 }
 assert.deepEqual(grade(second,{...solve(second),centerCents:0}).issues,['centerPitch']); // lowest F is only a passing note
});

test('swapping the pre-return and held notes keeps note set/rhythm but gives the wrong arrival in both transfers',()=>{
 for(const r of [first,second]){
  const source=triples(r);
  const foil=source.map(([at,length,cents])=>[at,length,
   at===r.returnTick?source.find(n=>n[0]===r.returnTick-1)[2]:at===r.returnTick-1?r.centerCents:cents]);
  assert.deepEqual(source.map(n=>n.slice(0,2)),foil.map(n=>n.slice(0,2)));
  assert.deepEqual(source.map(n=>n[2]).sort((a,b)=>a-b),foil.map(n=>n[2]).sort((a,b)=>a-b));
  assert.deepEqual(grade(r,{...solve(r),centerCents:foil.find(n=>n[0]===r.returnTick)[2]}).issues,['centerPitch']);
  assert.deepEqual(grade(r,{...solve(r),returnAt:r.returnTick-1}).issues,['returnTime']);
 }
});

test('reference plans use the exact origin-relative Hz onsets/durations and both octaves without EDO locking',()=>{
 for(const r of known)for(const a of r.axes){
  const plan=referencePlan(r,a);assert.equal(plan.seconds,5.04);assert.equal(plan.offset,0);assert.equal(plan.step,.42);
  assert.equal(plan.axisHz,AXIS_HZ[a]);assert.equal(plan.events.length,r.events.length);
  for(const [i,event] of plan.events.entries()){
   const [at,len,cents]=approved[r.id][i];assert.equal(event.kind,'tone');assert.equal(event.at,at);assert.equal(event.length,len);
   near(event.start,.42*at);near(event.end,.42*(at+len));near(event.hz,AXIS_HZ[a]*Math.exp(Math.log(2)*cents/1200));
   assert.ok(event.start>=0&&event.end<=plan.seconds);
  }
 }
 for(const r of [first,second]){
  const a=referencePlan(r,'F3'),b=referencePlan(r,'F4');
  for(const [i,x] of a.events.entries()){near(x.hz*2,b.events[i].hz);near(x.start,b.events[i].start);near(x.end,b.events[i].end);}
 }
 near(referencePlan(first,'F4').events.find(n=>n.role==='neutral').hz,428.958137,2e-6);
 near(referencePlan(second,'F3').events.find(n=>n.role==='neutral').hz,211.282048,2e-6);
 near(referencePlan(second,'F3').events.find(n=>n.role==='return').hz,196.451092,2e-6);
});

test('a count-in is optional and cannot inject a hidden reference span or change a relative interval',()=>{
 const bare=referencePlan(first,'F4'),lead=referencePlan(first,'F4',{countIn:2});
 assert.equal(lead.events.filter(n=>n.kind==='count').length,2);
 near(lead.seconds-bare.seconds,.84);
 const click=lead.events.filter(n=>n.kind==='count');
 assert.deepEqual(click.map(n=>n.start),[0,.42]);assert.deepEqual(click.map(n=>n.hz),[880,880]);
 for(const [i,n] of notesOf(lead).entries()){
  assert.equal(n.at,bare.events[i].at);assert.equal(n.hz,bare.events[i].hz);near(n.start-bare.events[i].start,.84);near(n.end-bare.events[i].end,.84);
 }
 assert.throws(()=>referencePlan(first,'F4',{span:[3,4]}),/always the whole phrase/);
 assert.throws(()=>referencePlan(first,'C4'),/Axis is not available/);
 assert.throws(()=>referencePlan(first,'F4',{countIn:-1}),/Invalid count/);
});

test('free draft is playable without copying a reference note, and an adjacent span clips only player events',()=>{
 const unmarked=emptyDraft();assert.deepEqual(draftPlan(first,'F4',unmarked).events,[]);
 const authored=[{at:2,length:2,cents:300},{at:4,length:3,cents:333},{at:9,length:1,cents:590}];
 const plan=draftPlan(first,'F4',authored);assert.deepEqual(triples(plan),[[2,2,300],[4,3,333],[9,1,590]]);
 assert.notDeepEqual(triples(plan),approved[first.id]);
 const slice=draftPlan(first,'F4',authored,{span:[3,5],countIn:1});
 assert.equal(slice.offset,3);near(slice.seconds,1.26);
 assert.deepEqual(triples({events:notesOf(slice)}),[[3,1,300],[4,1,333]]);
 near(notesOf(slice)[0].start,.42);near(notesOf(slice)[1].start,.84);near(notesOf(slice)[1].end,1.26);
 assert.equal(notesOf(slice)[0].hz,frequency(AXIS_HZ.F4,300));
 assert.throws(()=>draftPlan(first,'F4',authored,{span:[5,5]}),/non-empty half-open/);
});

test('audible draft changes only the submitted repair bead or closure bead, not a concealed reference phrase',()=>{
 const empty=draftPlan(first,undefined, {neutralAt:3, neutralCents:null, returnAt:null,centerCents:0});
 assert.equal(notesOf(empty).length,0);
 const base=solve(first),a=draftPlan(first,'F4',base),b=draftPlan(first,'F4',{...base,neutralCents:330});
 assert.deepEqual(triples(a),[[3,1,356],[5,2,0]]);assert.deepEqual(triples(b),[[3,1,330],[5,2,0]]);
 assert.deepEqual(notesOf(a)[1],notesOf(b)[1]);assert.equal(notesOf(a)[0].start,notesOf(b)[0].start);assert.equal(notesOf(a)[0].end,notesOf(b)[0].end);assert.notEqual(notesOf(a)[0].hz,notesOf(b)[0].hz);
 const c=draftPlan(first,'F4',{...base,returnAt:4,centerCents:204});
 assert.deepEqual(triples(c),[[3,1,356],[4,2,204]]);assert.deepEqual(notesOf(a)[0],notesOf(c)[0]);
});

test('bad values and overlapping one-line drafts cannot manufacture playable hidden material',()=>{
 const g=solve(second);
 for(const wrong of [NaN,null,'330',Infinity,true,330.85])assert.deepEqual(grade(second,{...g,neutralCents:wrong}).issues,['tuning']);
 for(const wrong of [NaN,null,'6',Infinity,true,6.25])assert.deepEqual(grade(second,{...g,returnAt:wrong}).issues,['returnTime']);
 assert.ok(!grade(second,undefined).pass);assert.throws(()=>grade({},g),/Unknown/);
 const proposed=[{at:0,length:2,cents:204},{at:1,length:1,cents:356},{at:11,length:2,cents:702},, {at:2,length:1,cents:330}];
 const a=draftPlan(second,'F3',proposed);assert.deepEqual(triples(a),[[0,2,204],[2,1,330]]);
 assert.deepEqual(a.omitted.map(n=>n.reason),['overlap','invalid','invalid']);
 assert.equal(emptyDraft().notes.length,0);const one=emptyDraft();one.notes.push({at:1,length:1,cents:204});assert.equal(emptyDraft().notes.length,0);
});

test('explicit notation evidence is measured-data-shaped, separate from immutable blind metadata and results',()=>{
 const a=notationEvidence(second,'F3'),b=referencePlan(second,'F3');
 assert.deepEqual(Object.keys(a).sort(),['axisHz','events','step']);
 assert.deepEqual(Object.keys(a.events[0]).sort(),['at','cents','hz','length']);
 for(const [i,event] of a.events.entries()){assert.equal(event.hz,b.events[i].hz);assert.equal(event.at,b.events[i].at);}
 assert.deepEqual(grade(second,emptyDraft()).issues,['family','neutralTime','tuning','returnTime','centerPitch']);
 assert.ok(!Object.hasOwn(blindMeta(),'events'));
});
