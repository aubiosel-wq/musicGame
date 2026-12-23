import test from 'node:test';
import assert from 'node:assert/strict';
import {OPEN_SCORE_CASES,blankOpenScoreDraft,gradeOpenScore,openScorePitch,planOpenScore,setOpenScoreChoice} from '../src/open-score-keyboard-model.js';

const [guide,transfer]=OPEN_SCORE_CASES;
const expected={
  guide:[[67,64,60,48],[67,59,55,43]],
  transfer:[[69,66,62,50],[71,56,64,52]],
};
const allRight={guide:['right','right'],transfer:['right','left']};
const choices=['left','right','omit'];
const slots=[['one','inner'],['one','double'],['two','inner'],['two','double']];
const flags=x=>[x.reading,x.preservation,x.reach,x.complete,x.passed];
const signature=plan=>plan.notes.map(n=>[n.voice,n.midi,n.second,n.length]);
function fill(score,dups=['left','left']){
  const truth=expected[score.id],valid=allRight[score.id];
  return {one:{inner:{midi:truth[0][1],hand:valid[0]},double:{midi:truth[0][2],hand:dups[0]}},
    two:{inner:{midi:truth[1][1],hand:valid[1]},double:{midi:truth[1][2],hand:dups[1]}}};
}
const set=(score,draft,sliceId,voiceId,field,value)=>setOpenScoreChoice(score,draft,sliceId,voiceId,field,value);

test('G clef line 2, both C clef centres and F clef line 4 point to the documented concert octaves',()=>{
  for(const [clef,step,accidental,midi,name] of [
    ['treble',2,0,67,'G4'],['alto',4,0,60,'C4'],['tenor',6,0,60,'C4'],['bass',6,0,53,'F3'],
    ['alto',7,1,66,'F♯4'],['alto',1,1,56,'G♯3'],['bass',4,-1,49,'D♭3'],['treble',-2,0,60,'C4'],
  ])assert.deepEqual(openScorePitch(clef,step,accidental),{midi,name});
  for(const input of [['tenor',null],['Treble',0],['alto',0,2],['bass',100],['__proto__',0]])assert.equal(openScorePitch(...input),null);
  for(const c of OPEN_SCORE_CASES)assert.deepEqual(c.slices.map(x=>x.voices.map(v=>v.midi)),expected[c.id]);
  assert.notEqual(guide.beatMs,transfer.beatMs);
});

test('a true staff reading remains separate from a reachable octave-displaced rewrite',()=>{
  for(const [score,midi] of [[guide,52],[transfer,54]]){
    const draft=fill(score);
    const wrong=set(score,set(score,draft,'one','inner','midi',midi),'one','inner','hand','left');
    assert.deepEqual(flags(gradeOpenScore(score,wrong)),[false,true,true,true,false]);
    const wrongPC=set(score,draft,'one','inner','midi',expected[score.id][0][1]+1);
    assert.deepEqual(flags(gradeOpenScore(score,wrongPC)),[false,false,true,true,false]);
  }
});

test('an explicit omission can preserve reading and reach but not the structural voice',()=>{
  for(const score of OPEN_SCORE_CASES){
    const draft=fill(score,['omit','omit']);
    assert.deepEqual(flags(gradeOpenScore(score,draft)),[true,true,true,true,true]);
    const omitInner=set(score,draft,'one','inner','hand','omit');
    assert.deepEqual(flags(gradeOpenScore(score,omitInner)),[true,false,true,true,false]);
    assert.equal(planOpenScore(score,omitInner).notes.find(n=>n.voice==='inner'&&n.second===0),undefined);
    const blankDouble=set(score,draft,'one','double','midi',null);
    assert.deepEqual(flags(gradeOpenScore(score,blankDouble)),[false,true,true,false,false]);
  }
});

test('preserved staff pitches can still exceed the span envelope of one hand',()=>{
  for(const [score,slice,hand,span] of [[guide,'one','left',16],[guide,'two','left',16],
    [transfer,'one','left',16],[transfer,'two','right',15]]){
    const draft=fill(score);
    const wide=set(score,draft,slice,'inner','hand',hand);
    const result=gradeOpenScore(score,wide);
    assert.deepEqual(flags(result),[true,true,false,true,false]);
    const row=result.slices.find(x=>x.id===slice);
    assert.equal(row[hand+'Span'],span);
    assert.equal(row[hand+'Max']-row[hand+'Min'],span);
  }
  assert.equal(gradeOpenScore(guide,fill(guide)).slices[0].leftSpan,12);
});

