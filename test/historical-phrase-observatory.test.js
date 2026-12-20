import assert from 'node:assert/strict';
import test from 'node:test';
import {auditionPlan,emptyDraft,getStudy,grade,readAnchor,update} from '../src/historical-phrase-observatory-model.js';

const signed={
  guide:{duration:[14208,13320],count:[44,56],q:360,claim:'dominant-half-close',markers:{closure:'m8q2'},
    evidence:[['outer',[60,76]],['rest',['m8q3','m8q4']]]},
  transfer:{duration:[18816,23520],count:[102,66],q:480,claim:'same-tonic-family',markers:{middle:'m8q1',end:'m16q1'},
    evidence:[['upper',[73,81]],['lower',[52,57]]]},
};

function authored(id,kind,values,next={},claim=signed[id].claim) {
  let draft=emptyDraft(id);
  for(const [slot,value] of Object.entries({...signed[id].markers,...next}))draft=update(id,draft,{type:'marker',slot,value});
  draft=update(id,draft,{type:'claim',value:claim});
  if (kind)draft=update(id,draft,{type:'witness',kind,values});
  return draft;
}
const byPitch=(a,b)=>a-b;
const midi=(events)=>events.map((e)=>e.midi).sort(byPitch);
const at=(p,c)=>p.events.filter((e)=>e.sourceStartTick===c);

test('score editions and public-domain IDs pin the specific source and meter discrepancy without exposing solved anchors',()=>{
  const guide=getStudy('guide'),transfer=getStudy('transfer');
  assert.equal(guide.source.mutopiaId,'Mutopia-2008/01/07-1211');
  assert.equal(transfer.source.mutopiaId,'Mutopia-2015/01/17-470');
  assert.match(guide.source.edition,/Breitkopf.+Samelis/);
  assert.match(transfer.source.edition,/Peters.+Magnus/);
  assert.match(guide.source.meterNote,/目录.+2\/2.+数字谱.+4\/4/);
  assert.match(transfer.source.meterNote,/3\/4.+踏板/);
  for (const [id,truth] of Object.entries(signed)){
    const spec=getStudy(id);
    assert.deepEqual([spec.durationTicks,spec.durationMs],[...truth.duration]);
    assert.equal(spec.ppq,384);
    assert.equal(spec.quarterMs,truth.q);
    assert.match(spec.source.scoreSha256,/^[a-f0-9]{64}$/);
    assert.match(spec.source.midiSha256,/^[a-f0-9]{64}$/);
    assert.match(spec.source.sourceSha256,/^[a-f0-9]{64}$/);
    assert.equal(spec.source.rights,'Public Domain');
    for(const a of spec.anchors){
      assert.deepEqual(Object.keys(a),['id','measure','quarter','label','tick']);
      assert.equal(a.tick,(spec.quartersPerBar*(a.measure-1)+a.quarter)*384);
      assert.match(a.label,/小节.+四分音符/);
      assert.ok(Object.isFrozen(a));
    }
  }
});

test('independent Beethoven pins preserve exact C/E foil, C-root half close, silent fermata and fresh G2',()=>{
  const p=auditionPlan('guide');
  assert.equal(p.events[0].sourceStartTick,0);
  assert.equal(p.events[0].midi,60);
  assert.deepEqual(midi(at(p,6144)),[52,55,58,60]);
  assert.deepEqual(midi(at(p,11520)),[60,67,76]);
  const arrival=readAnchor('guide','m8q2'), rest=readAnchor('guide','m8q3'), newStart=readAnchor('guide','m8q4');
  assert.deepEqual(midi(arrival.fresh.filter((note)=>note.staff==='right')),[76]);
  assert.deepEqual(midi(arrival.fresh.filter((note)=>note.staff==='left')),[60,67]);
  assert.equal(rest.anchor.tick,11904);
  assert.ok(rest.silent&&rest.fresh.length===0&&rest.carried.length===0);
  assert.ok(!p.events.some((e)=>e.sourceStartTick<12288&&e.sourceEndTick>11904));
  assert.equal(newStart.anchor.tick,12288);
  assert.deepEqual(midi(newStart.fresh),[43]);
  assert.equal(newStart.fresh[0].staff,'left');
});

