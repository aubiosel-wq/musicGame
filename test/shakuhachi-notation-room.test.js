import test from 'node:test';
import assert from 'node:assert/strict';
import {TABLE,CASES,blank,answer,grade,score,holes,fingering} from '../src/shakuhachi-notation-room-model.js';
test('the selected textbook row requires closing holes one and two when changing from チ to ハ',()=>{
 assert.deepEqual(Object.fromEntries(Object.entries(TABLE).map(([k,p])=>[k,p.mask])),{'ロ':0,'ツ':1,'レ':3,'チ':7,'ハ':12});
 assert.deepEqual(holes(TABLE['ハ'].mask),[false,false,true,true,false]);
 assert.equal(fingering(15),null);
 assert.equal(TABLE['ハ'].midi,72);assert.equal(TABLE['ロ'].midi,62);
 const c=CASES[0],d=answer(c);
 d[6]={kind:'tone',mask:15,cut:false};
 assert.equal(grade(c,d).cells[6].shape,false);
 d[0]={kind:'rest',mask:null,cut:false};
 assert.equal(grade(c,d).cells[0].kind,false);
 assert.equal(grade(c,blank()).pass,false);
});
test('strict reading order handles rests and a genuine repeat across two projected columns',()=>{
 const cuts=[];
 for(const c of CASES){
  const a=answer(c);assert.equal(grade(c,a).pass,true);
  cuts.push(a.findIndex(x=>x.cut));
 }
 assert.deepEqual(cuts,[3,5,4]);
 assert.equal(answer(CASES[1])[4].cut,false);
 assert.equal(answer(CASES[1])[5].cut,true);
 const noTap=answer(CASES[2]);noTap[4].cut=false;
 const j=grade(CASES[2],noTap);assert.equal(j.cells[4].shape,true);assert.equal(j.cells[4].cut,false);assert.equal(j.pass,false);
 const premature=answer(CASES[1]);premature[4].cut=true;
 assert.equal(grade(CASES[1],premature).cells[4].cut,false);
});
test('notch requires adjacent sounded チ, keeps oscillator continuous and is absent after an actual rest',()=>{
 for(const c of CASES){
  const a=answer(c);assert.deepEqual(score(c,a),score(c,null,'sheet'));
  const s=score(c,a),r=a.findIndex(k=>k.cut),t=c.cells.slice(0,r).reduce((n,x)=>n+x[1],0)*30/c.bpm;
  const event=s.events.find(x=>x.cuts.length);
  assert.equal(event.midi,69);assert.ok(Math.abs(event.cuts[0]-t)<1e-8);
  assert.ok(event.start<t&&event.end>t);
  a[r].cut=false;
  assert.equal(score(c,a).events.some(e=>e.cuts.length),false);
  assert.ok(score(c,a).events.some(e=>e.start===event.start&&e.end===event.end&&e.midi===69));
 }
 const c=CASES[1],d=answer(c);d[4].cut=true;
 assert.deepEqual(score(c,d),score(c,null,'sheet')); // mark after rest rejected by assessment, cannot notch a noncontinuing tone
});
