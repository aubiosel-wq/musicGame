import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES, TAKES, PANELS, WINDOWS, publicMeta, newDraft, put, clear,
  grade, auditionPlan, takeEvidence, midiHz,
} from '../src/collaborative-piano-cue-room-model.js';

const signed = {
  guide:{
    meter:4,bars:3,eighth:250,total:6500,
    a:[[0,500,64],[500,1000,67],[1675,2175,69],[2175,2675,67],[3275,3775,62],[3775,4275,59],[4275,5425,60]],
    b:[[0,500,64],[500,1000,67],[1450,1950,69],[1950,2450,67],[3175,3675,62],[3675,4175,59],[4175,5250,60]],
    draftA:[[[1675,2075],[2850,3475],[4275,5425]],[[1700,2100],[2900,3525],[4300,5425]]],
    draftB:[[[1450,1850],[2625,3375],[4175,5250]],[[1475,1875],[2675,3425],[4200,5250]]],
    bass:[53,43,48],upper:[[[57,60],[53,59],[52,55]],[[57,65],[59,65],[52,60]]],
    left:[175,225],foil:[6,175,225],
  },
  transfer:{
    meter:3,bars:4,eighth:220,total:5660,
    a:[[0,440,69],[440,1100,67],[1630,2070,62],[2070,2730,65],[3480,3920,64],[3920,4360,67],[4360,5120,65]],
    b:[[0,440,69],[440,1100,67],[1460,1900,62],[1900,2560,65],[3110,3550,64],[3550,3990,67],[3990,4740,65]],
    draftA:[[[1630,1980],[2880,3680],[4360,5120]],[[1655,2005],[2930,3730],[4385,5120]]],
    draftB:[[[1460,1810],[2710,3310],[3990,4740]],[[1485,1835],[2760,3360],[4015,4740]]],
    bass:[46,36,41],upper:[[[50,53],[46,52],[45,48]],[[50,58],[52,58],[45,53]]],
    left:[150,200],foil:[7,90,170],
  },
};
const cases=Object.keys(signed);
const edge=(id,d,panel,edge,anchor,offsetMs)=>put(id,d,{kind:'edge',panel,edge,anchor,offsetMs});
const pitch=(id,d,panel,slot,midi)=>put(id,d,{kind:'pitch',panel,slot,midi});
function planDraft(id,variant=0) {
  const s=signed[id];
  let d=newDraft(id);
  for (const [i,p] of PANELS.entries()) {
    for (const slot of [0,1]) d=pitch(id,d,p,slot,s.upper[variant][i][slot]);
  }
  d=edge(id,d,'return','start','v3:on',25*variant);
  d=edge(id,d,'carry','start','v4:off',s.left[variant]);
  d=edge(id,d,'carry','end','v5:on',200+50*variant);
  d=edge(id,d,'close','start','v7:on',25*variant);
  return edge(id,d,'close','end','v7:off',0);
}
const voiceStamp=e=>[e.startMs,e.endMs,e.midi];
const notesFor=(plan,panel)=>plan.events.filter(e=>e.role===panel);
const sounding=(plan,time,stem='all')=>plan.events.filter(n=>(stem==='all'||n.stem===stem)&&n.startMs<=time&&time<n.endMs);
const authoredCounts=p=>PANELS.map(id=>notesFor(p,id).length);

test('public 3D metadata is an original notated score, not performed timing, a proposed answer, or a score report',()=>{
  for (const id of cases) {
    const s=signed[id],m=publicMeta(id),empty=newDraft(id);
    assert.equal(m,CASES[id]);
    assert.deepEqual([m.meter,m.barCount,m.tickCount,m.nominalEighthMs,m.durationMs],[s.meter,s.bars,24,s.eighth,s.total]);
    assert.deepEqual(m.score.map(n=>n.midi),s.a.map(n=>n[2]));
    assert.equal(m.anchors.length,39);
    assert.equal(new Set(m.anchors.map(a=>a.id)).size,m.anchors.length);
    assert.ok(m.anchors.every(a=>Object.keys(a).sort().join()===['id','kind','label','tick'].join()));
    assert.ok(m.score.every(n=>Object.keys(n).sort().join()===['at','end','id','midi','note'].join()));
    assert.equal(Object.hasOwn(m,'maps'),false);
    assert.equal(Object.hasOwn(m,'witness'),false);
    assert.ok(m.panels.every(p=>!Object.hasOwn(p,'target')&&!Object.hasOwn(p,'anchor')));
    assert.equal(Object.isFrozen(m.score[0]),true);
    for (const row of Object.values(empty.panels)) assert.deepEqual(row,{start:null,end:null,pitches:[null,null]});
  }
});