test('typed drafts neither silently fill nor change fixed voices, and editing returns a new draft',()=>{
  const start=blankOpenScoreDraft(guide);
  assert.deepEqual(flags(gradeOpenScore(guide,start)),[false,false,false,false,false]);
  assert.equal(set(guide,start,'one','soprano','midi',67),start);
  assert.equal(set(guide,start,'one','inner','midi','64'),start);
  assert.equal(set(guide,start,'one','inner','hand','either'),start);
  assert.equal(set(guide,start,'outside','inner','hand','left'),start);
  const next=set(guide,start,'one','inner','midi',64);
  assert.equal(start.one.inner.midi,null);
  assert.equal(next.one.inner.midi,64);
  assert.equal(next.two,start.two);
  assert.equal(next.one.double,start.one.double);
  assert.deepEqual(planOpenScore(guide,start).notes.map(n=>n.midi),[67,48,43]);
});

test('all complete drafts obey the independently checked reading, preservation and span rules',()=>{
  for(const score of OPEN_SCORE_CASES){
    const truth=expected[score.id];
    const n=4**4*3**4;
    let pass=0;
    const distinct=[];
    const typed=blankOpenScoreDraft(score);
    for(let number=0;number<n;number++){
      let mask=number;
      for(let i=0;i<slots.length;i++){
        const [s,id]=slots[i];
        const base=truth[Math.floor(i/2)][i%2+1];
        typed[s][id]={midi:base+[-12,0,12,1][mask%4],hand:choices[Math.floor(mask/4)%3]};
        mask=Math.floor(mask/12);
      }
      const r=gradeOpenScore(score,typed);
      let pitches=true,keep=true,spanOK=true;
      for(const [i,s] of ['one','two'].entries()){
        const [top,inside,duplicate,bass]=truth[i];
        const groups={left:[bass],right:[top]};
        for(const [id,midi,isDouble] of [['inner',inside,false],['double',duplicate,true]]){
          const slot=typed[s][id];
          pitches&&=slot.midi===midi;
          if(slot.hand==='omit'){keep&&=isDouble;continue;}
          keep&&=(slot.midi-midi)%12===0;
          groups[slot.hand].push(slot.midi);
        }
        for(const notes of Object.values(groups)) spanOK&&=Math.max(...notes)-Math.min(...notes)<=12;
      }
      assert.deepEqual(flags(r),[pitches,keep,spanOK,true,pitches&&keep&&spanOK]);
      if(r.passed){pass++;distinct.push([typed.one.double.hand,typed.two.double.hand]);}
    }
    assert.equal(pass,9);
    assert.equal(new Set(distinct.map(x=>x.join(':'))).size,9);
  }
});

test('audition uses actual authored onset/hold rows, with neither hand labels nor choices retiming the score',()=>{
  const sources=[[
    ['soprano',67,0,.96],['inner',64,0,.48],['double',60,0,.48],['bass',48,0,.48],
    ['inner',59,.48,.48],['double',55,.48,.48],['bass',43,.48,.48],
  ],[
    ['soprano',69,0,.6],['inner',66,0,.6],['double',62,0,.6],['bass',50,0,.6],
    ['soprano',71,.6,.6],['inner',56,.6,.6],['double',64,.6,.6],['bass',52,.6,.6],
  ]];
  for(const [i,score] of OPEN_SCORE_CASES.entries()){
    const source=planOpenScore(score,null,'source');
    assert.equal(source.duration,i===0?.96:1.2);
    assert.deepEqual(signature(source),sources[i]);
    for(const hand of ['left','right'])assert.deepEqual(signature(planOpenScore(score,fill(score,[hand,hand]))),sources[i]);
    assert.deepEqual(signature(planOpenScore(score,fill(score,['omit','omit']))),sources[i].filter(row=>row[0]!=='double'));
    assert.ok(source.notes.every(n=>Math.abs(n.frequency-440*2**((n.midi-69)/12))<1e-12));
  }
  const score=structuredClone(guide);
  score.slices[1].voices[0].hold=false;
  assert.deepEqual(signature(planOpenScore(score,null,'source')).filter(n=>n[0]==='soprano'),
    [['soprano',67,0,.48],['soprano',67,.48,.48]]);
  score.slices[1].voices[0].hold=true;
  score.slices[1].start=2;
  score.slices[1].end=3;
  assert.deepEqual(signature(planOpenScore(score,null,'source')).filter(n=>n[0]==='soprano'),
    [['soprano',67,0,.48],['soprano',67,.96,.48]]);
});
