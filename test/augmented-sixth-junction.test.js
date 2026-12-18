import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES,FAMILIES,ROUTES,COLUMNS,VOICES,SOURCES,publicMeta,parseNote,pitchOptions,draft,grade,auditionPlan,
} from '../src/augmented-sixth-junction-model.js';
const originals={
  guide:{
    italian:[[ ['A♭2','C3','C4','F♯4'],null,['G2','D3','B3','G4'] ]],
    french:[
      [['A♭2','D3','C4','F♯4'],null,['G2','D3','B3','G4']],
      [['A♭2','C4','D4','F♯4'],null,['G2','B3','D4','G4']],
    ],
    german:[
      [['A♭2','E♭3','C4','F♯4'],['G2','E♭3','C4','G4'],['G2','D3','B3','G4']],
      [['A♭2','C4','E♭4','F♯4'],['G2','C4','E♭4','G4'],['G2','B3','D4','G4']],
    ],
  },
  transfer:{
    italian:[[ ['D♭3','F3','F4','B4'],null,['C3','G3','E4','C5'] ]],
    french:[
      [['D♭3','G3','F4','B4'],null,['C3','G3','E4','C5']],
      [['D♭3','F4','G4','B4'],null,['C3','E4','G4','C5']],
    ],
    german:[
      [['D♭3','F4','A♭4','B4'],['C3','F4','A♭4','C5'],['C3','E4','G4','C5']],
      [['D♭3','A♭3','F4','B4'],['C3','A♭3','F4','C5'],['C3','G3','E4','C5']],
    ],
  },
};
const fill=(family,frames,route=family==='german'?'cad64':'direct')=>({
  family,route,...Object.fromEntries(COLUMNS.map((key,i)=>[key,Object.fromEntries(VOICES.map((v,j)=>[v,frames[i]?.[j]??null]))])),
});
const has=(g,code,col,voice)=>g.issues.some(x=>x.code===code&&(col===undefined||x.column===col)&&(voice===undefined||x.voice===voice));
const voiceOf=(plan,n)=>plan.events.filter(v=>v.voice===n);
const bySound=p=>p.events.map(({note,...o})=>o);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const classify=({pair,intervalBefore,intervalAfter,motion})=>({pair,intervalBefore,intervalAfter,motion});

test('primary source scope and bounded Unicode/ASCII pitch bank; no hidden completed phrase or prefilled answer',()=>{
  assert.match(SOURCES.omt,/Augmented_Sixth_Chords$/);assert.match(SOURCES.mit,/ocw\.mit\.edu/);assert.match(SOURCES.minnesota,/umn\.edu/);
  assert.deepEqual(FAMILIES,['italian','french','german']);assert.deepEqual(ROUTES,['direct','cad64']);
  assert.deepEqual(COLUMNS,['aug','bridge','dominant']);assert.deepEqual(VOICES,['bass','tenor','alto','soprano']);
  for(const [id,c] of Object.entries(CASES)){
    const p=publicMeta(c);
    assert.deepEqual(Object.keys(p),['id','key','mode','bpm','times','seconds','ranges','columns','voices']);
    assert.deepEqual(p.times,id==='guide'?[0,.86,1.59,2.70]:[0,.74,1.62,2.84]);
    assert.equal(p.bpm,null);
    const bank=pitchOptions(c,'soprano');
    assert.ok(Object.isFrozen(bank)&&bank.every(Object.isFrozen));
    assert.ok(bank.length>20);
    assert.ok(bank.every(n=>n.midi>=p.ranges.soprano[0]&&n.midi<=p.ranges.soprano[1]));
    const b=draft();assert.ok(COLUMNS.every(k=>VOICES.every(v=>b[k][v]===null)));
    assert.equal(grade(c,b).pass,false);
    assert.deepEqual(auditionPlan(c,b),{seconds:p.seconds,events:[]});
  }
  assert.deepEqual(parseNote('Ab2'),{note:'A♭2',midi:44,spelling:'A♭'});
  assert.deepEqual(parseNote('F#4'),{note:'F♯4',midi:66,spelling:'F♯'});
  assert.equal(parseNote('G♭4').midi,parseNote('F♯4').midi);
  assert.notEqual(parseNote('G♭4').spelling,parseNote('F♯4').spelling);
  assert.equal(parseNote('B♮4').note,'B4');
  assert.equal(parseNote('C♭4').midi,59);assert.equal(parseNote('B♯3').midi,60);
  assert.equal(parseNote('F##4'),null);
  assert.throws(()=>publicMeta({...CASES.guide}),RangeError);
});

