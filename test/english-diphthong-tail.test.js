import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENGLISH_DIPHTHONG_RATE as rate, ENGLISH_DIPHTHONG_CASES as cases,
  ENGLISH_DIPHTHONG_CONNECTIONS as connections, ENGLISH_DIPHTHONG_DIRECTIONS as directions,
  blankEnglishDiphthongDraft as blank, writeEnglishDiphthongDraft as write,
  gradeEnglishDiphthongDraft as grade, englishDiphthongAudioPlan as plan,
} from '../src/english-diphthong-tail-model.js';

const oracle={
  guide:{word:'high',ipa:'/aɪ/',vowels:['a','ɪ'],notes:[[65,4800,52800]],
    starts:[28800,43200,45600,50400],total:57600},
  transfer:{word:'go',ipa:'/oʊ/',vowels:['o','ʊ'],notes:[[67,4800,28800],[69,28800,62400]],
    starts:[21600,52800,55200,60000],total:67200},
};
const tailIds=['early','tail-a','tail-b','late'];
const dirIds=['nucleus-offglide','offglide-nucleus'];
const connIds=['continuous','reattack'];
const answer=(tail='tail-a',direction=dirIds[0],connection=connIds[0])=>({tail,direction,connection});
const noteTriples=notes=>notes.map(({midi,start,end})=>[midi,start,end]);

test('original speech labels and authored score/clock are distinct frozen data',()=>{
  assert.equal(rate,48000);
  assert.deepEqual(directions.map(o=>o.id),dirIds);
  assert.deepEqual(connections.map(o=>o.id),connIds);
  assert.ok(Object.isFrozen(cases));
  for(const [id,want] of Object.entries(oracle)){
    const c=cases[id];
    assert.deepEqual([c.word,c.ipa,c.vowels.map(o=>o.ipa)],[want.word,want.ipa,want.vowels]);
    assert.deepEqual(c.vowels.map(o=>o.id),['nucleus','offglide']);
    assert.deepEqual(noteTriples(c.notes),want.notes);
    assert.deepEqual(c.tails.map(t=>t.id),tailIds);
    assert.deepEqual(c.tails.map(t=>t.start),want.starts);
    assert.deepEqual(c.tailWindow,{start:want.starts[1],end:want.starts[2]});
    assert.equal(c.glideFrames,1920);
    assert.equal(c.frames,want.total);
    assert.ok(Object.isFrozen(c.notes[0])&&Object.isFrozen(c.tails[1])&&Object.isFrozen(c.vowels[0]));
  }
});

test('neutral drafts do not carry old answers, aliases, or metadata into a destination field',()=>{
  const original=blank();
  assert.notEqual(original,blank());
  assert.deepEqual(original,{tail:null,direction:null,connection:null});
  assert.deepEqual(write('guide',original,'tail','tail-b'),{...original,tail:'tail-b'});
  assert.deepEqual(original,blank());
  const annotated={...answer(),oldReceipt:true,unrelated:70};
  assert.deepEqual(write(cases.transfer,annotated,'__proto__',{}),answer());
  assert.deepEqual(write('guide',annotated,'connection','offglide-nucleus'),answer());
  assert.deepEqual(write('guide',annotated,'direction',null),{...answer(),direction:null});
  assert.deepEqual(write('guide',{tail:'unknown',direction:[]},'connection','continuous'),
    {tail:null,direction:null,connection:'continuous'});
  assert.throws(()=>write({id:'guide'},blank(),'tail','tail-a'),RangeError);
});

for(const id of ['guide','transfer']){
  test(id+': independently grades all 45 typed drafts and accepts two of 16 complete ones',()=>{
    let all=0,complete=0;
    const accepted=[];
    for(const tail of [null,...tailIds])for(const direction of [null,...dirIds])for(const connection of [null,...connIds]){
      const draft={tail,direction,connection};
      const timing=['tail-a','tail-b'].includes(tail),rightDirection=direction===dirIds[0],
        continuous=connection===connIds[0];
      const passed=timing&&rightDirection&&continuous;
      const full=tail!==null&&direction!==null&&connection!==null;
      const start=oracle[id].starts[tailIds.indexOf(tail)];
      assert.deepEqual(grade(id,draft),{timing,direction:rightDirection,continuous,
        accepted:passed,complete:full,transition:tail===null?null:{start,end:start+1920}});
      if(full)complete++;
      if(passed)accepted.push(tail);
      all++;
    }
    assert.deepEqual({all,complete,accepted},{all:45,complete:16,accepted:['tail-a','tail-b']});
  });
}

