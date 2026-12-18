import test from'node:test';import assert from'node:assert/strict';
import{CASES,freshPlan,auditHandoff,exportPractice}from'../src/release-handoff-model.js';
const make=(k,where,backup)=>{
 const c=CASES[k],p=freshPlan(c);
 for(const [id,at]of Object.entries(where)){if(typeof at==='number')p.tasks[id].at=at;else p.tasks[id]=at;}
 p.backup={...p.backup,...backup};p.sources={master:c.version,stems:c.version};
 for(const t of c.contributors)p.credits[t.id]=t.role;return p;
};
const guides=[
 [{ingest:0,credits:1,mix:1,master:2,stems:3,pack:5},{at:4,lane:'studio'}],
 [{ingest:0,credits:1,mix:1,master:4,stems:2,pack:5},{at:2,lane:'studio'}],
 [{ingest:0,credits:1,mix:1,master:2,stems:3,pack:4},{at:3,lane:'reserve'}]
];
const transfers=[
 [{ingest:0,credits:1,mix:1,master:2,stems:3,proof:5,pack:6},{at:4,lane:'studio'}],
 [{ingest:0,credits:1,mix:1,master:2,stems:3,proof:3,pack:4},{at:2,lane:'reserve'}]
];
test('the guide admits different valid master/stem orderings and a reserve-priced shorter schedule',()=>{
 const cases=guides.map(([a,b])=>make('guide',a,b)),score=cases.map(p=>auditHandoff(CASES.guide,p));
 assert.ok(score.every(r=>r.pass));assert.ok(cases[0].tasks.master.at<cases[0].tasks.stems.at);
 assert.ok(cases[1].tasks.master.at>cases[1].tasks.stems.at);
 assert.equal(score[0].stress.spend,76);assert.equal(score[2].stress.spend,85);
 assert.ok(score[2].stress.margin>score[0].stress.margin);
});
test('held-out adds a proof dependency, shifts outage target/window, and accepts speed-vs-cost tradeoff',()=>{
 const c=CASES.transfer,p=transfers.map(([a,b])=>make('transfer',a,b));
 assert.equal(c.outage.target,'master');assert.notEqual(c.outage.start,CASES.guide.outage.start);
 const s=p.map(x=>auditHandoff(c,x));assert.ok(s.every(x=>x.pass));
 assert.equal(s[0].stress.spend,94);assert.equal(s[1].stress.spend,104);assert.ok(s[1].stress.margin>s[0].stress.margin);
 const noProof=make('transfer',transfers[0][0],transfers[0][1]);noProof.tasks.proof.at=null;
 assert.ok(auditHandoff(c,noProof).base.problems.some(x=>x.code==='dependency'&&x.ids.join(',')==='pack,proof'));
});
test('a schedule cannot rescue stale or mismatched mock version references and incorrect roles',()=>{
 const c=CASES.transfer,p=make('transfer',...transfers[0]);p.sources.stems='NA-C3';p.credits.b='writer';
 const r=auditHandoff(c,p);assert.ok(r.base.pass&&r.stress.pass);assert.deepEqual(r.source,{master:true,stems:false});assert.equal(r.credit[2],false);
 assert.equal(r.pass,false);assert.equal(exportPractice(c,p),null);
});
test('detects unmet prerequisite, shared engineer overlap, missed cutoff and unstaffed window separately',()=>{
 const p=make('guide',...guides[0]);p.tasks.mix.at=0;p.tasks.master.at=3;p.tasks.pack.at=7;p.tasks.credits.at=-1;
 const r=auditHandoff(CASES.guide,p);
 for(const k of ['dependency','overlap','deadline','staffed-window'])assert.ok(r.base.problems.some(x=>x.code===k),k);
});
test('outage shifts only the named task; adding both premium routes may safely fail budget',()=>{
 const c=CASES.transfer,p=make('transfer',...transfers[1]);p.backup={at:2,lane:'studio'};
 let r=auditHandoff(c,p);assert.ok(r.base.pass&&!r.stress.pass&&r.stress.problems.some(x=>x.code==='outage'));
 p.backup={at:2,lane:'reserve'};p.tasks.stems.lane='reserve';
 r=auditHandoff(c,p);assert.ok(r.base.pass&&r.stress.spend>c.budget&&r.stress.problems.some(x=>x.code==='budget'));
 assert.deepEqual(r.stress.table.filter(x=>x.id!=='master'),r.base.table.filter(x=>x.id!=='master'));
});
test('practice export is denied for incomplete plans and contains no release permission or real assets',()=>{
 const c=CASES.guide,p=make('guide',...guides[2]);assert.equal(exportPractice(c,freshPlan(c)),null);
 const m=exportPractice(c,p);assert.equal(m.simulation,true);assert.equal(m.releaseAuthorized,false);
 assert.equal(m.schema,'overtone.practice.release-handoff.1');assert.equal(m.delivery.length,2);assert.match(m.delivery[1].ref,/WG-R2.*mock reference/);
 assert.equal(m.contingency.rescheduled,'stems');assert.equal(m.baseline.length,6);
 assert.equal(m.checks.contingencyCredits,85);
});