test('independent Chopin bearings distinguish shared A-major family, new voicing, and one actual unrelated continuing note',()=>{
  const p=auditionPlan('transfer');
  assert.equal(p.events[0].midi,64);
  assert.deepEqual(midi(at(p,8448)),[52,57,61,64,73]);
  assert.deepEqual(midi(at(p,15360)),[52,59,62,68,78]);
  assert.deepEqual(midi(at(p,17664)),[57,64,73,81]);
  const earlier=readAnchor('transfer','m8q1'), last=readAnchor('transfer','m16q1');
  const pcs=(notes)=>[...new Set(midi(notes).map((x)=>x%12))].sort(byPitch);
  assert.deepEqual(pcs(earlier.fresh),[1,4,9]);
  assert.deepEqual(pcs(last.fresh),[1,4,9]);
  assert.notEqual(readAnchor('transfer','m12q1').fresh.find((e)=>e.midi===85),undefined);
  assert.deepEqual(last.carried.map(({staff,midi,sourceStartTick,sourceEndTick})=>[staff,midi,sourceStartTick,sourceEndTick]),
    [['right',69,16896,18432]]);
  assert.ok(!last.fresh.some(({midi})=>midi===69));
  assert.ok(!p.events.some((e)=>e.sourceStartTick===17664&&e.midi===69),'tie is not one voice off then on again');
  assert.ok(!p.events.some((e)=>e.sourceEndTick>18432),'actual final quiet quarter is kept');
});

test('full scopes are exact subset schedules including sub-frame grace and independently signed hand counts',()=>{
  for(const [id,truth] of Object.entries(signed)){
    const [ticks,length]=truth.duration;
    const p=auditionPlan(id);
    assert.equal(p.anchorId,null);
    assert.equal(p.startTick,0);
    assert.equal(p.endTick,ticks);
    assert.equal(p.durationMs,length);
    assert.equal(p.events.length,truth.count[0]+truth.count[1]);
    assert.equal(new Set(p.events.map(({id})=>id)).size,p.events.length);
    for(const [i,staff] of ['right','left'].entries()){
      const s=auditionPlan(id,staff);
      assert.equal(s.durationMs,length);
      assert.deepEqual(s.events,p.events.filter(({staff:x})=>x===staff));
      assert.equal(s.events.length,truth.count[i]);
      assert.ok(s.events.every((e)=>!e.continuesAtStart&&!e.continuesAtEnd&&e.durationMs>0));
    }
    const grace=Math.min(...p.events.map((e)=>e.sourceEndTick-e.sourceStartTick));
    assert.equal(grace,id==='guide'?21:44);
    for(const e of p.events) {
      assert.equal(e.startTick,e.sourceStartTick);
      assert.equal(e.endTick,e.sourceEndTick);
      assert.equal(e.atMs,e.sourceStartTick*truth.q/384);
      assert.equal(e.durationMs,(e.sourceEndTick-e.sourceStartTick)*truth.q/384);
    }
  }
});

test('every scoped spot preview contains real source clipping only, with unambiguous carry and cut flags',()=>{
  for(const [id,truth] of Object.entries(signed)){
    const all=auditionPlan(id);
    for(const {id:pin,tick} of getStudy(id).anchors){
      const naturalStart=Math.max(0,tick-384),naturalEnd=Math.min(truth.duration[0],tick+768);
      for(const scope of ['all','right','left']){
        const want=all.events.filter((e)=>(scope==='all'||scope===e.staff)&&e.sourceStartTick<naturalEnd&&e.sourceEndTick>naturalStart);
        const w=auditionPlan(id,scope,pin);
        assert.equal(w.anchorId,pin);
        assert.deepEqual([w.startTick,w.endTick,w.durationMs],[naturalStart,naturalEnd,(naturalEnd-naturalStart)*truth.q/384]);
        assert.deepEqual(w.events.map((e)=>e.id),want.map((e)=>e.id));
        for (const [i,e] of w.events.entries()){
          const base=want[i];
          assert.equal(e.midi,base.midi);
          assert.equal(e.sourceStartTick,base.sourceStartTick);
          assert.equal(e.sourceEndTick,base.sourceEndTick);
          assert.equal(e.continuesAtStart,base.sourceStartTick<naturalStart);
          assert.equal(e.continuesAtEnd,base.sourceEndTick>naturalEnd);
          assert.equal(e.startTick,Math.max(0,base.sourceStartTick-naturalStart));
          assert.equal(e.endTick,Math.min(naturalEnd,base.sourceEndTick)-naturalStart);
          assert.ok(e.durationMs>0);
        }
      }
    }
  }
  const continuing=auditionPlan('transfer','right','m16q1').events.find((e)=>e.midi===69);
  assert.ok(continuing.continuesAtStart&&!continuing.continuesAtEnd);
  assert.deepEqual([continuing.startTick,continuing.sourceStartTick],[0,16896]);
});

