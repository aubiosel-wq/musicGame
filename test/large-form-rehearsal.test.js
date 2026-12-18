import test from 'node:test';
import assert from 'node:assert/strict';
import {BAR,END,BRIEFS,freshDraft,whole,excerpts,inspect,grade} from '../src/large-form-rehearsal-model.js';

const c=BRIEFS.guide,d=BRIEFS.transfer;
function guide(){
 const s=freshDraft();s.b[0].density='pulse';s.b[2].carrier='reed';return s;
}
function transfer(){
 const s=freshDraft();s.a[1].density='pulse';s.b[3].support='grain';return s;
}
const win=(b,o)=>({a:whole(b,o,'a'),b:whole(b,o,'b')});
const guideAnswers=['denser-b','carrier-only'],transferAnswers=['denser-a','support-only'];
const melody=x=>x.notes.filter(n=>n.lane==='lead').map(n=>[n.t,n.d,n.pitch]);
test('full event scope and recurrent phrase are preserved in both versions of two different 16-bar works',()=>{
 for(const [b,o] of [[c,guide()],[d,transfer()]]){
  const s=win(b,o);
  assert.equal(s.a.end,128);assert.equal(s.b.end,128);
  assert.deepEqual(melody(s.a),melody(s.b));
  assert.deepEqual(melody(s.a).filter(([t])=>t<BAR),melody(s.b).filter(([t])=>t>=b.returnBar*BAR&&t<(b.returnBar+1)*BAR).map(([t,...rest])=>[t-b.returnBar*BAR,...rest]));
  for(const out of Object.values(s)){
   assert.equal(out.notes.filter(n=>n.lane==='root').length,16);
   assert.ok(out.notes.every(n=>n.t>=0&&n.t+n.d<=128));
   assert.equal(out.notes.filter(n=>n.lane==='root').at(-1).t,120);
   assert.equal(melody(out).at(-1)[2],b.tonic);
   assert.equal(melody(out).at(-1)[0]+melody(out).at(-1)[1],128);
  }
  assert.ok(inspect(b,s).pass);
 }
 assert.notDeepEqual(melody(whole(c,guide(),'a')),melody(whole(d,transfer(),'a')));
 assert.deepEqual(c.windows.map(x=>x.bar),[3,8]);assert.deepEqual(d.windows.map(x=>x.bar),[6,12]);
});
test('distinct A/B cells are actual bounded A then B notes, with a silent middle guard',()=>{
 for(const [b,o,key] of [[c,guide(),guideAnswers],[d,transfer(),transferAnswers]]){
  for(const [i,w] of b.windows.entries()){
   const p=excerpts(b,o,i);
   assert.equal(p.end,18);assert.ok(p.notes.every(e=>e.bar===w.bar));
   assert.ok(p.notes.every(e=>(e.t>=0&&e.t+e.d<=8)||(e.t>=10&&e.t+e.d<=18)));
   const m=p.notes.filter(n=>n.lane==='lead');
   assert.deepEqual(m.filter(n=>n.t<8).map(n=>[n.t,n.d,n.pitch]),m.filter(n=>n.t>=10).map(n=>[n.t-10,n.d,n.pitch]));
  }
  assert.ok(grade(b,o,[true,true],key).pass);
  assert.ok(!grade(b,o,[true,false],key).pass);
  assert.ok(!grade(b,o,[true,true],[key[1],key[0]]).pass);
 }
});
test('guide solution does not transfer; same density or conflated timbre/elevation fails',()=>{
 assert.ok(!grade(d,guide(),[true,true],guideAnswers).pass);
 const same=guide();same.b[0].density='space';assert.ok(!inspect(c,win(c,same)).pass);
 const both=guide();both.b[2].support='grain';assert.ok(!inspect(c,win(c,both)).pass);
 const up=guide();up.a[3].octave=12;assert.equal(inspect(c,win(c,up)).identity,false);
 const alternate=guide();alternate.a[2].carrier='glass';alternate.b[2].carrier='felt';assert.ok(grade(c,alternate,[true,true],guideAnswers).pass);
});
test('anchors and phrase identity detect whole-span changed root, missing tonic and octave tampering',()=>{
 const s=win(c,guide());
 s.b.notes.find(e=>e.bar===14&&e.lane==='root').pitch+=1;
 assert.equal(inspect(c,s).anchors,false);
 s.b.notes=s.b.notes.filter(e=>!(e.bar===15&&e.lane==='lead'));
 assert.equal(inspect(c,s).identity,false);
 const t=win(d,transfer());
 const n=t.a.notes.find(e=>e.bar===12&&e.lane==='lead');n.t+=1;
 assert.equal(inspect(d,t).identity,false);
 assert.ok(!inspect(c,{a:{end:END/2,notes:[]},b:s.b}).pass);
});
