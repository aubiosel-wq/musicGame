import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,preview,grade,settleContract} from '../src/live-settlement-model.js';

const signed={
 guide:{faceCents:160000,refundCents:12500,feesCents:14000,costCents:47500,holdCents:12500,excludedCents:9100,
  netCents:100000,shareCents:65000,guaranteeCents:60000,payoutCents:65000,paidIssued:60,refunded:5,
  paidOutstanding:55,compIssued:8,paidScans:52,compScans:6,admitted:58,postedCount:10},
 transfer:{faceCents:152000,refundCents:22000,feesCents:12600,costCents:50000,holdCents:8000,excludedCents:11300,
  netCents:80000,shareCents:56000,guaranteeCents:65000,payoutCents:65000,paidIssued:60,refunded:10,
  paidOutstanding:50,compIssued:10,paidScans:37,compScans:7,admitted:44,postedCount:10},
};
const placements={
 'front-sales':'face','balcony-sales':'face','front-refund':'refund','platform-fees':'fees',
 'comp-issued':'comp','door-scan':'admissions','stage-approved':'eligible','crew-approved':'eligible',
 'pending-claim':'hold','other-event':'excluded',
};
const branch={guide:'split',transfer:'guarantee'};
const enter=station=>({type:'enter',station});
const take=recordId=>({type:'collect',recordId});
const post=(recordId,lane)=>({type:'post',recordId,lane});
const clear=recordId=>({type:'clear',recordId});
const choose=value=>({type:'chooseBranch',value});
function doAll(id,d,...actions){
 for(const a of actions){d=update(id,d,a);assert.ok(d,JSON.stringify(a));}
 return d;
}
function build(id,postMap=placements,selected=branch[id],visitOrder=['door','claims','ticket']){
 const s=getStudy(id);let d=emptyDraft(id);
 for(const station of visitOrder){
  const at=s.records.filter(r=>r.source===station);
  d=doAll(id,d,enter(station),...at.map(r=>take(r.id)),enter('foyer'));
 }
 for(const station of ['claims','ticket','door']){
  const laneIds=s.lanes.filter(l=>l.station===station).map(l=>l.id);
  d=doAll(id,d,enter(station),...Object.entries(postMap).filter(([,l])=>laneIds.includes(l))
    .map(([id,l])=>post(id,l)),enter('foyer'));
 }
 return doAll(id,d,enter('close'),choose(selected));
}
test('public lot origins and signed currency-independent ledgers; equal payouts take opposite branches',()=>{
 for(const id of Object.keys(signed)){
  const s=getStudy(id),d=build(id);
  assert.equal(s.records.length,10);
  assert.equal(new Set(s.records.map(r=>r.id)).size,10);
  assert.deepEqual(s.stations[0].next,['ticket','door','claims','close']);
  assert.deepEqual(s.branchOptions.map(x=>x.id),['guarantee','split']);
  assert.ok(Object.isFrozen(s.policy)&&Object.isFrozen(s.records[0]));
  assert.ok(s.records.every(r=>!Object.hasOwn(r,'expectedLane')));
  const refund=s.records.find(x=>x.id==='front-refund'),sale=s.records.find(x=>x.id===refund.purchaseId);
  assert.equal(refund.showId,sale.showId);assert.equal(refund.unitCents,sale.unitCents);
  assert.equal(refund.amountCents,refund.quantity*sale.unitCents);
  assert.equal(s.records.find(r=>r.id==='comp-issued').amountCents,0);
  const p=preview(id,d);
  assert.deepEqual(p,signed[id]);
  assert.ok(!Object.hasOwn(p,'branch')&&!Object.hasOwn(p,'expectedBranch'));
  assert.deepEqual(grade(id,d),{complete:true,routingCorrect:true,branchCorrect:true,
   wrongRecordIds:[],incompleteRecordIds:[],observed:signed[id],passed:true});
  const other=d.branch==='split'?'guarantee':'split',onlyCorrectMoney=build(id,placements,other,['ticket','claims','door']);
  assert.deepEqual(preview(id,onlyCorrectMoney),p);
  assert.equal(grade(id,onlyCorrectMoney).branchCorrect,false);
  assert.equal(grade(id,onlyCorrectMoney).passed,false);
 }
 assert.equal(signed.guide.payoutCents,signed.transfer.payoutCents);
 assert.notEqual(branch.guide,branch.transfer);
 assert.notDeepEqual(getStudy('guide').records.map(r=>r.id),getStudy('transfer').records.map(r=>r.id));
});

test('both sales and fees can be posted once; wrong fee subtraction flips guide but guarantee masks transfer',()=>{
 for(const [id,mistake] of Object.entries({guide:[86000,55900,60000],transfer:[67400,47180,65000]})){
  const d=build(id,{...placements,'platform-fees':'refund'});
  const p=preview(id,d);
  assert.deepEqual([p.netCents,p.shareCents,p.payoutCents],mistake);
  assert.equal(p.admitted,signed[id].admitted);
  assert.equal(p.feesCents,0);
  assert.equal(p.refunded,signed[id].refunded);
  assert.deepEqual(grade(id,d).wrongRecordIds,['platform-fees']);
  assert.equal(grade(id,d).passed,false);
 }
 const id='guide',d0=emptyDraft(id);
 const d=doAll(id,d0,enter('ticket'),take('front-refund'),post('front-refund','refund'));
 assert.equal(update(id,d,post('front-refund','refund')),d);
 assert.equal(preview(id,d).refundCents,12500);
 assert.equal(preview(id,doAll(id,d,clear('front-refund'))).refundCents,0);
 assert.equal(preview(id,d).postedCount,1);
});

