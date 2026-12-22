import assert from 'node:assert/strict';
import test from 'node:test';
import {CASES,SOURCE,SCOPE,emptyDraft,grade,timeline} from '../src/pickup-loop-model.js';

const wants = {
  guide:{boundary:2,closure:6,cue:'4'},
  transfer:{boundary:3,closure:3,cue:'2-and'},
};
const phases = {
  guide:{meter:'4/4',ticks:8,body:2,closing:10,expectedPhase:6,
    choices:[[2,12,4,2,'2'],[4,14,6,4,'3'],[6,16,0,6,'4'],[8,18,2,0,'1']]},
  transfer:{meter:'3/4',ticks:6,body:3,closing:9,expectedPhase:3,
    choices:[[1,10,4,1,'1-and'],[2,11,5,2,'2'],[3,12,0,3,'2-and'],[6,15,3,0,'1']]},
};

test('pickup loop: two original written excerpts fill distinct pickup, full bar and closing sections',()=>{
  assert.deepEqual(CASES.map(c=>c.id),['guide','transfer']);
  for(const c of CASES){
    const p=phases[c.id], w=wants[c.id];
    assert.equal(c.meter,p.meter);
    assert.equal(c.meterTicks,p.ticks);
    assert.equal(c.pickupTicks,p.body);
    assert.deepEqual(c.events.filter(n=>n.section==='pickup').map(n=>n.tick),c.id==='guide'?[0,1]:[0,1,2]);
    assert.deepEqual([...new Set(c.events.map(n=>n.section))],['pickup','body','closing']);
    let end=0;
    for(const n of c.events){
      assert.equal(n.tick,end);
      assert.ok(Number.isInteger(n.length) && n.length>0);
      assert.ok(Number.isInteger(n.midi) && n.midi>=0 && n.midi<=127);
      assert.ok([p.body,p.closing,p.closing+w.closure].some(b=>n.tick+n.length<=b));
      end=n.tick+n.length;
    }
    assert.equal(c.events.find(n=>n.section==='body').tick,p.body);
    assert.equal(c.events.find(n=>n.section==='closing').tick,p.closing);
    for(const [section,stop] of [['pickup',p.body],['body',p.closing],['closing',p.closing+w.closure]]){
      const n=c.events.filter(x=>x.section===section).at(-1);
      assert.equal(n.tick+n.length,stop);
    }
    assert.equal(end, c.id==='guide'?16:12);
  }
});

test('pickup loop: exhaustively separate boundary, closing span and cue labels, including blank fields',()=>{
  let checked=0;
  for(const c of CASES){
    const passed=[];
    const w=wants[c.id];
    assert.equal(c.boundaryChoices.length,4);
    assert.equal(c.closureChoices.length,4);
    assert.equal(c.cueChoices.length,4);
    for(const boundary of [null,...c.boundaryChoices])
      for(const closure of [null,...c.closureChoices])
        for(const cue of [null,...c.cueChoices.map(x=>x.id)]){
          const draft={boundary,closure,cue}, r=grade(c.id,draft);
          assert.deepEqual(r.checks,{boundary:boundary===w.boundary,closure:closure===w.closure,cue:cue===w.cue});
          assert.equal(r.passed,Object.values(r.checks).every(Boolean));
          if(r.passed)passed.push(draft);
          checked++;
        }
    assert.deepEqual(passed,[w]);
  }
  assert.equal(checked,250);
});

test('pickup loop: same pickup and first/full timings across all eight closing simulations, including early and overlong foils',()=>{
  for(const c of CASES){
    const p=phases[c.id];
    assert.deepEqual(c.closureChoices,p.choices.map(row=>row[0]));
    for(const [closure,elapsed,wrap,asCountPhase,asCount] of p.choices){
      const r=timeline(c.id,{...wants[c.id],closure});
      assert.equal(r.bodyStart,p.body);
      assert.equal(r.closureStart,p.closing);
      assert.equal(r.plannedClosingTicks,closure);
      assert.equal(r.cycleTicks,elapsed);
      assert.equal(r.reopenTick,elapsed);
      assert.equal(r.cyclePhase,wrap);
      assert.equal(r.phaseShiftTicks,wrap);
      assert.equal(r.reopenPhase,asCountPhase);
      assert.equal(r.reopenCount,asCount);
      assert.equal(r.expectedReopenPhase,p.expectedPhase);
      assert.equal(r.nextBodyTick,elapsed+p.body);
      assert.equal(r.tailDeltaTicks,closure-wants[c.id].closure);
      assert.equal(r.events,c.events);
    }
  }
});

test('pickup loop: declaring a wrong barline/cue cannot reset the clock or repair filled-tail phase',()=>{
  for(const c of CASES){
    const w=wants[c.id], p=phases[c.id], d={...w,closure:c.meterTicks};
    const right=timeline(c.id,d), left=timeline(c.id,{...d,boundary:0,cue:'1'});
    assert.equal(right.reopenCount,'1');
    assert.equal(left.reopenCount,'1');
    assert.equal(left.declaredBoundary,0);
    assert.equal(left.declaredCue,'1');
    assert.equal(left.reopenTick,right.reopenTick);
    assert.equal(left.bodyStart,p.body);
    assert.deepEqual(grade(c.id,d).checks,{boundary:true,closure:false,cue:true});
    assert.deepEqual(grade(c.id,{...w,boundary:0,cue:'1'}).checks,{boundary:false,closure:true,cue:false});
  }
});

test('pickup loop: unknown or incomplete values are not silently converted to elapsed positions',()=>{
  const draft=emptyDraft();
  assert.deepEqual(draft,{boundary:null,closure:null,cue:null});
  assert.notEqual(draft,emptyDraft());
  const none=timeline('guide',draft);
  for(const k of ['cycleTicks','reopenTick','reopenPhase','reopenCount','cyclePhase','nextBodyTick','plannedClosingTicks','tailDeltaTicks'])assert.equal(none[k],null);
  const invalid=timeline('transfer',{boundary:'3',closure:-1,cue:'4-and'});
  for(const k of ['declaredBoundary','declaredCue','plannedClosingTicks','reopenTick'])assert.equal(invalid[k],null);
  assert.equal(grade('guide',{boundary:'2',closure:'6',cue:4}).passed,false);
  assert.equal(grade('transfer',null).passed,false);
  assert.throws(()=>timeline('missing'),RangeError);
  assert.throws(()=>grade('__proto__',draft),RangeError);
});

test('pickup loop: narrow source, immutable written record and field-specific post-submit feedback',()=>{
  assert.equal(SOURCE.url,'https://viva.pressbooks.pub/openmusictheory/chapter/simple-meter-and-time-signatures/');
  assert.match(SCOPE,/原创.*不是所有/);
  assert.ok([SOURCE,CASES].every(Object.isFrozen));
  for(const c of CASES){
    assert.ok([c,c.boundaryChoices,c.closureChoices,c.cueChoices,c.events,...c.events,...c.cueChoices].every(Object.isFrozen));
  }
  const d=Object.freeze({...wants.transfer});
  const base=grade('transfer',d);
  for(const [field,bad] of [['boundary',2],['closure',6],['cue','2']]){
    const res=grade('transfer',{...d,[field]:bad});
    for(const k of Object.keys(d)) assert.equal(base.feedback[k]===res.feedback[k],k!==field);
  }
  assert.deepEqual(grade('transfer',d),base);
});
