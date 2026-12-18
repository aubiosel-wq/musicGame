import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,chord,palette,pivotOptions,gradeRoute,buildDraft,ears,gradeEars,keyReference,voicing} from '../src/modulation-station-model.js';

const four=[
  ['C','Em','G','Am'],['G','Bm','D','Em'],['B♭','Dm','F','Gm'],['F','Am','C','Dm'],
];
test('junctions use literal matching spellings and complete pitch sets in both diatonic collections',()=>{
  for(const [i,c] of CASES.entries()){
    const pairs=pivotOptions(c);
    assert.deepEqual(pairs.map(x=>x.old.id),four[i]);
    assert.ok(pairs.every(({old,next})=>old.roman!==next.roman&&old.tones.length===3));
    for(const pair of pairs){
      assert.deepEqual(pair.old.tones,pair.next.tones);
      assert.deepEqual(pair.old.pitches,pair.next.pitches);
    }
  }
  assert.equal(chord('Bb',0).id,'B♭');
  assert.equal(chord('D',4,true).tones[1],'C♯');
});

test('each setting accepts four pivots and either predominant under the same current-key cadence',()=>{
  for(const c of CASES){
    const dom=chord(c.destination,4,true).id,ton=chord(c.destination,0).id;
    for(const {old} of pivotOptions(c))for(const degree of [1,3]){
      const route=[old.id,chord(c.destination,degree).id,dom,ton];
      assert.equal(gradeRoute(c,route).passed,true,JSON.stringify(route));
    }
    assert.deepEqual(gradeRoute(c,[dom,ton,dom,chord(c.home,0).id]).checks,[false,false,true,false]);
    assert.equal(gradeRoute(c,[pivotOptions(c)[0].old.id,chord(c.destination,1).id,chord(c.destination,4).id,ton]).passed,false);
    assert.equal(gradeRoute(c,[]).passed,false);
  }
});

test('ear A/B keeps the first eight chords, voicings and timings identical and changes only the extended ending',()=>{
  for(const c of CASES){
    const A=ears(c,'A'),B=ears(c,'B');
    assert.deepEqual(A.slice(0,8),B.slice(0,8));
    assert.equal(A.length,11);
    const onward=c.aModulates?A:B,brief=c.aModulates?B:A;
    const closeIn=(e,k)=>{
      assert.equal(e[8].id,chord(k,3).id);
      assert.equal(e[9].id,chord(k,4,true).id);
      assert.equal(e[10].id,chord(k,0).id);
    };
    closeIn(onward,c.destination);
    closeIn(brief,c.home);
    assert.deepEqual(A.map(e=>[e.at,e.dur]),B.map(e=>[e.at,e.dur]));
    assert.notDeepEqual(A.slice(8),B.slice(8));
    for(const e of [A,B])for(const i of [3,7,10]){
      assert.equal(e[i].pitches.at(-1)-e[i-1].pitches.at(-1),1);
    }
  }
});
test('audio uses root-position bass and all tones for every available chord',()=>{
  for(const c of CASES)for(const ch of palette(c)){
    const v=voicing(ch);
    assert.equal(v.length,4);
    assert.ok(v.every(Number.isInteger));
    assert.equal(v[0],ch.root);
    assert.deepEqual(new Set(v.map(p=>p%12)),new Set(ch.pitches));
  }
});
test('route audition uses the actual four edit cells and no correct suffix after an invalid one',()=>{
  const c=CASES[0];
  const events=buildDraft(c,['Em','','C','Am']);
  assert.equal(events.length,8);
  assert.deepEqual(events.slice(4).map(e=>e.id),['Em','','C','Am']);
  assert.deepEqual(events[5].pitches,[]);
  assert.equal(events[7].pitches[0],chord(c.home,5).root);
  assert.ok(events.every((event,i)=>i===0||event.at===events[i-1].at+events[i-1].dur));
});
test('tonic attribution and continuation are independent and A/B placement changes across settings',()=>{
  assert.deepEqual(CASES.map(c=>c.aModulates),[false,true,false,true]);
  for(const c of CASES){
    const side=c.aModulates?'A':'B',other=c.aModulates?'B':'A';
    assert.equal(gradeEars(c,side,c.destination).passed,true);
    assert.deepEqual(gradeEars(c,other,c.home),{extent:false,tonic:true,passed:false,expectedSide:side,expectedKey:c.home});
    assert.equal(gradeEars(c,side,c.home).tonic,false);
    assert.ok(keyReference(c,c.home)>=60&&keyReference(c,c.destination)<=71);
    assert.equal(keyReference(c,'outside'),null);
  }
});
