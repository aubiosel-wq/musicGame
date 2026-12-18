import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,END,PARTS,publicMeta,nameOf,neighbors,position,emptyDraft,addVisit,undoDraft,grade,auditionPlan}
  from '../src/score-roadmap-promenade-model.js';

// Signed original design independently transcribed here: the model has no
// canonical visit vector; these expected visits are test-side fixtures.
const GUIDE=[1,2,3,4,2,3,5,6,7,8,6,7,9,END];
const TRANSFER=[21,22,23,24,25,23,24,26,27,28,22,23,24,26,27,29,30,END];
const GUIDE_SWAP=[1,2,3,5,2,3,4,6,7,8,6,7,9,END];
const TRANSFER_SWAP=[21,22,23,24,26,23,24,25,27,28,22,23,24,26,27,29,30,END];
const WRONG_RETURN=[21,22,23,24,25,23,24,26,27,28,22,23,24,25,27,29,30,END];
const GUIDE_ROUTES={correct:GUIDE,swapped:GUIDE_SWAP};
const TRANSFER_ROUTES={correct:TRANSFER,swapped:TRANSFER_SWAP};
function traverse(c,bars){
  let d=emptyDraft(c);
  assert.equal(d.visits[0],bars[0]);
  for(const to of bars.slice(1)){
    const x=addVisit(c,d,to);
    assert.equal(x.ok,true,[c,d.visits.at(-1),to,x.reason].join(':'));
    assert.deepEqual(x.edge,neighbors(c,d.visits.at(-1)).find(e=>e.to===to));
    d=x.draft;
  }
  return d;
}
const tone=n=>n.kind==='tone';
const tickAttack=(p,at)=>p.events.filter(e=>tone(e)&&e.startTick===at).map(e=>[e.part,e.midi]);
const clickSound=n=>[n.startTick,n.endTick,n.start,n.end,n.hz,n.accent];
const bag=x=>x.filter(Number.isInteger).sort((a,b)=>a-b);
const fullClick=r=>r.events.filter(n=>n.kind==='click').map(clickSound);
const close=(a,b)=>Math.abs(a-b)<1e-8;

test('public score preserves real printed symbols, keys, staves and explicit local rests with no trace or grader fields',()=>{
  assert.deepEqual(PARTS.map(p=>[p.id,p.clef]),[['upper','treble'],['lower','bass']]);
  for(const [c,meter,key,step,bpm,len,limit,n] of [['guide','2/4','C major',400,75,4,18,9],['transfer','3/4','F major',300,100,6,22,10]]){
    const p=publicMeta(c);
    assert.strictEqual(publicMeta(CASES[c]),p);
    assert.deepEqual([p.meter,p.key,p.tickMillis,p.bpm,p.barTicks,p.barVisitCap,p.bars.length],[meter,key,step,bpm,len,limit,n]);
    for(const forbidden of ['canonical','phaseEdges','foils','expected','grade','returnPolicy'])assert.equal(Object.hasOwn(p,forbidden),false);
    for(const b of p.bars){
      assert.equal(b.ticks,len);
      for(const part of PARTS){
        const ns=b.notes[part.id];
        let t=0;
        for(const r of ns){
          assert.equal(t,r.at);
          assert.ok(r.duration>0);
          assert.equal(r.rest,r.midi===null);
          t+=r.duration;
        }
        assert.equal(t,b.ticks);
      }
    }
    assert.throws(()=>{p.bars[0].notes.upper[0].at=17;},TypeError);
  }
  const g=CASES.guide.bars, h=CASES.transfer.bars;
  assert.deepEqual(g.find(b=>b.id===4).marks.map(m=>[m.where,m.kind,m.target]),[['above','ending','1'],['right','backwardRepeat','R']]);
  assert.equal(g.find(b=>b.id===6).marks[0].kind,'segno');
  assert.equal(h.find(b=>b.id===22).marks[0].kind,'segno');
  assert.equal(h.find(b=>b.id===23).marks[0].kind,'forwardRepeat');
  assert.match(h.find(b=>b.id===28).marks[0].text,/回程不反复.*第 2 结尾/);
  assert.deepEqual(g.find(b=>b.id===7).notes.upper.at(-1),{id:'7-upper-2',at:3,duration:1,midi:null,note:null,rest:true});
  assert.equal(h.find(b=>b.id===24).notes.upper.at(-1).note,'B♭4');
  assert.equal(nameOf(46),'B♭2');
});

