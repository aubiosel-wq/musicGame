import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTrial,getStudy,emptyDraft,update,grade,referencePlan,auditionPlan} from '../src/rehearsal-rubric-model.js';

const letters=['A','B','C','D'];
const author=(trial,tick,relation,atTick,endTick)=>{
  let d=emptyDraft(trial);
  d=update(trial,d,{type:'seam',tick,relation});
  d=update(trial,d,{type:'rest',atTick,endTick});
  return update(trial,d,{type:'lock'});
};
const fill=(trial,d,rows)=>{
  for(const [i,[sf,st,rf,rt]] of rows.entries()){
    d=update(trial,d,{type:'observe',take:letters[i],axis:'seam',finding:sf,tick:st});
    d=update(trial,d,{type:'observe',take:letters[i],axis:'rest',finding:rf,tick:rt});
  }
  return d;
};
const signed={
  guide:{meter:'2/4',step:250,ticks:8,rule:[2,'attack',4,6],voice:60,band:55,bandTick:6,
    ledger:[[[0,2],[2,4]],[[0,4]],[[0,1],[2,5]],[[0,2],[2,4]]],
    bounds:[[0,8],[0,8],[0,8],[0,4]],
    assessments:[['met',2,'met',4],['miss',2,'met',4],['met',2,'miss',4],['met',2,'unknown',5]],
    reference:[[0,2],[2,4]],absentBand:3,
  },
  transfer:{meter:'6/8',step:270,ticks:12,rule:[3,'carry',5,7],voice:55,band:62,bandTick:7,
    ledger:[[[2,6]],[],[[1,5]],[[1,3],[3,5]]],
    bounds:[[0,12],[5,12],[0,12],[0,12]],
    assessments:[['met',3,'miss',5],['unknown',3,'met',5],['met',3,'met',5],['miss',3,'met',5]],
    reference:[[1,5]],absentBand:-1,
  },
};
const played=(p,role)=>p.events.filter(e=>e.role===role);
const rotate=(a,n)=>[...a.slice(n),...a.slice(0,n)];
const bands=p=>Object.entries(p.observed).map(([,v])=>v);
const signature=events=>events.map(e=>[e.atTick,e.endTick]);
const unknown={ready:false,criteria:null,seam:null,rest:null,witness:null,takes:null,passed:false};

test('locking a completely authored rubric precedes every anonymous take; no correctness oracle at lock',()=>{
  const t=createTrial('guide'),d0=emptyDraft(t),p=getStudy(t);
  assert.deepEqual(p.takes,letters);
  assert.equal('rows' in p,false);
  assert.equal('baseOrder' in p,false);
  assert.equal(JSON.stringify(t),'{}');
  assert.equal(auditionPlan(t,d0,'A'),null);
  assert.equal(grade(t,d0).ready,false);
  assert.equal(update(t,d0,{type:'lock'}),null);
  let d=update(t,d0,{type:'seam',tick:1,relation:'attack'});
  assert.equal(update(t,d,{type:'lock'}),null);
  assert.equal(auditionPlan(t,d,'A'),null);
  d=update(t,d,{type:'rest',atTick:3,endTick:7});
  assert.equal(auditionPlan(t,d,'A'),null);
  assert.equal(update(t,d,{type:'observe',take:'A',axis:'seam',finding:'met',tick:1}),null);
  d=update(t,d,{type:'lock'});
  assert.equal(d.locked,true);
  assert.equal(update(t,d,{type:'lock'}),d);
  assert.ok(auditionPlan(t,d,'A'));
  assert.deepEqual(grade(t,d),unknown);
  assert.equal(update(t,d,{type:'seam',tick:2,relation:'attack'}),null);
  assert.equal(update(t,d,{type:'rest',atTick:4,endTick:6}),null);
  assert.equal(auditionPlan(t,{...d},'A'),null);
  assert.equal(grade(createTrial('guide'),d),null);
  assert.equal(getStudy(t),p);
  assert.ok(Object.isFrozen(p.score.notes[0]));
  assert.ok(Object.isFrozen(d.criteria.seam));
});

