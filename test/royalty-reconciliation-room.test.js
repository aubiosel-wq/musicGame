import test from 'node:test';
import assert from 'node:assert/strict';
import {STUDIES,blank,place,editShare,witness,check,receipt,disposition} from '../src/royalty-reconciliation-room-model.js';
const fixtures={
 guide:{A01:['p1-work',72,48],A02:['p1-master',150,50],A03:['p2-work',90,60],A04:['dup'],A05:['p2-master',135,45],A06:['hold']},
 transfer:{B01:['hold'],B02:['dup'],B03:['p1-master',126,54],B04:['p2-work',70,70],B05:['p1-work',90,90],B06:['p2-master',154,66]},
};
const table=(name,request='mapping')=>{
 const b=STUDIES[name];let d=blank(b);
 for(const [id,[v,x,y]] of Object.entries(fixtures[name])){
  d=place(b,d,id,v);
  if(x!==undefined){d=editShare(b,d,id,0,x);d=editShare(b,d,id,1,y);}
 }
 return witness(b,d,name==='guide'?'A06':'B01',request);
};
test('independent bank controls conserve both cash and checked raw intake with different period amounts',()=>{
 const a=check(STUDIES.guide,table('guide')),b=check(STUDIES.transfer,table('transfer'));
 assert.equal(a.pass,true);assert.equal(b.pass,true);
 assert.deepEqual(a.ledger.totals,{bank:720,posted:650,held:70,excluded:200});assert.equal(a.ledger.raw,920);
 assert.deepEqual(b.ledger.totals,{bank:810,posted:720,held:90,excluded:180});assert.equal(b.ledger.raw,990);
 assert.deepEqual(b.ledger.periods,{p1:{bank:360,posted:360,held:0,excluded:180},p2:{bank:450,posted:360,held:90,excluded:0}});
});
test('same title and amount but distinct tickets are not duplicate, and differing intake does not split a repeated ticket',()=>{
 const b=STUDIES.transfer,n=id=>b.lines.find(l=>l.id===id);
 assert.equal(n('B03').title,n('B05').title);assert.equal(n('B03').amount,n('B05').amount);assert.notEqual(n('B03').ticket,n('B05').ticket);
 assert.equal(disposition(b,n('B03')).route,'p1-master');
 assert.equal(n('B02').ticket,n('B05').ticket);assert.notEqual(n('B02').intake,n('B05').intake);
 assert.equal(disposition(b,n('B02')).route,'dup');
 const bad=check(b,place(b,table('transfer'),'B03','dup'));
 assert.equal(bad.rows.find(r=>r.id==='B03').route,false);
 assert.equal(bad.periodBalances,false);
 let swapped=place(b,table('transfer'),'B05','dup');
 swapped=place(b,swapped,'B02','p1-work');swapped=editShare(b,swapped,'B02',0,90);swapped=editShare(b,swapped,'B02',1,90);
 const sameTotal=check(b,swapped);assert.equal(sameTotal.periodBalances,true);assert.equal(sameTotal.allBalances,true);
 assert.equal(sameTotal.rows.find(r=>r.id==='B02').route,false);assert.equal(sameTotal.rows.find(r=>r.id==='B05').route,false);
 assert.equal(sameTotal.pass,false);assert.equal(receipt(b,swapped),null);
});
test('correct totals alone do not validate ratios or cross-pool movements; unresolved remains unallocated',()=>{
 const b=STUDIES.transfer;
 let d=table('transfer');d=editShare(b,d,'B03',0,120);d=editShare(b,d,'B03',1,60);
 assert.equal(check(b,d).periodBalances,true);assert.equal(check(b,d).pass,false);
 d=place(b,table('transfer'),'B03','p1-work');d=editShare(b,d,'B03',0,90);d=editShare(b,d,'B03',1,90);
 assert.equal(check(b,d).periodBalances,true);assert.equal(check(b,d).rows.find(r=>r.id==='B03').route,false);
 d=place(b,table('transfer'),'B01','p2-master');d=editShare(b,d,'B01',0,63);d=editShare(b,d,'B01',1,27);
 assert.equal(check(b,d).periodBalances,true);assert.equal(check(b,d).witnessOk,false);assert.equal(receipt(b,d),null);
 assert.equal(editShare(b,table('transfer'),'B03',0,2.5).rows.B03.shares[0],126);
 assert.equal(check(b,witness(b,table('transfer'),'B01','title')).witnessOk,false);
});
test('two evidence requests preserve an unresolved hold and record canonical source through immutable IDs',()=>{
 const b=STUDIES.transfer;
 for(const request of ['mapping','corrected']){
  const r=receipt(b,table('transfer',request));
  assert.ok(r?.unmatched.notResolved);assert.equal(r.unmatched.row,'B01');
  assert.deepEqual(r.rows.find(x=>x.id==='B01').shares,[null,null]);
  assert.equal(r.rows.find(x=>x.id==='B01').vault,'hold');
  assert.equal(r.rows.find(x=>x.id==='B02').canonicalSourceRow,'B05');
  assert.equal(r.rows.find(x=>x.id==='B02').ticket,'F11');
  assert.equal(r.rows.find(x=>x.id==='B02').intake,'p2');
  assert.equal(r.rows.find(x=>x.id==='B02').period,'p1');
 }
 assert.notEqual(receipt(b,table('transfer','mapping')).unmatched.verificationRequested,
  receipt(b,table('transfer','corrected')).unmatched.verificationRequested);
});