test('world choices remain phase-neutral and actual projected endpoints are continuous',()=>{
  assert.deepEqual(neighbors('guide',3).map(e=>e.to),[4,5]);
  assert.deepEqual(neighbors('transfer',24).map(e=>e.to),[25,26]);
  assert.deepEqual(neighbors('transfer',27).map(e=>e.to),[28,29]);
  const edge=neighbors('transfer',28)[0];
  assert.equal(edge.id,'28>22');
  assert.deepEqual(edge.points,[[2.65,-1.25],[1.6,-3.5],[-4.9,-3.5],[-5.5,.5]]);
  assert.deepEqual(position(edge,0),CASES.transfer.points[28]);
  assert.deepEqual(position(edge,1),CASES.transfer.points[22]);
  let approximate=0,last=position(edge,0);
  for(let i=1;i<=240;i++){
    const now=position(edge,i/240);
    const step=Math.hypot(now[0]-last[0],now[1]-last[1]);
    assert.ok(step>0&&step<=edge.length/240+1e-9);
    approximate+=step;
    last=now;
  }
  assert.ok(approximate>edge.length-.05&&approximate<=edge.length+1e-9);
  assert.deepEqual(neighbors('guide',END),[]);
});

for(const [c,bars,ticks,dur,beats,attacks] of [
  ['guide',GUIDE,52,20.8,26,50],['transfer',TRANSFER,102,30.6,51,73],
])test(c+': real visited route qualifies, End adds no measure, and all two-part starts/ends land exactly',()=>{
  const d=traverse(c,bars),p=auditionPlan(c,d,{click:true});
  assert.ok(d.ended);
  assert.deepEqual(grade(c,d),{pass:true,checks:{physical:true,finish:true,volta:true,ds:true,coda:true,order:true},issue:null});
  assert.equal(p.ticks,ticks);assert.equal(p.seconds,dur);
  assert.deepEqual(p.visits.map(v=>v.bar),bars.slice(0,-1));
  assert.deepEqual(p.visits.map(v=>[v.startTick,v.endTick]),p.visits.map((_,i)=>[i*CASES[c].barTicks,(i+1)*CASES[c].barTicks]));
  const hits=p.events.filter(tone),clicks=p.events.filter(n=>!tone(n));
  assert.equal(hits.length,attacks);assert.equal(clicks.length,beats);
  assert.deepEqual(clicks.map(x=>x.startTick),Array.from({length:beats},(_,i)=>i*2));
  for(const v of p.visits){
    const notes=CASES[c].bars.find(b=>b.id===v.bar).notes;
    for(const voice of PARTS.map(x=>x.id)){
      const heard=hits.filter(n=>n.visit===v.index&&n.part===voice);
      assert.deepEqual(heard.map(n=>[n.startTick-v.startTick,n.endTick-n.startTick,n.midi]),
        notes[voice].filter(r=>!r.rest).map(r=>[r.at,r.duration,r.midi]));
      assert.ok(heard.every(n=>n.start>=0&&n.start<n.end&&n.end<=p.seconds));
    }
  }
  const dupeHits=hits.filter(n=>n.id);
  assert.equal(new Set(dupeHits.map(n=>n.id)).size,hits.length);
  assert.equal(addVisit(c,d,bars[0]).reason,'ended');
  assert.deepEqual(undoDraft(c,d),{visits:d.visits,ended:false});
  assert.equal(grade(c,undoDraft(c,d)).issue.code,'missing-end');
});

for(const [c,r,tick,time,want,wrong] of [
  ['guide',GUIDE_ROUTES,12,4.8,[59,43],[60,48]],['transfer',TRANSFER_ROUTES,24,7.2,[67,48],[69,53]],
])test(c+': same physical visits as a multiset and same beats, counts and duration still sound wrong in both parts',()=>{
  assert.deepEqual(bag(r.correct),bag(r.swapped));
  const good=traverse(c,r.correct),bad=traverse(c,r.swapped);
  const a=auditionPlan(c,good,{click:true}),b=auditionPlan(c,bad,{click:true});
  assert.equal(a.ticks,b.ticks);assert.equal(a.seconds,b.seconds);assert.equal(a.events.length,b.events.length);
  assert.deepEqual(fullClick(a),fullClick(b));
  assert.deepEqual(a.events.filter(n=>n.startTick<tick),b.events.filter(n=>n.startTick<tick));
  assert.deepEqual(tickAttack(a,tick),[['upper',want[0]],['lower',want[1]]]);
  assert.deepEqual(tickAttack(b,tick),[['upper',wrong[0]],['lower',wrong[1]]]);
  assert.ok(b.events.filter(n=>tone(n)&&n.startTick===tick).every(n=>n.start===time));
  assert.notDeepEqual(a.events.filter(n=>tone(n)&&n.startTick===tick).map(n=>n.hz),
    b.events.filter(n=>tone(n)&&n.startTick===tick).map(n=>n.hz));
  const receipt=grade(c,bad);
  assert.equal(receipt.pass,false);assert.equal(receipt.checks.physical,true);assert.equal(receipt.checks.finish,true);
  assert.equal(receipt.checks.volta,false);assert.equal(receipt.issue.code,'first-ending');assert.equal(receipt.issue.atTick,tick);
  assert.ok(!Object.hasOwn(receipt.issue,'expected'));
});

