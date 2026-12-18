import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROUNDS, SOURCES, SCOPE, STATIONS, VOICES, ROLES, blindMeta, candidateTicks, emptyDraft,
  grade, referencePlan, comparisonPlan, textEvidence, reviewEvidence,
} from '../src/kangen-winds-model.js';

const originals={
  guide:{ticks:18,step:.44,roles:{opening:'A',joining:'C',sustaining:'B'},entry:6,interval:[5.75,6.25],
    gap:[10.5,11.5],interior:[10.7,11.3],choice:11,cluster:[3,18],counts:[12,7,3],
    anchor:[76,77,76,74,72],reed:[64,65,64,62,64],foilEntry:8,foilOutside:10},
  transfer:{ticks:20,step:.39,roles:{opening:'B',joining:'A',sustaining:'C'},entry:9,interval:[8.75,9.25],
    gap:[13,14.5],interior:[13.2,14.3],choice:14,cluster:[4.5,20],counts:[14,7,3],
    anchor:[77,76,74,76,74],reed:[65,64,62,64,62],foilEntry:7,foilOutside:12},
};
const draft=f=>({...f.roles,entryTick:f.entry,breathTick:f.choice});
const part=(plan,voice)=>plan.events.filter(n=>n.voice===voice);
const eps=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const noLevel = ({level,...n})=>n;
const midi = frequency => Math.round(69+12*Math.log2(frequency/440));
const under = (events,tick) => events.filter(n=>n.at<=tick&&tick<n.to);
const correct = (round,props) => grade(round,draft(props));

test('bounded primary institutional roles: instrument group is a subset; never call this traditional performance or aitake', () => {
  assert.match(SOURCES.kangen,/ntj\.jac\.go\.jp/);
  assert.match(SOURCES.hichiriki,/gakki\/ka2\.html$/);
  assert.match(SOURCES.sho,/gakki\/ka3\.html$/);
  assert.match(SOURCES.forms,/kunaicho\.go\.jp/);
  assert.match(SOURCES.university,/geidai\.ac\.jp/);
  assert.match(SCOPE.join(' '),/三类管乐、两类弦乐、三类打击/);
  assert.match(SCOPE.join(' '),/不是笙实际合竹/);
  assert.deepEqual(Object.values(ROLES).map(x=>x.voice),VOICES);
});

test('neutral metadata and candidate ruler do not reveal any station assignment, sounding density, pitch or answer window', () => {
  for(const [id,p] of Object.entries(originals)){
    const r=ROUNDS[id], got=blindMeta(r);
    assert.deepEqual(Object.keys(r),['id','kind','ticks','step']);
    assert.deepEqual(got,{ticks:p.ticks,step:p.step,seconds:p.ticks*p.step,stations:['A','B','C']});
    assert.equal(candidateTicks(r).length,2*p.ticks);
    assert.deepEqual(candidateTicks(r).slice(0,4),[0,.5,1,1.5]);
    assert.equal(candidateTicks(r).at(-1),p.ticks-.5);
    assert.equal(candidateTicks(r,1).at(-1),p.ticks-1);
    assert.ok(candidateTicks(r,1).includes(p.choice));
    assert.ok(Object.isFrozen(got)&&Object.isFrozen(got.stations));
    const empty=grade(r,emptyDraft());
    assert.equal(empty.pass,false);
    assert.deepEqual(Object.keys(empty),['pass','checks','roles','issues']);
    assert.deepEqual(empty.issues,['station-roles','entry-window','interior-reed-gap']);
  }
  assert.throws(()=>candidateTicks(ROUNDS.guide,8),RangeError);
  assert.throws(()=>blindMeta({id:'forged',ticks:18,step:.44}),RangeError);
});

