import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,CELLS,VOICES,blank,beatSeconds,firstMove,grade,name,normalize,score} from '../src/contrast-workshop-model.js';

const rehearsals=[
 [5,3,null,2,null,1,0,null],
 [1,null,3,null,4,2,0,null],
 [5,3,null,2,null,1,null,null],
];
test('contrast workshop rewards a genuinely authored shape and rhythm independently',()=>{
 const c=CASES[0];
 assert.deepEqual(grade(c,c.a),{pass:false,phrase:true,rhythm:false,shape:false,count:5,changes:[],sourceMove:1,draftMove:1});
 const sameRhythm=c.a.map(n=>n===null?null:7-n);
 assert.equal(grade(c,sameRhythm).shape,true);
 assert.equal(grade(c,sameRhythm).rhythm,false);
 const sameDirection=rehearsals[0].map(n=>n===null?null:7-n);
 assert.equal(grade(c,sameDirection).rhythm,true);
 assert.equal(grade(c,sameDirection).shape,false);
 assert.equal(grade(c,Array(CELLS).fill(0)).phrase,false);
 assert.equal(grade(c,[null,1,1,null,2,null,0,null]).draftMove,0);
 assert.equal(firstMove([null,6,null,2,null,null,null,null]),-1);
 assert.equal(grade(c,blank()).pass,false);
});
test('different valid answers have independent pitches and rhythms, in every new source',()=>{
 for(const [i,c] of CASES.entries()){
  const a=rehearsals[i],other=a.map(n=>n===null?null:n+1),move=[...a];
  move[7]=move[6]??2;move[6]=null;
  assert.equal(grade(c,a).pass,true);
  assert.equal(grade(c,other).pass,true);
  assert.equal(grade(c,move).pass,true);
  assert.notDeepEqual(score(c,a,'edit').notes,score(c,other,'edit').notes);
  assert.notDeepEqual(score(c,a,'edit').notes,score(c,move,'edit').notes);
  assert.notDeepEqual(c.a,CASES[(i+1)%CASES.length].a);
 }
 assert.equal(new Set(CASES.map(c=>c.bpm)).size,CASES.length);
 assert.equal(new Set(CASES.map(c=>c.root)).size,CASES.length);
 assert.equal(new Set(CASES.map(c=>VOICES[c.voice].attack)).size,CASES.length);
 assert.equal(name(CASES[1],2),'F♯4');
 assert.equal(name(CASES[2],3),'B♭4');
});
test('fixed stage timing and identity survive empty or malformed drafts, with short notes isolated per cell',()=>{
 for(const c of CASES){
  const len=4*beatSeconds(c);
  const raw=[null,7,'4',9,-1,0.5,undefined,0,6];
  assert.deepEqual(normalize(raw),[null,7,null,null,null,null,null,0]);
  const chain=score(c,raw),theme=score(c,raw,'sample'),edit=score(c,raw,'edit');
  assert.equal(chain.duration,3*len);
  assert.deepEqual(chain.segments,[{label:'A',start:0},{label:'B',start:len},{label:'return',start:2*len}]);
  assert.deepEqual(chain.notes.filter(n=>n.label==='A'),theme.notes);
  const properties=n=>[n.cell,n.degree,n.midi,n.hz,n.length,n.peak];
  assert.deepEqual(chain.notes.filter(n=>n.label==='return').map(properties),theme.notes.map(properties));
  assert.deepEqual(chain.notes.filter(n=>n.label==='B').map(properties),edit.notes.map(properties));
  for(const n of chain.notes){
   assert.ok(n.length<beatSeconds(c)/2);
   assert.ok(n.at+n.length<chain.duration);
   assert.equal(n.at,n.tick*(beatSeconds(c)/2));
  }
  assert.equal(score(c,blank()).notes.filter(n=>n.label==='B').length,0);
  assert.throws(()=>{c.a[0]=7;},TypeError);
 }
});