test('ten truly authored, octave-bound spellings and paths across two minor keys accept all three families and multiple French/German voicings',()=>{
  for(const [id,set] of Object.entries(originals)){
    const c=CASES[id];
    for(const [family,examples] of Object.entries(set)){
      assert.equal(examples.length,family==='italian'?1:2);
      for(const rows of examples){
        const d=fill(family,rows);const g=grade(c,d);
        assert.equal(g.pass,true,JSON.stringify(g.issues));assert.ok(Object.values(g.checks).every(Boolean));
        assert.deepEqual(g.analysis.fifths,[]);
        assert.equal(g.analysis.directFifths.length,family==='german'?1:0);
        for(const col of COLUMNS)for(const v of VOICES)if(d[col][v])
          assert.ok(pitchOptions(c,v).some(n=>n.note===d[col][v]));
        assert.equal(parseNote(d.aug.soprano).midi-parseNote(d.aug.bass).midi,22);
        assert.equal(parseNote(d.dominant.soprano).midi-parseNote(d.dominant.bass).midi,24);
      }
    }
  }
});

test('actual bass and inner voice carry exact direct 7→7 or compound 19→19; accepted rerouting breaks succession pairwise',()=>{
  const key={
    guide:[{pair:['bass','tenor'],intervalBefore:7,intervalAfter:7,motion:[-1,-1]}, {pair:['bass','alto'],intervalBefore:19,intervalAfter:19,motion:[-1,-1]}],
    transfer:[{pair:['bass','alto'],intervalBefore:19,intervalAfter:19,motion:[-1,-1]}, {pair:['bass','tenor'],intervalBefore:7,intervalAfter:7,motion:[-1,-1]}],
  };
  for(const [id,table] of Object.entries(key)){
    const c=CASES[id];
    for(const [i,expected] of table.entries()){
      const frames=originals[id].german[i],g=grade(c,fill('german',frames));
      assert.equal(g.pass,true);
      assert.deepEqual(g.analysis.directFifths.map(classify),[expected]);
      assert.deepEqual(g.analysis.fifths,[]);
      const dry=fill('german',[frames[0],null,frames[2]],'direct');
      const rejected=grade(c,dry);
      assert.equal(rejected.pass,false);
      assert.equal(rejected.checks.complete,true);assert.equal(rejected.checks.family,true);
      assert.equal(rejected.checks.outer,true);assert.equal(rejected.checks.inside,true);
      assert.equal(rejected.checks.route,false);assert.equal(rejected.checks.fifths,false);
      assert.deepEqual(rejected.analysis.fifths.map(classify),[expected]);
      assert.ok(has(rejected,'parallel-fifths','dominant'));
      assert.ok(has(rejected,'classroom-route'));
    }
  }
});

test('same MIDI changed spelling sounds identically but does not fulfill degree; same target pitch class in the wrong octave fails actual motion',()=>{
  const c=CASES.guide,right=fill('german',originals.guide.german[0]);
  const wrong=structuredClone(right);wrong.aug.soprano='G♭4';
  const assessment=grade(c,wrong);
  assert.ok(has(assessment,'enharmonic-spelling','aug','soprano'));assert.ok(has(assessment,'outer-source','aug','soprano'));
  assert.equal(assessment.pass,false);assert.equal(assessment.checks.spelling,false);
  assert.deepEqual(bySound(auditionPlan(c,right)),bySound(auditionPlan(c,wrong)));
  const exact=auditionPlan(c,right,{voices:['soprano']}).events;
  const enharmonic=auditionPlan(c,wrong,{voices:['soprano']}).events;
  assert.equal(exact[0].hz,enharmonic[0].hz);assert.notEqual(exact[0].note,enharmonic[0].note);
  const tall=structuredClone(right);tall.dominant.soprano='G5';
  const octave=grade(c,tall);assert.equal(octave.pass,false);assert.equal(octave.checks.outer,false);
  assert.ok(has(octave,'outer-resolution','dominant','soprano'));
  assert.equal(parseNote(tall.dominant.soprano).midi%12,parseNote(right.dominant.soprano).midi%12);
  const f=fill('german',originals.transfer.german[0]);f.aug.bass='C♯3';
  const x=grade(CASES.transfer,f);assert.ok(has(x,'enharmonic-spelling','aug','bass'));
});

test('same exactly sounded ending pitch multiset cannot swap real tenor/alto paths or relabel French as German',()=>{
  const c=CASES.guide,d=fill('german',originals.guide.german[0]),bad=structuredClone(d);
  [bad.dominant.tenor,bad.dominant.alto]=[bad.dominant.alto,bad.dominant.tenor];
  const score=grade(c,bad);
  assert.equal(score.pass,false);assert.equal(score.checks.outer,true);
  assert.equal(score.checks.inside,false);assert.equal(score.checks.voicing,false);
  assert.ok(has(score,'inside-resolution','dominant','tenor'));assert.ok(has(score,'voice-crossing','dominant','alto'));
  const pcmClassesBy=p=>Object.values(p.dominant).map(n=>parseNote(n).midi).sort((a,b)=>a-b);
  assert.deepEqual(pcmClassesBy(bad),pcmClassesBy(d));
  const french=fill('french',originals.guide.french[0]);french.family='german';
  const y=grade(c,french);assert.ok(has(y,'wrong-family','aug'));
});

