import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan,emptyDraft,getStudy,grade,update } from '../src/row-mirror-gallery-model.js';

const ORIGINAL = {
  guide: {
    prime:[0,2,7,3,10,1,6,8,4,11,5,9],
    accepted:[0,10,5,9,2,11,6,4,8,1,7,3],
    operation:'I', anchor:[0,0,'C'], base:60,step:360,gate:250,end:4320,
  },
  transfer: {
    prime:[9,4,11,2,7,0,10,5,1,8,3,6],
    accepted:[7,10,5,0,8,3,1,6,11,2,9,4],
    operation:'RI', anchor:[4,11,'E'], base:48,step:285,gate:195,end:3420,
  },
};

const residues=[0,1,2,3,4,5,6,7,8,9,10,11];
const normalize = (n) => ((n%12)+12)%12;
const transpose=(row,k)=>row.map((value)=>normalize(value+k));
const reverse=(row)=>[...row].reverse();
const keys=(value)=>Object.keys(value).sort();
const from=(cells)=>({cells});
const verdict=(complete,aggregate,form,anchor)=>({complete,aggregate,form,anchor,passed:complete&&aggregate&&form&&anchor});

test('public data is genuinely original, bounds all twelve classes, and exposes only the source and necessary anchor', () => {
  for(const [id,example] of Object.entries(ORIGINAL)) {
    const study=getStudy(id);
    assert.deepEqual(study.prime,example.prime);
    assert.deepEqual([...new Set(study.prime)].sort((a,b)=>a-b),residues);
    assert.equal(study.slotCount,12);
    assert.deepEqual([study.operation,study.anchor.pitchClass,study.anchor.index,study.anchor.label],
      [example.operation,...example.anchor]);
    assert.deepEqual([study.homeMidi,study.stepMs,study.gateMs,study.durationMs],[example.base,example.step,example.gate,example.end]);
    assert.deepEqual(study.pitchClasses.map(({pitchClass})=>pitchClass),residues);
    assert.equal(study.pitchClasses[1].label,'C♯ / D♭');
    assert.equal(study.pitchClasses[10].label,'A♯ / B♭');
    assert.deepEqual(study.registers.map(({id,offset})=>[id,offset]),[['home',0],['octave-up',12]]);
    assert.deepEqual(keys(study),[
      'anchor','durationMs','gateMs','homeMidi','id','operation','operationRule','pitchClasses','prime',
      'registers','slotCount','stepMs','title',
    ]);
    assert.ok(!JSON.stringify(study).includes(JSON.stringify(example.accepted)));
    assert.ok(Object.isFrozen(study.prime)&&Object.isFrozen(study.anchor)&&Object.isFrozen(study.pitchClasses[1]));
  }
});

test('signed inversion and retrograde inversion use the given anchor and differ from reverse of the original', () => {
  for(const [id,example] of Object.entries(ORIGINAL)) {
    const start=example.anchor[0];
    // Independent absolute reflection followed by reversal (not difference-vector grading).
    const mirrored=example.prime.map((note)=>normalize(start+example.prime[0]-note));
    const requested=example.operation==='I'?mirrored:reverse(mirrored);
    assert.deepEqual(requested,example.accepted);
    assert.deepEqual(grade(id,from(requested)),verdict(true,true,true,true));
  }
  const wrongButSameEEnding=[1,10,3,8,0,5,7,2,9,6,11,4];
  assert.deepEqual(wrongButSameEEnding,transpose(reverse(ORIGINAL.transfer.prime),4-ORIGINAL.transfer.prime[0]));
  assert.deepEqual(grade('transfer',from(wrongButSameEEnding)),verdict(true,true,false,true));
  const noReverse=reverse(ORIGINAL.transfer.accepted);
  assert.equal(noReverse[0],4);
  assert.deepEqual(grade('transfer',from(noReverse)),verdict(true,true,false,false));
  const wronglyUsesEAsFirst=transpose(ORIGINAL.transfer.accepted,4-ORIGINAL.transfer.accepted[0]);
  assert.equal(wronglyUsesEAsFirst[0],4);
  assert.deepEqual(grade('transfer',from(wronglyUsesEAsFirst)),verdict(true,true,true,false));
});

test('correct aggregate and anchor do not imply order; correct transposed form does not imply the given anchor', () => {
  for(const [id,{accepted,anchor}] of Object.entries(ORIGINAL)) {
    for (let i=0;i<accepted.length-1;i++) {
      const wrong=[...accepted];
      [wrong[i],wrong[i+1]]=[wrong[i+1],wrong[i]];
      assert.deepEqual(grade(id,from(wrong)),verdict(true,true,false,wrong[anchor[1]]===anchor[0]));
    }
    for(let k=1;k<12;k++) {
      assert.deepEqual(grade(id,from(transpose(accepted,k))),verdict(true,true,true,false));
    }
    const denseDuplicate=[...accepted];
    const free=anchor[1]===0?2:10;
    denseDuplicate[free]=denseDuplicate[free-1];
    assert.deepEqual(grade(id,from(denseDuplicate)),verdict(true,false,false,true));
    const oneHole=[...accepted];
    oneHole[free]=null;
    assert.deepEqual(grade(id,from(oneHole)),verdict(false,false,false,true));
  }
});