test('the immutable singer takes match every signed source pitch/start/end, same endpoints and non-uniform shift',()=>{
  for(const id of cases){
    const s=signed[id],plans=TAKES.map(take=>auditionPlan(id,null,{part:'voice',take}));
    for (const [i,take] of TAKES.entries()){
      const p=plans[i];
      assert.equal(p.durationMs,s.total);
      assert.equal(p.seconds,s.total/1000);
      assert.equal(p.events.length,7);
      assert.deepEqual(p.events.map(voiceStamp),s[take]);
      assert.ok(p.events.every(row=>row.stem==='voice'&&row.role==='original'&&row.gain===.11&&
        row.start===row.startMs/1000&&row.end===row.endMs/1000&&row.hz===440*2**((row.midi-69)/12)));
    }
    assert.deepEqual(plans[0].events.slice(0,2),plans[1].events.slice(0,2));
    const shifts=plans[0].events.map((n,i)=>n.startMs-plans[1].events[i].startMs);
    assert.deepEqual(shifts,id==='guide'?[0,0,225,225,100,100,100]:[0,0,170,170,370,370,370]);
    assert.notEqual(plans[0].events.at(-1).endMs,plans[1].events.at(-1).endMs);
  }
});

test('two independently voiced and timed plans in each edition work across both takes',()=>{
  for(const id of cases)for(const variant of [0,1]){
    const d=planDraft(id,variant),s=signed[id],g=grade(id,d,{evidence:variant?'notated':'audio-comparison'});
    assert.equal(g.pass,true,JSON.stringify(g.issues));
    assert.ok(Object.values(g.checks).every(Boolean));
    assert.equal(g.evidence,variant?'notated':'audio-comparison');
    assert.equal(g.hearingVerified,false);
    assert.equal(g.performanceMeasured,false);
    assert.equal(g.accompanimentSkillVerified,false);
    for(const take of TAKES){
      const p=auditionPlan(id,d,{take,part:'piano'});
      assert.deepEqual(authoredCounts(p),[3,3,3]);
      assert.equal(p.events.length,13);
      for(const [i,panel] of PANELS.entries()){
        const n=notesFor(p,panel),[startMs,endMs]=s[take==='a'?'draftA':'draftB'][variant][i];
        assert.deepEqual(n.map(x=>x.midi),[s.bass[i],...s.upper[variant][i]]);
        assert.ok(n.every(x=>x.startMs===startMs&&x.endMs===endMs));
      }
    }
  }
});

test('a native sync rule reaching equivalent sounding boundaries is not rejected just for choosing another source edge',()=>{
  for(const id of cases){
    const d=planDraft(id),alt=edge(id,d,'close','start','v6:off',0);
    assert.notDeepEqual(d,alt);
    assert.equal(grade(id,alt).pass,true);
    for(const take of TAKES) assert.deepEqual(auditionPlan(id,alt,{take}),auditionPlan(id,d,{take}));
  }
});