test('two grade pathways for each source, with coordinate, harmonic reading, and actual witness independent',()=>{
  for (const [id,truth] of Object.entries(signed))for(const [kind,values] of truth.evidence){
    const g=grade(id,authored(id,kind,values));
    assert.ok(g.complete&&g.locationPass&&g.claimPass&&g.witnessPass&&g.passed);
    const wrongClaim=grade(id,authored(id,kind,values,{},id==='guide'?'tonic-authentic-close':'first-dominant-then-tonic'));
    assert.ok(wrongClaim.complete&&wrongClaim.locationPass&&wrongClaim.witnessPass&&!wrongClaim.claimPass&&!wrongClaim.passed);
  }
  const wrongGuide=grade('guide',authored('guide','outer',[60,76],{closure:'m8q3'}));
  assert.ok(wrongGuide.complete&&!wrongGuide.locationPass&&wrongGuide.claimPass&&wrongGuide.witnessPass&&!wrongGuide.passed);
  const reversed=grade('transfer',authored('transfer','lower',[52,57],{middle:'m16q1',end:'m8q1'}));
  assert.ok(reversed.complete&&!reversed.locationPass&&reversed.witnessPass&&!reversed.passed);
  const statedOnly=grade('guide',authored('guide',null,null));
  assert.ok(statedOnly.claimPass&&statedOnly.locationPass&&!statedOnly.complete&&!statedOnly.passed);
  for(const [id,kind,values] of [
    ['guide','outer',[48,76]],['guide','rest',['m8q3','m9q1']],
    ['transfer','upper',[73,69]],['transfer','lower',[52,45]],['transfer','lower',[33,33]],
  ]) {
    const g=grade(id,authored(id,kind,values));
    assert.ok(g.complete&&g.locationPass&&g.claimPass&&!g.witnessPass&&!g.passed);
  }
});

test('strict draft writes preserve and clear only the appropriate actual inputs; malformed or foreign ledgers fail closed',()=>{
  const id='transfer';
  const draft=authored(id,'upper',[73,81]);
  assert.ok(grade(id,draft).passed);
  assert.equal(update(id,draft,{type:'marker',slot:'end',value:'m16q1'}),draft);
  assert.equal(update(id,draft,{type:'marker',slot:'middle',value:'m4q4'}),draft);
  assert.equal(update(id,draft,{type:'marker',slot:'closure',value:'m4q1'}),draft);
  assert.equal(update(id,draft,{type:'witness',kind:'upper',values:[73,81],extra:true}),draft);
  assert.equal(update(id,draft,{type:'witness',kind:'upper',values:['73',81]}),draft);
  const change=update(id,draft,{type:'marker',slot:'middle',value:'m15q1'});
  assert.equal(change.witness,null);
  assert.equal(draft.witness.values[0],73);
  assert.equal(change.claim,draft.claim);
  assert.ok(!grade(id,change).passed);
  let a=[73,81];
  const detached=update(id,change,{type:'witness',kind:'upper',values:a});a[0]=100;
  assert.equal(detached.witness.values[0],73);
  assert.equal(grade('guide',draft),null);
  assert.equal(grade(id,{...draft,receipt:true}),null);
  assert.equal(auditionPlan(id,'fake'),null);
  assert.equal(auditionPlan(id,'all','m8q2'),null);
  assert.equal(readAnchor(id,'m8q2'),null);
  assert.equal(emptyDraft('wrong'),null);
});