test('Italian inside motion and French same-voice second degree are taught independently; missing or altered 6/4 cannot get German credit',()=>{
  const c=CASES.guide,i=fill('italian',originals.guide.italian[0]);i.aug.tenor='D3';
  assert.ok(has(grade(c,i),'wrong-family','aug'));
  const f=fill('french',originals.guide.french[0]);
  f.dominant.tenor='B2';f.dominant.alto='D4';
  const french=grade(c,f);
  assert.equal(french.checks.outer,true);assert.equal(french.checks.family,true);
  assert.equal(french.checks.voicing,false); // illegal gap cannot hide the moved held degree either
  assert.ok(has(french,'inside-resolution','dominant','tenor'));
  const correct=fill('german',originals.guide.german[0]), skipped=structuredClone(correct);
  skipped.bridge={...skipped.dominant};
  const bad=grade(c,skipped);
  assert.equal(bad.checks.outer,true);assert.equal(bad.checks.family,true);
  assert.equal(bad.checks.route,false);assert.ok(has(bad,'cadential-structure','bridge'));
  assert.ok(has(bad,'parallel-fifths','bridge'));
  assert.deepEqual(bad.analysis.fifths.map(classify),[{pair:['bass','tenor'],intervalBefore:7,intervalAfter:7,motion:[-1,-1]}]);
});

test('equal-frame A/B real timing, outer stem invariance, internal onset relocation without extra/tap count shortcut',()=>{
  for(const [id,set] of Object.entries(originals)){
    const c=CASES[id],p=publicMeta(c);
    for(const rows of set.german){
      const d=fill('german',rows),a=auditionPlan(c,d),b=auditionPlan(c,d,{mode:'direct-compare'});
      assert.equal(a.seconds,b.seconds);assert.equal(a.events.length,8);assert.equal(b.events.length,8);
      const outer=['bass','soprano'];
      assert.deepEqual(auditionPlan(c,d,{voices:outer}),auditionPlan(c,d,{mode:'direct-compare',voices:outer}));
      const g=grade(c,d),pair=g.analysis.directFifths[0].pair;
      const witnessA=auditionPlan(c,d,{voices:pair}),witnessB=auditionPlan(c,d,{mode:'direct-compare',voices:pair});
      assert.deepEqual(witnessA.events,a.events.filter(x=>pair.includes(x.voice)));
      assert.deepEqual(witnessB.events,b.events.filter(x=>pair.includes(x.voice)));
      assert.notDeepEqual(witnessA.events,witnessB.events);
      const v=pair[1],aVoice=voiceOf(a,v),bVoice=voiceOf(b,v);
      assert.deepEqual(aVoice.map(({start,end})=>[start,end]),[[0,p.times[2]],[p.times[2],p.seconds]]);
      assert.deepEqual(bVoice.map(({start,end})=>[start,end]),[[0,p.times[1]],[p.times[1],p.seconds]]);
      for(const plan of [a,b])for(const voice of VOICES){
        const last=voiceOf(plan,voice).at(-1);
        assert.equal(last.note,d.dominant[voice]);assert.equal(last.end,p.seconds);
        plan.events.forEach(e=>close(e.hz,440*2**((e.midi-69)/12)));
      }
    }
  }
});

test('partial writing and malformed choices never create even one unrelated note; kept silent gap never acts as a tie',()=>{
  const c=CASES.guide,b=draft();
  b.aug.bass='Ab2';b.dominant.bass='A♭2';b.bridge.soprano='not-a-note';
  const p=auditionPlan(c,b);
  assert.deepEqual(p.events.map(e=>[e.voice,e.note,e.start,e.end]),[
    ['bass','A♭2',0,.86],['bass','A♭2',1.59,2.70],
  ]);
  assert.deepEqual(auditionPlan(c,b,{voices:['soprano']}).events,[]);
  const g=grade(c,b);
  assert.equal(g.pass,false);assert.ok(has(g,'missing-note','aug','tenor'));
  b.route='cad64';
  const check=grade(c,b);assert.ok(has(check,'invalid-note','bridge','soprano'));
  b.bridge.soprano='G♭1';
  assert.ok(has(grade(c,b),'voice-range','bridge','soprano'));
  assert.deepEqual(auditionPlan(c,b,{voices:['soprano']}).events,[]);
  assert.throws(()=>auditionPlan(c,b,{mode:'hidden-solution'}),RangeError);
});