test('literal original clocks, branches and score envelopes survive all anonymous orderings',()=>{
  for(const [id,o] of Object.entries(signed))for(let order=0;order<4;order++){
    const t=createTrial(id,order),p=getStudy(t),draft=author(t,...o.rule),ref=referencePlan(t);
    assert.deepEqual([p.meter,p.tickMs,p.ticks,p.durationMs],[o.meter,o.step,o.ticks,o.step*o.ticks]);
    assert.deepEqual(signature(played(ref,'ensemble')),o.reference);
    assert.equal(ref.take,null);
    assert.equal(ref.observed,null);
    assert.equal(ref.mode,'reference');
    assert.deepEqual(signature(played(ref,'band')),[[o.bandTick,o.bandTick+1]]);
    assert.equal(played(ref,'band')[0].midi,o.band);
    const ids=rotate([0,1,2,3],order);
    for(const [i,L] of letters.entries()){
      const n=ids[i],a=auditionPlan(t,draft,L),events=played(a,'ensemble');
      assert.equal(a.mode,'take');
      assert.equal(a.take,L);
      assert.equal(a.durationMs,p.durationMs);
      assert.deepEqual(bands(a),o.bounds[n]);
      assert.deepEqual(signature(events),o.ledger[n]);
      for(const e of a.events){
        assert.equal(e.startMs,e.atTick*o.step);
        assert.equal(e.endMs,e.endTick*o.step);
        assert.equal(e.durationMs,e.endMs-e.startMs);
        assert.ok(e.attackMs+e.releaseMs<=e.durationMs);
        assert.ok(e.atTick>=a.observed.atTick&&e.endTick<=a.observed.endTick);
      }
      for(const e of events){
        assert.equal(e.midi,o.voice);
        assert.ok(Math.abs(e.hz-440*2**((o.voice-69)/12))<1e-10);
      }
      if(a.observed.endTick-a.observed.atTick===o.ticks)
        assert.equal(events.reduce((sum,e)=>sum+e.endTick-e.atTick,0),4);
      if(n===o.absentBand)assert.deepEqual(played(a,'band'),[]);
      else assert.deepEqual(played(a,'band'),played(ref,'band'));
    }
    const result=grade(t,fill(t,draft,rotate(o.assessments,order)));
    assert.deepEqual([result.ready,result.criteria.seam,result.criteria.rest,result.seam,result.rest,result.witness,result.passed],
      [true,true,true,true,true,true,true]);
  }
});

test('8880 compiled take comparisons across every possible rubric keep exactly the fixed event plan',()=>{
  let n=0;
  for(const [id,o] of Object.entries(signed)){
    const t=createTrial(id),full=author(t,...o.rule);
    const canonical=letters.map(L=>auditionPlan(t,full,L));
    for(let seam=1;seam<o.ticks;seam++)for(const relation of ['attack','carry']){
      for(let at=0;at<o.ticks;at++)for(let end=at+1;end<=o.ticks;end++){
        const other=author(t,seam,relation,at,end);
        assert.ok(other.locked);
        for(const [i,L] of letters.entries()){
          assert.deepEqual(auditionPlan(t,other,L),canonical[i]);
          n++;
        }
      }
    }
  }
  assert.equal(n,8880);
});

