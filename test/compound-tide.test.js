import test from 'node:test';import assert from 'node:assert/strict';
import {CASES,ANCHORS,TICKS,tickSec,take,grade} from '../src/compound-tide-model.js';
test('six subdivisions are shared by two dotted-quarter beats and three quarter beats but not the accent grouping',()=>{
 for(const c of CASES){
  const kinds=['grid','compound','triple','marked','phrase'];
  const divs=take(c,'grid');
  for(const mode of kinds)assert.deepEqual(take(c,mode,ANCHORS).filter(e=>e.voice==='grid'),divs);
  assert.equal(divs.length,TICKS);assert.ok(divs.every((e,i)=>e.at===i*tickSec(c)));
  assert.deepEqual(take(c,'compound').filter(e=>e.voice==='pulse').map(e=>e.tick),ANCHORS);
  assert.deepEqual(take(c,'triple').filter(e=>e.voice==='pulse').map(e=>e.tick),[0,2,4,6,8,10]);
  assert.deepEqual(take(c,'phrase').filter(e=>e.voice==='bass').map(e=>e.tick),ANCHORS);
 }
});
test('correct two markers per measure pass; six subdivisions, 3/4 and shifted or excess marks fail separately',()=>{
 assert.ok(grade(ANCHORS).passed);
 assert.deepEqual(grade([0,2,4,6,8,10]).bars.map(b=>b.code),['triple','triple']);
 assert.equal(grade([0,1,2,3,4,5,6,9]).bars[0].code,'subdivision');
 assert.equal(grade([1,4,6,9]).bars[0].code,'phase');
 assert.equal(grade([0,3,6,8,9]).bars[1].code,'count');
 assert.equal(grade([0,3,6]).passed,false);
});
test('changed timbre/tempo and accents are independent of structural bass and user clicks',()=>{
 const [a,b]=CASES;
 assert.notEqual(a.bpm,b.bpm);assert.notEqual(a.timbre,b.timbre);assert.notDeepEqual(a.melody,b.melody);
 assert.deepEqual(take(b,'phrase').filter(e=>e.voice==='melody'&&e.amp>.1).map(e=>e.tick),[2,4,6,8,10]);
 const marked=take(b,'marked',[2,5,6]);
 assert.deepEqual(marked.filter(e=>e.voice==='pulse').map(e=>e.tick),[2,5,6]);
 assert.equal(marked.some(e=>e.voice==='bass'),false);
});