test('both originals verify distinct clocks, melodic pitch anchors, role permutation and lead/related/sustained layers', () => {
  for(const [id,f] of Object.entries(originals)){
    const r=ROUNDS[id], rr=reviewEvidence(r), plan=referencePlan(r);
    assert.deepEqual(rr,{roles:f.roles,entryTick:f.entry,entryWindow:f.interval,breath:f.gap,breathInterior:f.interior,sustained:f.cluster});
    const particles=VOICES.map(v=>part(plan,v));
    assert.deepEqual(particles.map(x=>x.length),f.counts);
    const [flute,reed,cluster]=particles;
    assert.deepEqual([...new Set(flute.map(x=>x.station))],[f.roles.opening]);
    assert.deepEqual([...new Set(reed.map(x=>x.station))],[f.roles.joining]);
    assert.deepEqual([...new Set(cluster.map(x=>x.station))],[f.roles.sustaining]);
    assert.equal(flute[0].at,0);
    assert.equal(reed[0].at,f.entry);
    assert.equal(cluster[0].at,f.cluster[0]);
    assert.ok(cluster[0].at>flute[0].at&&cluster[0].at<reed[0].at);
    assert.ok(cluster.every(x=>x.to===f.ticks));
    assert.equal(new Set(cluster.map(x=>x.hz)).size,3);
    assert.deepEqual(reed.slice(0,5).map(x=>midi(x.hz)),f.reed);
    assert.deepEqual(flute.filter(x=>x.at>=f.entry).slice(0,5).map(x=>midi(x.hz)),f.anchor);
    const offsets=reed.flatMap(n=>flute.filter(a=>a.at<n.to&&n.at<a.to).map(a=>midi(a.hz)-midi(n.hz)));
    assert.ok(new Set(offsets).size>1&&offsets.some(d=>d%12!==0)); // not a uniform octave doubling
    assert.ok(correct(r,f).pass);
    for(const e of plan.events){
      assert.ok(e.at>=0&&e.to<=f.ticks&&e.at<e.to);
      assert.equal(e.kind,'tone'); assert.ok(e.hz>=188.6&&e.hz<=880);
      eps(e.start,e.at*f.step);eps(e.end,e.to*f.step);
    }
  }
  assert.notEqual(originals.guide.entry/originals.guide.ticks,originals.transfer.entry/originals.transfer.ticks);
  assert.deepEqual(grade(ROUNDS.transfer,draft(originals.guide)).checks,{roles:false,entry:false,breath:false});
});

test('actual half-open rest window: no reed before entry or inside marked breath; two other voices really continue',()=>{
  for(const [id,f] of Object.entries(originals)){
    const r=ROUNDS[id],p=referencePlan(r);
    const [flute,reed,cluster]=VOICES.map(v=>part(p,v));
    assert.ok(reed.every(x=>x.at>=f.entry));
    assert.ok(reed.some(x=>x.to===f.gap[0]));assert.ok(reed.some(x=>x.at===f.gap[1]));
    assert.ok(reed.every(x=>x.to<=f.gap[0]||x.at>=f.gap[1]));
    for(let t=f.gap[0];t<f.gap[1];t+=.125){assert.equal(under(reed,t).length,0);assert.equal(under(flute,t).length,1);assert.equal(under(cluster,t).length,3);}
    assert.equal(under(reed,f.gap[0]-.001).length,1);
    assert.equal(under(reed,f.gap[1]).length,1);
    assert.equal(under(reed,f.entry-.001).length,0);
    assert.equal(under(reed,f.entry).length,1);
  }
});

test('roles, entry timing, and breath evidence are actually independent across near-misses',()=>{
  for(const [id,f] of Object.entries(originals)){
    const r=ROUNDS[id],d=draft(f);
    assert.deepEqual(grade(r,d).checks,{roles:true,entry:true,breath:true});
    const swapped=grade(r,{...d,opening:d.joining,joining:d.opening});
    assert.deepEqual(swapped.checks,{roles:false,entry:true,breath:true});
    assert.deepEqual(swapped.roles,{opening:false,joining:false,sustaining:true});
    const wrongTime=grade(r,{...d,entryTick:f.foilEntry});
    assert.deepEqual(wrongTime.checks,{roles:true,entry:false,breath:true});
    assert.deepEqual(wrongTime.issues,['entry-window']);
    const wrongBreath=grade(r,{...d,breathTick:f.gap[0]});
    assert.deepEqual(wrongBreath.checks,{roles:true,entry:true,breath:false});
    assert.deepEqual(wrongBreath.issues,['interior-reed-gap']);
    for(const x of f.interval)assert.equal(grade(r,{...d,entryTick:x}).checks.entry,true);
    for(const x of [f.interval[0]-.001,f.interval[1]+.001,NaN,'6',null,r.ticks])assert.equal(grade(r,{...d,entryTick:x}).checks.entry,false);
    for(const x of f.interior)assert.equal(grade(r,{...d,breathTick:x}).checks.breath,true);
    for(const x of [f.interior[0]-.001,f.interior[1]+.001,0,NaN,null,r.ticks])assert.equal(grade(r,{...d,breathTick:x}).checks.breath,false);
  }
  assert.ok(grade(ROUNDS.transfer,{...draft(originals.transfer),breathTick:13.5}).pass);
  assert.ok(grade(ROUNDS.transfer,{...draft(originals.transfer),breathTick:14}).pass);
});