test('only one anchored result passes across 48 row-family candidates in each original case', () => {
  for(const [id,{prime,accepted,operation,anchor}] of Object.entries(ORIGINAL)) {
    const reflected=prime.map((note)=>normalize(-note));
    const patterns=[['P',prime],['I',reflected],['R',reverse(prime)],['RI',reverse(reflected)]];
    const seen=new Set();
    const passed=[];
    for(const [form,row] of patterns) for(const k of residues) {
      const cells=transpose(row,k);
      seen.add(cells.join(','));
      const actual=grade(id,from(cells));
      assert.deepEqual(actual,verdict(true,true,form===operation,cells[anchor[1]]===anchor[0]));
      if(actual.passed)passed.push(cells);
    }
    assert.equal(seen.size,48);
    assert.deepEqual(passed,[accepted]);
  }
});

test('actual partial/duplicate draft recipes have honest absolute silence and common clock in both octaves', () => {
  for(const [id,{base,step,gate,end,prime}] of Object.entries(ORIGINAL)) {
    let draft=emptyDraft(id);
    const blank=auditionPlan(id,draft);
    assert.deepEqual(blank.events,[]);
    assert.equal(blank.durationMs,end);
    for(const [index,value] of [[1,7],[3,7],[10,1],[11,11]])
      draft=update(id,draft,{index,value});
    const signature=({id,index,pitchClass,midi,atMs,durationMs,endMs})=>[id,index,pitchClass,midi,atMs,durationMs,endMs];
    for(const [register,octave] of [['home',0],['octave-up',12]]) {
      const draftPlan=auditionPlan(id,draft,'draft',register);
      const source=auditionPlan(id,null,'prime',register);
      assert.deepEqual([draftPlan.id,draftPlan.scope,draftPlan.register,draftPlan.stepMs,draftPlan.gateMs,draftPlan.durationMs],
        [id,'draft',register,step,gate,end]);
      assert.deepEqual(draftPlan.events.map(signature),[[1,7],[3,7],[10,1],[11,11]].map(([i,p])=>
        ['draft-'+i,i,p,base+octave+p,i*step,gate,i*step+gate]));
      assert.deepEqual(source.events.map(signature),prime.map((p,i)=>['prime-'+i,i,p,base+octave+p,i*step,gate,i*step+gate]));
      for(const e of [...draftPlan.events,...source.events]) {
        assert.equal(e.hz,440*2**((e.midi-69)/12));
        assert.equal(e.gain,.17);
        assert.equal(e.pan,0);
      }
    }
    assert.equal(grade(id,draft).complete,false);
  }
});

test('octave choice changes sound frequencies only, not remembered written choices or grade', () => {
  for(const [id,{accepted}] of Object.entries(ORIGINAL)) {
    const draft=from(accepted.slice());
    const old=grade(id,draft);
    const home=auditionPlan(id,draft,'draft','home');
    const up=auditionPlan(id,draft,'draft','octave-up');
    assert.ok(home.events.every((event,i)=>up.events[i].midi===event.midi+12));
    assert.ok(home.events.every((event,i)=>Math.abs(up.events[i].hz-2*event.hz)<1e-10));
    assert.deepEqual(grade(id,draft),old);
    assert.deepEqual(draft.cells,accepted);
    assert.ok(home.events.every((event,i)=>up.events[i].pitchClass===event.pitchClass&&up.events[i].atMs===event.atMs));
  }
});

test('editing is bounded to the literal pitch class at one cell and malformed shapes fail closed', () => {
  assert.equal(getStudy('toString'),null);
  assert.equal(emptyDraft('invalid'),null);
  const draft={cells:Array(12).fill(null)};
  const changed=update('guide',draft,{index:0,value:0});
  assert.deepEqual(changed.cells,[0,null,null,null,null,null,null,null,null,null,null,null]);
  assert.ok(Object.isFrozen(changed.cells));
  assert.ok(!Object.isFrozen(draft.cells));
  for(const action of [
    {index:0,value:12},{index:0,value:60},{index:0,value:'C'},{index:0,value:'0'},{index:0,value:NaN},
    {index:0,value:-1},{index:12,value:0},{index:-1,value:0},{index:'0',value:0},{index:0,value:0},
  ]) assert.strictEqual(update('guide',changed,action),changed);
  assert.deepEqual(update('guide',changed,{index:0,value:null}),emptyDraft('guide'));
  assert.equal(auditionPlan('guide',changed,'both'),null);
  assert.equal(auditionPlan('guide',changed,'draft','minor-third-up'),null);
  for(const invalid of [{}, {cells:Array(12)}, {cells:[...draft.cells,1]},
    {cells:[...draft.cells.slice(1),'4']}, {cells:[...draft.cells],verified:true}, null]) {
    assert.equal(auditionPlan('guide',invalid),null);
    assert.equal(grade('guide',invalid),null);
  }
  assert.deepEqual(keys(grade('guide',changed)),['aggregate','anchor','complete','form','passed']);
});