test('same-count on-grid fit of the first take fails the changed actual singer return despite unaltered chord length and pitches',()=>{
  for(const id of cases){
    const d=planDraft(id),[tick,offsetMs,late]=signed[id].foil;
    const foil=edge(id,d,'return','start','grid:'+tick,offsetMs),g=grade(id,foil);
    assert.equal(g.pass,false);
    assert.ok(Object.values(g.rows[0].checks).every(Boolean));
    assert.equal(g.rows[1].checks.returnTogether,false);
    assert.deepEqual(g.issues,[{code:'returnTogether',take:'b'}]);
    assert.deepEqual(auditionPlan(id,d,{take:'a'}),auditionPlan(id,foil,{take:'a'}));
    const original=auditionPlan(id,d,{take:'b'}),changed=auditionPlan(id,foil,{take:'b'});
    assert.deepEqual(authoredCounts(changed),authoredCounts(original));
    assert.deepEqual(notesFor(changed,'return').map(n=>[n.midi,n.startMs-late,n.endMs-late]),
      notesFor(original,'return').map(n=>[n.midi,n.startMs,n.endMs]));
    assert.deepEqual(changed.events.filter(e=>e.stem==='voice'),original.events.filter(e=>e.stem==='voice'));
  }
});

test('same-count waiting for singer pickup turns leadership into an on-pickup attack, leaving a genuine prior signal missing',()=>{
  for(const id of cases){
    const d=planDraft(id),wait=edge(id,d,'carry','start','v5:on',0),g=grade(id,wait);
    assert.equal(g.checks.leadAfterRelease,false);
    assert.equal(g.checks.carryThroughPickup,false);
    assert.equal(g.checks.returnTogether,true);
    assert.equal(g.checks.sharedCutoff,true);
    for(const take of TAKES){
      const full=auditionPlan(id,d,{take}),foil=auditionPlan(id,wait,{take});
      const pickup=signed[id][take][4][0],justBefore=pickup-20;
      assert.deepEqual(authoredCounts(full),authoredCounts(foil));
      assert.equal(sounding(foil,justBefore).length,0);
      assert.equal(sounding(full,justBefore,'piano').length,3);
      assert.equal(foil.events.filter(e=>e.role==='carry'&&e.startMs===pickup).length,3);
      assert.equal(full.events.filter(e=>e.role==='carry'&&e.startMs===pickup).length,0);
      assert.deepEqual(full.events.filter(e=>e.stem==='voice'),foil.events.filter(e=>e.stem==='voice'));
    }
  }
});

test('carry onset protection and continuous pickup duration are different requirements',()=>{
  for(const id of cases){
    const d=planDraft(id);
    const early=grade(id,edge(id,d,'carry','start','v4:off',100)),
      cut=grade(id,edge(id,d,'carry','end','v5:on',0));
    assert.equal(early.checks.safeIntervals,true);
    assert.equal(early.checks.leadAfterRelease,false);
    assert.equal(early.checks.carryThroughPickup,true);
    assert.equal(cut.checks.leadAfterRelease,true);
    assert.equal(cut.checks.carryThroughPickup,false);
    assert.equal(cut.checks.sharedCutoff,true);
    const windows=TAKES.map(take=>WINDOWS.carryStart.map(offset=>signed[id][take][3][1]+offset));
    assert.ok(windows[1][1]<windows[0][0]); // a constant at cannot meet both take schedules.
  }
});

test('shared final cutoff is exact on the rehearsal clock, not merely a correct attack',()=>{
  for(const id of cases){
    const d=planDraft(id);
    for(const offset of [-25,25,150]){
      const foil=edge(id,d,'close','end','v7:off',offset),g=grade(id,foil);
      assert.equal(g.checks.closeTogether,true);
      assert.equal(g.checks.sharedCutoff,false);
      assert.equal(g.checks.safeIntervals,true);
      for(const take of TAKES){
        const good=auditionPlan(id,d,{take}),bad=auditionPlan(id,foil,{take}),end=signed[id][take][6][1];
        assert.deepEqual(authoredCounts(good),authoredCounts(bad));
        assert.equal(sounding(good,end).length,0);
        assert.equal(sounding(bad,end).length,offset>0?3:0);
        assert.equal(sounding(good,end-1).length,4);
        assert.equal(sounding(bad,end-1).length,offset>0?4:1);
      }
    }
  }
});

