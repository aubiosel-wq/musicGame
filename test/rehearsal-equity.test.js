import test from 'node:test';
import assert from 'node:assert/strict';
import {LABS,blank,grade,eventLedger,audible,assessForm,normalizeCell,beatLabel} from '../src/rehearsal-equity-model.js';
import {courtLayout} from '../src/rehearsal-equity-scene.js';
const resolved=lab=>({...blank(lab),drafts:{text:lab.score.map(x=>({...x})),board:lab.score.map(x=>({...x}))}});
const seat=(_lab,slots)=>Object.fromEntries(_lab.groups.map((g,i)=>[g.id,{form:slots[i][0],slot:slots[i][1]}]));
const G=LABS.guide,T=LABS.transfer;
const guidePlans=[[['text',1],['board',1],['board',2]],[['text',1],['board',2],['text',2]]];
const heldPlans=[[['board',2],['text',1],['both',1],['text',2]],[['board',2],['text',2],['both',1],['text',2]]];

test('drafts are independent and start with real wrong pitch, silence, tie and attack',()=>{
  const g=blank(G),t=blank(T);
  assert.deepEqual(assessForm(G,g.drafts.text).errors,{rest:[5],pitch:[3],entry:[],link:[4],invalid:[]});
  assert.deepEqual(assessForm(G,g.drafts.board).errors.entry,[8,10]);
  assert.deepEqual(assessForm(T,t.drafts.text).errors.entry,[9]);
  assert.deepEqual(assessForm(T,t.drafts.board).errors.rest,[2,11]);
  g.drafts.text[0].pitch=73;
  assert.equal(g.drafts.board[0].pitch,60);assert.equal(G.score[0].pitch,60);
});
test('two alternative allocations in each commission pass with both exact authored forms',()=>{
  for(const [lab,plans] of [[G,guidePlans],[T,heldPlans]])for(const p of plans){
    const t=resolved(lab);t.assignments=seat(lab,p);
    const r=grade(lab,t);
    assert.equal(r.pass,true);assert.ok(r.groups.every(g=>g.pass));
  }
});
test('unknown preference cannot be guessed, dual reservation consumes both budgets and is not confirmed access',()=>{
  const t=resolved(T);t.assignments=seat(T,heldPlans[0]);
  let r=grade(T,t);assert.deepEqual(r.use[1],{text:2,board:1});assert.equal(r.groups.find(g=>g.id==='bench').pending,true);
  t.assignments.bench.form='board';r=grade(T,t);assert.equal(r.pass,false);assert.equal(r.groups.find(g=>g.id==='bench').form,false);
  t.assignments.bench={form:'both',slot:2};r=grade(T,t);assert.equal(r.use[2].board,2);assert.equal(r.pass,false);
  assert.equal(r.groups.find(g=>g.id==='north').capacity,false);
});
test('wrong availability or resource is independent from musical fidelity, and no group can be sacrificed',()=>{
  const t=resolved(G);t.assignments=seat(G,guidePlans[0]);
  t.assignments.window.slot=2;
  let r=grade(G,t);assert.equal(r.pass,false);assert.equal(r.groups[0].slot,false);
  t.assignments.window.slot=1;t.drafts.text[3].pitch=65;
  r=grade(G,t);assert.equal(r.pass,false);assert.equal(r.groups[0].evidence,false);
  assert.equal(r.groups[1].evidence,true);assert.equal(r.groups[2].evidence,true);
  t.assignments.window.form='board';
  assert.equal(grade(G,t).groups[0].form,false);
});
test('undivided cross-bar sustain, distinct same-pitch reattack, and explicit silence survive both formats',()=>{
  for(const lab of [G,T]){
    const value=resolved(lab);
    const refs=audible(lab,lab.score);
    assert.deepEqual(refs,audible(lab,value.drafts.text));assert.deepEqual(refs,audible(lab,value.drafts.board));
  }
  assert.deepEqual(eventLedger(G.score).events.map(x=>[x.at,x.pitch,x.ticks]),[[0,60,2],[3,64,2],[6,67,4],[10,67,1],[12,64,2],[14,65,2]]);
  assert.deepEqual(eventLedger(T.score).events.map(x=>[x.at,x.pitch,x.ticks]),[[0,65,2],[2,69,2],[5,62,3],[8,70,1],[9,70,2]]);
  assert.equal(beatLabel(G,8),'第 2 小节 · 1 正拍');
  assert.equal(beatLabel(T,6),'第 2 小节 · 1 正拍');
  assert.deepEqual(audible(G,blank(G).drafts.board).events.map(x=>x.at),[0,3,6,8,12,14]);
  const t=resolved(T);
  t.drafts.board[6]={kind:'hold',pitch:74};
  assert.deepEqual(assessForm(T,t.drafts.board).errors.link,[6,7]);
  assert.equal(normalizeCell({kind:'attack',pitch:116}),null);
});
test('projected chairs keep separate native-sized hit regions at short mobile and desktop aspect ratios',()=>{
  for(const [w,h] of [[286,204],[298,205],[368,252],[650,444]])for(const lab of [G,T]){
    const targets=courtLayout(w,h,lab.groups.length).seats;
    for(const o of targets){
      assert.ok(o.width>=44&&o.height>=44&&o.left>=0&&o.left+o.width<=w&&o.top>=0&&o.top+o.height<=h,JSON.stringify(o));
      for(const b of targets)if(b!==o)assert.ok(o.left+o.width<b.left||b.left+b.width<o.left||o.top+o.height<b.top||b.top+b.height<o.top);
    }
  }
});