test('the transfer nucleus survives the actual G4→A4 score onset; an early transition does not move either note',()=>{
  const correct=plan('transfer',answer());
  assert.deepEqual(noteTriples(correct.notes),oracle.transfer.notes);
  assert.ok(correct.glide.start>correct.notes[1].start&&correct.notes[1].start===correct.notes[0].end);
  assert.deepEqual(correct.glide,{start:52800,end:54720,from:'nucleus',to:'offglide'});
  const early=plan('transfer',answer('early'));
  assert.ok(early.glide.end<early.notes[1].start);
  assert.deepEqual(early.notes,correct.notes);
  assert.equal(early.frames,correct.frames);
  assert.equal(early.reattackAt,null);
  assert.deepEqual(grade('transfer',answer('early')),{timing:false,direction:true,continuous:true,
    accepted:false,complete:true,transition:{start:21600,end:23520}});
});

test('early, reversed, and extra-attack foils change exactly the corresponding performance choice',()=>{
  for(const id of Object.keys(oracle)){
    const ref=plan(id,blank(),'reference');
    assert.deepEqual(ref,plan(id,answer()));
    const early=plan(id,answer('early'));
    const reversed=plan(id,answer('tail-a',dirIds[1]));
    const reattack=plan(id,answer('tail-a',dirIds[0],connIds[1]));
    for(const different of [early,reversed,reattack]){
      assert.deepEqual(different.notes,ref.notes);
      assert.deepEqual([different.rate,different.frames],[ref.rate,ref.frames]);
    }
    assert.deepEqual([early.reattackAt,early.glide.from,early.glide.to],[null,ref.glide.from,ref.glide.to]);
    assert.ok(early.glide.end<ref.glide.start);
    assert.deepEqual(reversed.glide,{...ref.glide,from:'offglide',to:'nucleus'});
    assert.equal(reversed.reattackAt,null);
    assert.deepEqual(reattack.glide,ref.glide);
    assert.equal(reattack.reattackAt,ref.glide.start);
    assert.ok(!reattack.notes.some(n=>n.start===reattack.reattackAt),
      'a reattack is an envelope choice, not a relocated or extra notated note');
    for(const [draft,wanted] of [[answer('early'),[false,true,true]],[answer('tail-a',dirIds[1]),[true,false,true]],
      [answer('tail-a',dirIds[0],connIds[1]),[true,true,false]]]){
      const g=grade(id,draft);
      assert.deepEqual([g.timing,g.direction,g.continuous],wanted);
      assert.equal(g.accepted,false);
    }
  }
});

test('explicit partial preview never manufactures a hidden vowel transition or grade',()=>{
  for(const id of Object.keys(oracle)){
    const empty=plan(id,blank());
    assert.deepEqual(noteTriples(empty.notes),oracle[id].notes);
    assert.deepEqual([empty.rate,empty.frames,empty.glide,empty.reattackAt],[48000,oracle[id].total,null,null]);
    assert.deepEqual(plan(id,{tail:'early',direction:null}),empty);
    assert.deepEqual(plan(id,{tail:null,direction:dirIds[1],connection:'reattack'}),empty);
    const restart=plan(id,{tail:'early',connection:'reattack'});
    assert.deepEqual(restart,{...empty,reattackAt:oracle[id].starts[0]});
    assert.equal(grade(id,{tail:'early',connection:'reattack'}).accepted,false);
    const unlockedSmooth=plan(id,{tail:'tail-a',direction:dirIds[0]});
    assert.ok(unlockedSmooth.glide);
    assert.equal(unlockedSmooth.reattackAt,null);
    assert.equal(grade(id,{tail:'tail-a',direction:dirIds[0]}).complete,false);
  }
});

test('every possible audio draft preserves the independent 48 kHz score and returns detached plan objects',()=>{
  let examined=0;
  for(const [id,c] of Object.entries(cases)){
    for(const tail of [null,...tailIds])for(const direction of [null,...dirIds])for(const connection of [null,...connIds]){
      const draft={tail,direction,connection};
      const audio=plan(c,draft);
      const ref=plan(c,draft,'reference');
      assert.notEqual(audio.notes,c.notes);
      assert.notEqual(audio.notes[0],c.notes[0]);
      assert.deepEqual(noteTriples(audio.notes),oracle[id].notes);
      assert.deepEqual(noteTriples(ref.notes),oracle[id].notes);
      assert.ok(audio.frames===c.frames&&audio.rate===48000);
      if(audio.glide)assert.ok(audio.glide.end<=audio.notes.at(-1).end);
      assert.deepEqual(ref,plan(c,answer()));
      examined++;
    }
  }
  assert.equal(examined,90);
  const mutated=plan('transfer',answer());
  mutated.notes[0].midi=0;
  mutated.glide.from='external';
  assert.deepEqual(noteTriples(plan('transfer',answer()).notes),oracle.transfer.notes);
  assert.equal(plan('transfer',answer()).glide.from,'nucleus');
  assert.throws(()=>plan('transfer',answer(),'ambient'),RangeError);
});