test('equal note count and correct edge placements cannot excuse an actual wrong voiced pitch',()=>{
  for(const id of cases){
    const d=planDraft(id),foil=pitch(id,d,'carry',0,id==='guide'?54:47),g=grade(id,foil);
    assert.equal(g.pass,false);
    assert.equal(g.checks.harmony,false);
    assert.equal(g.checks.complete,true);
    assert.equal(g.checks.safeIntervals,true);
    assert.equal(g.checks.carryThroughPickup,true);
    const before=auditionPlan(id,d,{take:'b',part:'piano'}),wrong=auditionPlan(id,foil,{take:'b',part:'piano'});
    assert.deepEqual(authoredCounts(before),authoredCounts(wrong));
    assert.deepEqual(wrong.events.map(n=>[n.startMs,n.endMs]),before.events.map(n=>[n.startMs,n.endMs]));
    assert.notDeepEqual(wrong.events.map(n=>n.hz),before.events.map(n=>n.hz));
    assert.equal(midiHz(69),440);
  }
});

test('invalid cross-case payloads and unsafe draft edges cannot produce fabricated notes',()=>{
  const original=planDraft('guide');
  const voice=(id,d)=>auditionPlan(id,d,{take:'b',part:'voice'});
  const unsafe=edge('guide',original,'carry','end','grid:0',-75);
  assert.equal(grade('guide',unsafe).checks.safeIntervals,false);
  assert.equal(notesFor(auditionPlan('guide',unsafe,{take:'a'}),'carry').length,0);
  assert.deepEqual(voice('guide',original),voice('guide',unsafe));
  assert.equal(pitch('guide',original,'carry',0,900),original);
  assert.equal(edge('guide',original,'return','end','v5:off',0),original);
  assert.equal(edge('guide',original,'close','start','made-up',0),original);
  assert.deepEqual(clear('guide'),newDraft('guide'));
  assert.equal(grade('guide',clear('guide')).pass,false);
  assert.equal(grade('transfer',original).checks.integrity,false);
  assert.equal(auditionPlan('transfer',original,{take:'b',part:'piano'}).events.length,4);
  assert.deepEqual(voice('transfer',original),voice('transfer',null));
  assert.throws(()=>auditionPlan('guide',original,{take:'other'}),TypeError);
  assert.throws(()=>grade('guide',original,{evidence:'heard'}),TypeError);
});

test('all isolated stems lie on the unchanged transport; fixed intro notes and singer do not depend on a draft',()=>{
  for(const id of cases)for(const take of TAKES){
    const d=planDraft(id),mix=auditionPlan(id,d,{take,part:'mix'}),voice=auditionPlan(id,d,{take,part:'voice'}),
      piano=auditionPlan(id,d,{take,part:'piano'}),base=auditionPlan(id,null,{take,part:'mix'});
    assert.deepEqual(mix.events.filter(x=>x.stem==='voice'),voice.events);
    assert.deepEqual(mix.events.filter(x=>x.stem==='piano'),piano.events);
    assert.deepEqual(base.events, mix.events.filter(n=>n.stem==='voice'||n.role==='intro'));
    assert.ok(mix.events.every(n=>n.startMs>=0&&n.endMs<=mix.durationMs&&n.startMs<n.endMs));
    let max=0;
    for(const t of new Set(mix.events.flatMap(n=>[n.startMs,n.endMs])))
      max=Math.max(max,sounding(mix,t).reduce((s,n)=>s+n.gain,0));
    assert.ok(max<=.266+1e-12);
  }
});

test('explicit transcription evidence reports only source clocks and immutable score, not reference accompaniment choices',()=>{
  for(const id of cases)for(const take of TAKES){
    const evidence=takeEvidence(id,take),meta=publicMeta(id);
    assert.equal(evidence.evidence,'notated');
    assert.equal(evidence.hearingVerified,false);
    assert.deepEqual(evidence.source.map(voiceStamp),signed[id][take]);
    assert.deepEqual(evidence.source.map(r=>r.nominalStartMs),meta.score.map(n=>n.at*meta.nominalEighthMs));
    assert.ok(evidence.source.every(r=>!Object.hasOwn(r,'pitches')&&!Object.hasOwn(r,'reference')));
    assert.notDeepEqual(evidence.source.map(r=>r.nominalStartMs),evidence.source.map(r=>r.startMs));
  }
});
