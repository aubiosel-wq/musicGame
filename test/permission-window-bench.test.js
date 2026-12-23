import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES, CHANNELS, DURATION, SLOTS, STARTS, createDraft, evaluateDraft,
  setDecision, setEvidence, setIntersection,
} from '../src/permission-window-bench-model.js';

const range=(start,end)=>({start,end});
const tracks={
  guide:{
    prefix:'g',work:[2,13],master:[7,17],foil:[1,20],shared:[7,13],proposed:6,
    workId:'W-M450-G',masterId:'R-M450-G-A',otherMasterId:'R-M450-G-B',
  },
  transfer:{
    prefix:'t',work:[5,14],master:[9,18],foil:[3,22],shared:[9,14],proposed:9,
    workId:'W-M450-T',masterId:'R-M450-T-A',otherMasterId:'R-M450-T-B',
  },
};
const evidence=(id,w=false,m=false)=>{
  const p=tracks[id].prefix;
  const d=setEvidence(createDraft(id),'work',p+'-work'+(w?'-foil':''));
  return setEvidence(d,'master',p+'-master'+(m?'-foil':''));
};
const covers=(slot,window)=>slot>=window[0]&&slot+6<=window[1];
const shared=(a,b)=>range(Math.max(a[0],b[0]),Math.min(a[1],b[1]));
function written(id,w=false,m=false){
  return setIntersection(evidence(id,w,m),...tracks[id].shared);
}

test('M450 fixed fictional evidence IDs and exact half-open slot domains are anchored separately',()=>{
  assert.equal(DURATION,6);
  assert.deepEqual(SLOTS,Array.from({length:25},(_,i)=>i));
  assert.deepEqual(STARTS,Array.from({length:19},(_,i)=>i));
  assert.deepEqual(Object.keys(CHANNELS),['archive','class']);
  for(const [id,t] of Object.entries(tracks)){
    const c=CASES[id],p=t.prefix;
    assert.deepEqual(c.request,{channel:'archive',duration:6,work:t.workId,master:t.masterId,proposedStart:t.proposed});
    const numeric=(d)=>[d.id,d.object,d.channel,d.start,d.end];
    assert.deepEqual(c.cards.work.map(numeric),[
      [p+'-work',t.workId,'archive',...t.work],
      [p+'-work-foil',t.workId,'class',...t.foil],
    ]);
    assert.deepEqual(c.cards.master.map(numeric),[
      [p+'-master',t.masterId,'archive',...t.master],
      [p+'-master-foil',t.otherMasterId,'archive',...t.foil],
    ]);
    assert.equal(Object.isFrozen(c.request),true);
    assert.equal(Object.isFrozen(c.cards.master),true);
    assert.equal(Object.isFrozen(c.cards.work[0]),true);
  }
});

test('M450 guide unique booking touches the allowed finish; neighbors fail opposite layers',()=>{
  for(const [s,work,master,pass] of [[6,true,false,false],[7,true,true,true],[8,false,true,false]]){
    const g=evaluateDraft('guide',setDecision(written('guide'),'book',s));
    assert.deepEqual([g.complete,g.passed,g.workCovers,g.masterCovers,g.decisionOK],[true,pass,work,master,pass]);
    assert.deepEqual(g.requested,range(s,s+6));
    assert.deepEqual(g.overlap,range(7,13));
    assert.deepEqual(g.selectedOverlap,g.overlap);
  }
  const unnecessaryHold=evaluateDraft('guide',setDecision(written('guide'),'hold'));
  assert.deepEqual([unnecessaryHold.complete,unnecessaryHold.decisionOK,unnecessaryHold.passed],[true,false,false]);
});

test('M450 transfer windows individually fit but the overlap is only five; hold still requires evidence',()=>{
  const b=written('transfer');
  assert.equal(tracks.transfer.work[1]-tracks.transfer.work[0]>=6,true);
  assert.equal(tracks.transfer.master[1]-tracks.transfer.master[0]>=6,true);
  for(const [s,w,m] of [[8,true,false],[9,false,true],[10,false,true]]){
    const g=evaluateDraft('transfer',setDecision(b,'book',s));
    assert.deepEqual([g.complete,g.workCovers,g.masterCovers,g.passed],[true,w,m,false]);
  }
  const credited=evaluateDraft('transfer',setDecision(b,'hold'));
  assert.deepEqual(credited.overlap,range(9,14));
  assert.deepEqual([credited.complete,credited.passed,credited.requested,credited.workCovers,credited.masterCovers],[true,true,null,null,null]);
  const paperless=evaluateDraft('transfer',setDecision(createDraft('transfer'),'hold'));
  assert.equal(paperless.decisionOK,true);
  assert.equal(paperless.complete,false);
  assert.equal(paperless.passed,false);
  const wrong=evaluateDraft('transfer',setDecision(setIntersection(b,9,15),'hold'));
  assert.equal(wrong.complete,true);
  assert.equal(wrong.intersectionOK,false);
  assert.equal(wrong.passed,false);
});