test('correctly applied wrong seam and unsupported evidence do not become passing instruction',()=>{
  const t=createTrial('guide'),o=signed.guide;
  const reverse=author(t,2,'carry',4,6);
  const rows=o.assessments.map(([sf,st,rf,rt])=>[sf==='met'?'miss':'met',st,rf,rt]);
  const g=grade(t,fill(t,reverse,rows));
  assert.deepEqual(g.criteria,{seam:false,rest:true});
  assert.deepEqual([g.seam,g.rest,g.witness,g.passed],[true,true,true,false]);
  assert.deepEqual(auditionPlan(t,reverse,'D'),auditionPlan(t,author(t,...o.rule),'D'));
  const correct=fill(t,author(t,...o.rule),o.assessments);
  const unsupported=update(t,correct,{type:'observe',take:'D',axis:'rest',finding:'met',tick:4});
  assert.equal(grade(t,unsupported).rest,false);
  assert.equal(grade(t,unsupported).seam,true);
  assert.equal(grade(t,unsupported).takes.D.rest.finding,'unknown');
  assert.deepEqual(grade(t,unsupported).takes.D.rest.witnessTicks,[4,5]);
  const badTime=update(t,correct,{type:'observe',take:'C',axis:'rest',finding:'miss',tick:5});
  const badResult=grade(t,badTime);
  assert.deepEqual([badResult.seam,badResult.rest,badResult.witness,badResult.passed],[true,true,false,false]);
});

test('observed collision outweighs incomplete coverage, unknown peer take never infers performance',()=>{
  const t=createTrial('guide'),r=author(t,2,'attack',3,5);
  const rows=[['met',2,'miss',3],['miss',2,'miss',3],['met',2,'miss',3],['met',2,'miss',3]];
  const result=grade(t,fill(t,r,rows));
  assert.equal(result.takes.D.rest.finding,'miss');
  assert.deepEqual(result.takes.D.rest.witnessTicks,[3]);
  assert.equal(result.criteria.rest,false);
  const u=createTrial('transfer'),spec=signed.transfer,valid=fill(u,author(u,...spec.rule),spec.assessments);
  const overclaim=update(u,valid,{type:'observe',take:'B',axis:'seam',finding:'miss',tick:3});
  const report=grade(u,overclaim);
  assert.equal(report.takes.B.seam.finding,'unknown');
  assert.equal(report.takes.B.rest.finding,'met');
  assert.deepEqual([report.seam,report.rest,report.passed],[false,true,false]);
  const observed=auditionPlan(u,valid,'B');
  assert.deepEqual(signature(played(observed,'ensemble')),[]);
  assert.deepEqual(bands(observed),[5,12]);
  assert.deepEqual(signature(played(observed,'band')),[[7,8]]);
});

test('incomplete submissions and malformed actions fail closed',()=>{
  assert.equal(createTrial('__proto__'),null);
  assert.equal(createTrial('guide',4),null);
  assert.equal(createTrial('guide',NaN),null);
  assert.equal(getStudy({}),null);
  assert.equal(emptyDraft({}),null);
  assert.equal(referencePlan({}),null);
  const t=createTrial('transfer'),s=signed.transfer,d=author(t,...s.rule);
  for(const patch of [{type:'observe',take:'F',axis:'rest',finding:'met',tick:5},
    {type:'observe',take:'A',axis:'overall',finding:'met',tick:5},
    {type:'observe',take:'A',axis:'rest',finding:'clean',tick:5},
    {type:'observe',take:'A',axis:'rest',finding:'met',tick:12},
    {type:'observe',take:'A',axis:'rest',finding:'met',tick:'5'},
    {type:'observe',take:'A',axis:'rest',finding:'met',tick:5,proof:true},
    {type:'lock',proof:true}]){
    assert.equal(update(t,d,patch),null);
  }
  assert.equal(auditionPlan(t,d,'clean'),null);
  const partial=fill(t,d,s.assessments.slice(0,3));
  assert.deepEqual(grade(t,partial),unknown);
  const one=update(t,d,{type:'observe',take:'A',axis:'rest',finding:'miss',tick:5});
  assert.equal(update(t,one,{type:'observe',take:'A',axis:'rest',finding:'miss',tick:5}),one);
  assert.ok(Object.isFrozen(auditionPlan(t,one,'B').events[0]));
  assert.ok(Object.isFrozen(auditionPlan(t,one,'B').observed));
});