test('second-ending-on-D.S.-return is this separate edition only and cannot be swapped by equal-duration alternate',()=>{
  const chosen=traverse('transfer',WRONG_RETURN),legal=traverse('transfer',TRANSFER);
  const r=grade('transfer',chosen);
  assert.deepEqual(r.issue,{code:'printed-return-use-second',from:24,actual:25,atTick:78,phase:'ds-return'});
  assert.equal(r.checks.ds,true);assert.equal(r.checks.volta,false);assert.equal(r.checks.coda,null);
  const a=auditionPlan('transfer',legal,{click:true}),b=auditionPlan('transfer',chosen,{click:true});
  assert.equal(a.seconds,b.seconds);assert.equal(a.events.length,b.events.length);
  assert.deepEqual(fullClick(a),fullClick(b));
  assert.deepEqual(a.events.filter(n=>n.startTick<78),b.events.filter(n=>n.startTick<78));
  assert.deepEqual(tickAttack(a,78),[['upper',69],['lower',53]]);
  assert.deepEqual(tickAttack(b,78),[['upper',67],['lower',48]]);
});

test('To Coda does not trigger outbound, and Segno/D.S. route is an actual separate backjump',()=>{
  const early=[1,2,3,4,2,3,5,6,7,9,END];
  const deselect=[1,2,3,4,2,3,5,6,7,8,9,END];
  const delayed=[21,22,23,24,25,23,24,26,27,28,22,23,24,26,27,28,29,30,END];
  for(const [id,trace,code,at] of [['guide',early,'skip-to-coda-outbound',36],['guide',deselect,'dal-segno',40],
    ['transfer',delayed,'take-coda-after-ds',90]]){
    const d=traverse(id,trace),r=grade(id,d);
    assert.equal(r.issue.atTick,at);assert.equal(r.issue.code,code);
    assert.equal(auditionPlan(id,d).visits[at/CASES[id].barTicks].bar,r.issue.actual);
  }
  const returning=traverse('transfer',TRANSFER);
  const p=auditionPlan('transfer',returning);
  assert.equal(p.visits.find(v=>v.bar===22&&v.index>2).startTick,60);
});

test('four printed one-eighth rests are true upper silence while lower still sustains across each',()=>{
  for(const [c,bars,rests,bass] of [['guide',GUIDE,[35,47],43],['transfer',TRANSFER,[53,89],48]]){
    const d=traverse(c,bars),u=auditionPlan(c,d,{voices:'upper'}),l=auditionPlan(c,d,{voices:'lower'}),m=auditionPlan(c,d);
    assert.deepEqual(u.events,m.events.filter(n=>n.part==='upper'));
    assert.deepEqual(l.events,m.events.filter(n=>n.part==='lower'));
    for(const s of rests){
      assert.ok(!u.events.some(n=>n.startTick<s+1&&s<n.endTick));
      const n=l.events.find(n=>n.startTick<=s&&s+1<=n.endTick);
      assert.equal(n?.midi,bass);
      assert.ok(n&&close(n.hz,440*2**((bass-69)/12)));
    }
  }
});

test('faults never insert hidden correct choices; invalid trace, unreachable jump, and finite cap',()=>{
  for(const [c,loop] of [['guide',[2,3,4]],['transfer',[23,24,25]]]){
    let d=emptyDraft(c);
    const forbidden=addVisit(c,d,END);
    assert.deepEqual(forbidden,{ok:false,draft:d,edge:null,reason:'edge'});
    const firstGroup=c==='guide'?[2,3,4]:[22,23,24,25];
    d=traverse(c,[d.visits[0],...firstGroup]);
    let n=0;
    while(d.visits.length<CASES[c].barVisitCap){
      const out=addVisit(c,d,loop[n++%loop.length]);
      assert.equal(out.ok,true);
      d=out.draft;
    }
    const next=loop[n%loop.length], overflow=addVisit(c,d,next);
    assert.equal(overflow.reason,'visit-cap');
    assert.equal(auditionPlan(c,d).visits.length,CASES[c].barVisitCap);
    const artificiallyLong={visits:[...d.visits,next],ended:false};
    assert.equal(grade(c,artificiallyLong).issue.code,'visit-cap');
    assert.equal(auditionPlan(c,artificiallyLong).visits.length,CASES[c].barVisitCap);
    assert.equal(undoDraft(c,d).visits.length,d.visits.length-1);
  }
  const ghost={visits:[1,2,9],ended:true};
  assert.equal(grade('guide',ghost).issue.code,'physical-edge');
  assert.deepEqual(auditionPlan('guide',ghost).visits.map(v=>v.bar),[1,2]);
  assert.equal(grade('guide',{visits:[1],ended:true}).issue.code,'physical-end');
  assert.throws(()=>auditionPlan('guide',ghost,{mode:'reference'}),/only plays the chosen route/);
});
