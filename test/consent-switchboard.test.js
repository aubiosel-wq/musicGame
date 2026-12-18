import test from 'node:test';import assert from 'node:assert/strict';
import{CASES,assessable,controllingEvidence,byPart,freshDesk,evaluateDesk,clipTime}from'../src/consent-switchboard-model.js';
const a=(k,id)=>assessable(CASES[k],id);
const correct=c=>Object.fromEntries(c.parts.map(p=>[p.id,assessable(c,p.id)]));
test('fictional guide routes public, restricted, archives, embargo, withdrawal and uncertainty distinctly',()=>{
 const expected={
  G1:['public','scoped',['G-01']],G2:['restricted','limited',['G-01','G-02']],G3:['archive','limited',['G-03']],
  G4:['hold','embargo',['G-04']],G5:['withdraw','withdrawn',['G-01','G-06']],G6:['hold','overlap',['G-01']]
 };
 for(const [id,[route,finding,proof]]of Object.entries(expected))assert.deepEqual(a('guide',id),{route,finding,proof});
});
test('held-out checks the older permissive consent, effective narrower scope and future permissive version',()=>{
 const c=CASES.transfer;
 assert.deepEqual(a('transfer','T1'),{route:'restricted',finding:'limited',proof:['T-01','T-03']});
 assert.deepEqual(controllingEvidence(c,byPart(c,'T1')).current.map(d=>d.id),['T-01','T-03']);
 assert.equal(c.docs.find(d=>d.id==='T-04').date,'2032-09-18');
 const p=correct(c);p.T1.route='public';p.T1.proof=['T-01','T-02','T-04','T-12'];const r=evaluateDesk(c,p).rows[0];
 assert.equal(r.route,false);assert.equal(r.finding,true);assert.equal(r.proof,false);
});
test('identity uncertainty and coequal contradictory signatures are unlike an embargo',()=>{
 const c=CASES.transfer;
 assert.deepEqual(a('transfer','T2'),{route:'hold',finding:'overlap',proof:['T-05']});
 assert.deepEqual(a('transfer','T3'),{route:'hold',finding:'conflict',proof:['T-07','T-08']});
 assert.deepEqual(a('transfer','T4'),{route:'hold',finding:'embargo',proof:['T-06','T-09']});
 const p=correct(c);p.T2.finding='embargo';p.T3.proof=['T-08'];p.T4.finding='conflict';
 const r=evaluateDesk(c,p);assert.equal(r.correct,3);assert.ok(r.rows.slice(1,4).every(x=>x.route&&!x.pass));
});
test('a coordinator cannot substitute for a participant’s missing or withdrawn consent',()=>{
 const c=CASES.transfer;
 assert.deepEqual(a('transfer','T6'),{route:'withdraw',finding:'withdrawn',proof:['T-01','T-11']});
 const removed={...c,docs:c.docs.filter(d=>d.person!=='ta')};assert.deepEqual(assessable(removed,'T5'),{route:'hold',finding:'missing',proof:[]});
 assert.equal(assessable({...c,asOf:'2032-10-01'},'T4').finding,'embargo');
});
test('scope is segment-specific, positive excerpt is exact, and both sets start unfilled',()=>{
 const c=CASES.transfer,p=byPart(c,'T5');
 assert.equal(clipTime(p),'00:47–00:58');assert.deepEqual(a('transfer','T5'),{route:'public',finding:'scoped',proof:['T-10']});
 for(const k of Object.keys(CASES)){const c=CASES[k];assert.equal(evaluateDesk(c,freshDesk(c)).correct,0);assert.equal(evaluateDesk(c,correct(c)).correct,6);}
 assert.ok(c.parts.every((p,i)=>p.people.every(w=>!(w in CASES.guide.people))));
});
test('contextually conservative choice and unrelated paperwork do not satisfy this routing brief',()=>{
 const c=CASES.transfer,p=correct(c);
 p.T5.route='archive';p.T6.proof.push('T-06');
 const r=evaluateDesk(c,p);assert.equal(r.correct,4);assert.equal(r.rows[4].route,false);assert.equal(r.rows[4].proof,true);
 assert.equal(r.rows[5].route,true);assert.equal(r.rows[5].proof,false);
});