test('M450 wider wrong channel/version dates are not matching scope',()=>{
  for(const id of ['guide','transfer']){
    const s=id==='guide'?7:9;
    for(const [workFoil,masterFoil] of [[true,false],[false,true],[true,true]]){
      const d=evidence(id,workFoil,masterFoil),t=tracks[id];
      const chosenW=workFoil?t.foil:t.work,chosenM=masterFoil?t.foil:t.master;
      const result=evaluateDraft(id,setDecision(setIntersection(d,...t.shared),'book',s));
      assert.deepEqual(result.selectedOverlap,shared(chosenW,chosenM));
      assert.equal(result.complete,true);
      assert.deepEqual([result.workOK,result.masterOK],[!workFoil,!masterFoil]);
      assert.deepEqual([result.workWindowCovers,result.masterWindowCovers],[covers(s,chosenW),covers(s,chosenM)]);
      assert.equal(result.passed,false);
    }
  }
  const transferFoils=evaluateDraft('transfer',setDecision(setIntersection(evidence('transfer',true,true),3,22),'book',9));
  assert.deepEqual(transferFoils.selectedOverlap,range(3,22));
  assert.deepEqual([transferFoils.workWindowCovers,transferFoils.masterWindowCovers,
    transferFoils.workCovers,transferFoils.masterCovers,transferFoils.passed],[true,true,false,false,false]);
});

test('M450 exhausts 100,000 written assignments; exactly one valid full response in each case',()=>{
  let checked=0;
  for(const id of ['guide','transfer']){
    const t=tracks[id];
    let wins=0;
    for(const w of [false,true])for(const m of [false,true]){
      const filed=evidence(id,w,m),wRange=w?t.foil:t.work,mRange=m?t.foil:t.master;
      for(let a=0;a<=24;a++)for(let z=0;z<=24;z++){
        const bounded=setIntersection(filed,a,z),windowOK=a===t.shared[0]&&z===t.shared[1];
        for(let s=-1;s<=18;s++){
          const hold=s===-1;
          const g=evaluateDraft(id,setDecision(bounded,hold?'hold':'book',hold?null:s));
          const decisionOK=id==='guide'?s===7:hold,expectation=!w&&!m&&windowOK&&decisionOK;
          assert.equal(g.complete,true);
          assert.equal(g.workOK,!w);
          assert.equal(g.masterOK,!m);
          assert.equal(g.intersectionOK,windowOK);
          assert.equal(g.decisionOK,decisionOK);
          assert.equal(g.passed,expectation);
          assert.equal(g.workCovers,hold?null:!w&&covers(s,wRange));
          assert.equal(g.masterCovers,hold?null:!m&&covers(s,mRange));
          if(g.passed)wins++;
          checked++;
        }
      }
    }
    assert.equal(wins,1);
  }
  assert.equal(checked,100000);
});

test('M450 rejects drafts and mutations outside the defined inputs, without repairing reversed evidence',()=>{
  assert.equal(createDraft('__proto__'),null);
  assert.equal(evaluateDraft('wrong',null).passed,false);
  const clean=createDraft('guide'),ready=setDecision(written('guide'),'book',7);
  assert.equal(Object.isFrozen(clean),true);
  assert.equal(Object.isFrozen(ready),true);
  assert.equal(setEvidence(clean,'__proto__','g-work'),clean);
  assert.equal(setEvidence(clean,'work','g-master'),clean);
  assert.equal(setEvidence(clean,'master','UNKNOWN'),clean);
  assert.equal(setIntersection(clean,-1,13),clean);
  assert.equal(setIntersection(clean,7,25),clean);
  assert.equal(setIntersection(clean,7.5,13),clean);
  assert.equal(setDecision(clean,'book','7'),clean);
  assert.equal(setDecision(clean,'book',19),clean);
  assert.equal(setDecision(clean,'hold',7),clean);
  assert.equal(setDecision(clean,'book',18).start,18);
  assert.equal(evaluateDraft('guide',setIntersection(ready,13,7)).complete,true);
  assert.equal(evaluateDraft('guide',setIntersection(ready,13,7)).passed,false);
  assert.equal(evaluateDraft('guide',setIntersection(ready,null,13)).complete,false);
  assert.equal(evaluateDraft('guide',setDecision(ready,'book')).complete,false);
  assert.equal(evaluateDraft('transfer',ready).complete,false);
  assert.equal(evaluateDraft('guide',{...ready,start:7,derived:[]}).passed,false);
  assert.equal(evaluateDraft('guide',Object.create(ready)).passed,false);
  let touched=0;
  const getter={...ready,get start(){touched++;return 7;}};
  assert.equal(evaluateDraft('guide',getter).passed,false);
  assert.equal(touched,0);
});

test('M450 fresh evaluation does not reuse passing results after edits or switch cases',()=>{
  const book=setDecision(written('guide'),'book',7);
  const proof=evaluateDraft('guide',book);
  assert.equal(proof.passed,true);
  assert.equal(Object.isFrozen(proof.overlap),true);
  assert.equal(evaluateDraft('guide',setEvidence(book,'master','g-master-foil')).passed,false);
  assert.equal(evaluateDraft('guide',setIntersection(book,7,14)).passed,false);
  assert.equal(evaluateDraft('guide',setDecision(book,'book',6)).passed,false);
  assert.equal(evaluateDraft('guide',setDecision(book,null)).complete,false);
  assert.equal(evaluateDraft('transfer',createDraft('transfer')).passed,false);
  assert.equal(evaluateDraft('guide',book).passed,true);
});