test('mono-friendly attention changes amplitudes only; solo plans retain original absolute time, frequency and exact mute area',()=>{
  for(const r of Object.values(ROUNDS)){
    const p=referencePlan(r);
    for(const station of STATIONS){
      const f=referencePlan(r,{focus:station});
      assert.equal(f.seconds,p.seconds);
      assert.deepEqual(f.events.map(noLevel),p.events.map(noLevel));
      assert.deepEqual(f.events.map(x=>x.level),p.events.map(x=>x.level*(x.station===station?1.38:.84)));
      const solo=referencePlan(r,{stations:[station]});
      assert.deepEqual(solo.events,p.events.filter(x=>x.station===station));
      assert.ok(solo.events.every(x=>x.station===station));
    }
    for(const voice of VOICES)
      assert.deepEqual(referencePlan(r,{voices:[voice]}).events,p.events.filter(x=>x.voice===voice));
    assert.throws(()=>referencePlan(r,{focus:'known-answer'}),RangeError);
    assert.throws(()=>referencePlan(r,{voices:['authentic']}),RangeError);
  }
});

test('equal-count, same pitch/window-length wrong-entry A/B moves only the reed and preserves both other stems exactly',()=>{
  for(const [name,f] of Object.entries(originals)){
    const r=ROUNDS[name],real=referencePlan(r),hypothesis={...draft(f),entryTick:f.foilEntry};
    const wrong=comparisonPlan(r,hypothesis);
    assert.equal(wrong.seconds,real.seconds);
    for(const fixed of ['flute','cluster'])assert.deepEqual(part(real,fixed),part(wrong,fixed));
    const goodReed=part(real,'reed'),wrongReed=part(wrong,'reed'),shift=f.foilEntry-f.entry;
    assert.equal(goodReed.length,wrongReed.length);
    assert.deepEqual(goodReed.map(x=>[x.station,x.hz,x.level,x.to-x.at]),wrongReed.map(x=>[x.station,x.hz,x.level,x.to-x.at]));
    for(const [i,n] of wrongReed.entries()){eps(n.at,goodReed[i].at+shift);eps(n.to,goodReed[i].to+shift);}
    assert.deepEqual(comparisonPlan(r,draft(f)),real);
    assert.equal(grade(r,hypothesis).pass,false);
    assert.deepEqual(comparisonPlan(r,{...hypothesis,breathTick:1}),wrong);
    assert.equal(comparisonPlan(r,{...hypothesis,entryTick:f.foilOutside}),null);
    assert.equal(comparisonPlan(r,emptyDraft()),null);
  }
});

test('explicit separately labeled text evidence comprises raw anonymous intervals and simultaneous counts, no scores or labels',()=>{
  for(const [name,f] of Object.entries(originals)){
    const r=ROUNDS[name], text=textEvidence(r), combined=referencePlan(r);
    assert.deepEqual(Object.keys(text),['ticks','step','seconds','stations']);
    assert.deepEqual(text.stations.map(x=>x.station),STATIONS);
    for(const row of text.stations){
      assert.deepEqual(Object.keys(row),['station','intervals']);
      for(const i of row.intervals){
        assert.deepEqual(Object.keys(i),['at','to','pitches']);
        assert.equal(i.pitches,combined.events.filter(e=>e.station===row.station&&e.at===i.at&&e.to===i.to).length);
      }
    }
    const onlySustain=text.stations.filter(s=>s.intervals.some(i=>i.pitches>1));
    assert.equal(onlySustain.length,1);assert.equal(onlySustain[0].station,f.roles.sustaining);
    assert.deepEqual(onlySustain[0].intervals,[{at:f.cluster[0],to:f.cluster[1],pitches:3}]);
    assert.ok(!JSON.stringify(text).includes('entryWindow'));assert.ok(!JSON.stringify(text).includes('reed'));
  }
});
