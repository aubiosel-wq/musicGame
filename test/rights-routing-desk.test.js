import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,blank,assess,inspect,sample} from '../src/rights-routing-desk-model.js';
const solutions=[
 {work:{doc:'W07-1',reason:'covered'},master:{doc:'R07-2',reason:'use'},route:'hold'},
 {work:{doc:'W18-2',reason:'covered'},master:{doc:'R18-1',reason:'date'},route:'hold'},
 {work:{doc:'W29-1',reason:'region'},master:{doc:'R29-2',reason:'covered'},route:'hold'},
 {work:{doc:'W41-2',reason:'covered'},master:{doc:'R41-1',reason:'covered'},route:'advance'},
];
test('works and master permissions stay independent in four counterbalanced scenarios',()=>{
 for(const [i,c] of CASES.entries()){
  const a=solutions[i],res=assess(c,a);
  assert.equal(res.pass,true);
  assert.equal(res.expectedRoute,a.route);
  assert.equal(assess(c,{...a,route:a.route==='hold'?'advance':'hold'}).pass,false);
  for(const layer of ['work','master']){
   const b={...a,[layer]:{...a[layer],doc:layer==='work'?a.master.doc:a.work.doc}};
   assert.equal(assess(c,b).layers[layer].evidenceOk,false);
   assert.equal(assess(c,b).pass,false);
  }
 }
 assert.equal(assess(CASES[0],blank()).pass,false);
});
test('covering a different take, mention of attribution or matching identity do not transfer permission',()=>{
 const c=CASES[0],m=c.docs.master[0];
 assert.equal(inspect(m,c.request,'master').matched,false);
 assert.deepEqual(inspect(m,{...c.request,master:'R07-A'},'master'),{matched:true,gaps:[]});
 assert.equal(inspect(c.docs.work[1],c.request,'work').matched,false);
 assert.equal(inspect(c.docs.work[0],{...c.request,master:'W07'},'master').matched,false);
 const sameAuthor=CASES[1];
 assert.deepEqual(inspect(sameAuthor.docs.master[0],sameAuthor.request,'master').gaps,['date']);
 assert.deepEqual(inspect(sameAuthor.docs.work[1],sameAuthor.request,'work').gaps,[]);
 const last=CASES[3],end=last.docs.master[0].to;
 assert.deepEqual(inspect(last.docs.master[0],{...last.request,date:end},'master').gaps,[]);
 assert.deepEqual(inspect(last.docs.master[0],{...last.request,date:'2027-10-01'},'master').gaps,['date']);
 const noAuthority={...c,docs:{...c.docs,master:[m]}};
 assert.equal(assess(noAuthority,blank()).expectedRoute,'hold');
 assert.equal(assess(noAuthority,blank()).layers.master.expected,'missing');
});
test('illustrative audio pairs preserve melodic identity while their rendered takes differ',()=>{
 for(const c of CASES){
  const a=sample(c,'A'),b=sample(c,'B');
  assert.equal(a.length,6);assert.equal(b.length,6);
  assert.deepEqual(a.map(n=>[n.hz,n.time]),b.map(n=>[n.hz,n.time]));
  assert.notDeepEqual(a,b);
 }
 assert.notDeepEqual(sample(CASES[0],'A'),sample(CASES[1],'A'));
 assert.deepEqual(sample(CASES[0],'absent'),[]);
});