test('81 expense allocations per scenario: exact cash is not provenance and correct approval cannot cross shows',()=>{
 const receipts=['stage-approved','crew-approved','pending-claim','other-event'];
 const windows=['eligible','hold','excluded'];
 for(const id of Object.keys(signed)){
  let cases=0,ties=0,approved=0;
  for(const a of windows)for(const b of windows)for(const c of windows)for(const e of windows){
   const route={...placements,...Object.fromEntries([a,b,c,e].map((v,i)=>[receipts[i],v]))};
   const g=grade(id,build(id,route));
   cases++;
   if(g.observed.netCents===signed[id].netCents)ties++;
   if(g.passed)approved++;
   if(a==='eligible'&&b==='hold'&&c==='eligible'&&e==='excluded'){
    assert.deepEqual(g.observed,signed[id]);
    assert.deepEqual([...g.wrongRecordIds].sort(),['crew-approved','pending-claim']);
    assert.equal(g.branchCorrect,true);
    assert.equal(g.passed,false);
   }
  }
  assert.deepEqual([cases,ties,approved],[81,8,1]);
  const wronglySigned=grade(id,build(id,{...placements,'other-event':'eligible'}));
  assert.equal(wronglySigned.observed.costCents,signed[id].costCents+signed[id].excludedCents);
  assert.deepEqual(wronglySigned.wrongRecordIds,['other-event']);
 }
});

test('do not infer sold or admitted patrons from issued passes or correct cash',()=>{
 for(const id of Object.keys(signed)){
  const p=preview(id,build(id,{...placements,'comp-issued':'admissions','door-scan':'comp'}));
  assert.equal(p.admitted,0);
  assert.equal(p.compIssued,0);
  assert.equal(p.payoutCents,65000);
  const correct=preview(id,build(id));
  assert.equal(correct.admitted,correct.paidScans+correct.compScans);
  assert.notEqual(correct.admitted,correct.paidIssued+correct.compIssued);
  assert.notEqual(correct.admitted,correct.paidOutstanding+correct.compIssued);
 }
});

test('explicit stations, collection, idempotent posting, close-only check and retired drafts',()=>{
 const id='guide',d0=emptyDraft(id);
 assert.equal(getStudy('__proto__'),null);
 assert.equal(emptyDraft('constructor'),null);
 assert.equal(grade(id,d0),null);
 assert.equal(update(id,d0,choose('split')),null);
 const ticket=doAll(id,d0,enter('ticket'));
 assert.equal(update(id,ticket,enter('claims')),null);
 assert.equal(update(id,ticket,take('door-scan')),null);
 assert.equal(update(id,ticket,post('front-sales','face')),null);
 let d=doAll(id,ticket,take('front-sales'));
 assert.equal(update(id,d,take('front-sales')),d);
 assert.equal(preview(id,d).faceCents,0);
 d=doAll(id,d,post('front-sales','face'));
 assert.equal(preview(id,d).faceCents,100000);
 assert.equal(update(id,d,post('front-sales','eligible')),null);
 assert.equal(update(id,d,post('front-sales','face')),d);
 const foyer=doAll(id,d,enter('foyer'));
 assert.equal(update(id,foyer,clear('front-sales')),null);
 const claims=doAll(id,foyer,enter('claims'),post('front-sales','eligible'));
 assert.equal(preview(id,claims).faceCents,0);
 assert.equal(preview(id,claims).costCents,100000);
 assert.equal(preview(id,claims).postedCount,1);
 assert.equal(preview(id,doAll(id,claims,clear('front-sales'))).postedCount,0);
 const last=doAll(id,claims,enter('foyer'),enter('close'),choose('split'));
 const g=grade(id,last);
 assert.equal(g.complete,false);assert.equal(g.passed,false);assert.equal(g.incompleteRecordIds.length,9);
 assert.equal(preview('transfer',last),null);assert.equal(preview(id,{...last}),null);
 assert.equal(update(id,last,{type:'post',recordId:'__proto__',lane:'eligible'}),null);
 assert.equal(update(id,last,{...choose('split'),proof:true}),null);
 assert.equal(update(id,last,choose('both')),null);
 assert.deepEqual(emptyDraft(id),d0);assert.ok(Object.isFrozen(last.lanes));
});

test('contract floor and ties use exact cents and never give a negative percentage',()=>{
 assert.deepEqual(settleContract(400,5000,200),{shareCents:200,guaranteeCents:200,branch:'guarantee',payoutCents:200});
 assert.deepEqual(settleContract(3,5000,0),{shareCents:1,guaranteeCents:0,branch:'split',payoutCents:1});
 assert.deepEqual(settleContract(-1,7000,20),{shareCents:0,guaranteeCents:20,branch:'guarantee',payoutCents:20});
 assert.equal(settleContract(Number.MAX_SAFE_INTEGER,9999,0).shareCents,Number(BigInt(Number.MAX_SAFE_INTEGER)*9999n/10000n));
 for(const args of [[NaN,6500,1],[1.5,65,0],[1,10001,0],[1,6500,-1]])
  assert.equal(settleContract(...args),null);
});
