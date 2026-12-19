import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan,emptyDraft,getStudy,grade,startingDraft,update } from '../src/phase-walk-studio-model.js';

const SIGNED={
  guide:{
    cell:[60,67,64,null,65,62],step:230,gate:90,unit:57.5,target:4,
    ref:[140,1520,2900,4280,5660,7040,8420],long:[140,1462.5,2785,4107.5,5430,6810,8190],
    late:[140,1520,2900,4165,5430,6810,8190],negative:[140,1577.5,3015,4452.5,5890,7270,8650],
    advanced:[1,2,3,4],split:[0,0,2,4],end:8640,negativeEnd:8870,
  },
  transfer:{
    cell:[62,null,67,64,69],step:255,gate:105,unit:63.75,target:8,
    ref:[180,1455,2730,4005,5280,6555,7830],long:[180,1327.5,2475,3622.5,4770,6045,7320],
    late:[180,1455,2730,3750,4770,6045,7320],negative:[180,1582.5,2985,4387.5,5790,7065,8340],
    advanced:[2,4,6,8],split:[0,0,4,8],end:8090,negativeEnd:8600,
  },
};
const actual=(phases,finish='lock')=>({phases,finish});
const timing=(cycles)=>cycles.map(({startMs})=>startMs).concat(cycles.at(-1).endMs);
const heard=(plan,voice)=>plan.events.filter((e)=>e.voice===voice);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const byCells=({cycle,index,midi})=>[cycle,index,midi];

test('both original pitch cells and fixed reference clocks are public but no winning checkpoint sequence is projected',()=>{
  for(const [id,e] of Object.entries(SIGNED)){
    const study=getStudy(id);
    assert.deepEqual([study.cell,study.stepMs,study.gateMs,study.originMs,study.leadUnitMs,study.targetLeadUnits,study.durationMs],
      [e.cell,e.step,e.gate,e.ref[0],e.unit,e.target,e.end]);
    assert.deepEqual([study.stepsPerCycle,study.cycleCount,study.modulationCycles,study.unitsPerSubdivision,study.maxDurationMs],
      [e.cell.length,6,4,4,9000]);
    assert.deepEqual(study.phaseOptions,Array.from({length:2*e.target+1},(_,i)=>i-e.target));
    assert.deepEqual(study.finishes.map(({id})=>id),['lock','continue']);
    assert.doesNotMatch(JSON.stringify(study),/private|expected|winning|answer/i);
    assert.ok(!JSON.stringify(study).includes(JSON.stringify(e.advanced)));
    const ref=auditionPlan(id,null,'reference');
    assert.deepEqual([ref.durationMs,ref.scope,ref.cycles.moving,ref.checkpoints],[e.end,'reference',[],[]]);
    assert.deepEqual(timing(ref.cycles.reference),e.ref);
    assert.ok(Object.isFrozen(ref.events[0]));
  }
});

test('both gradually reached solutions use exact intermediate clocks and the same two locked cycles',()=>{
  for(const [id,e] of Object.entries(SIGNED)){
    const four=actual(e.advanced);
    const two=actual(e.split);
    const wide=auditionPlan(id,four,'both');
    const late=auditionPlan(id,two,'both');
    assert.ok(Object.values(grade(id,four)).every(Boolean)&&Object.values(grade(id,two)).every(Boolean));
    assert.deepEqual(timing(wide.cycles.reference),e.ref);
    assert.deepEqual(timing(late.cycles.reference),e.ref);
    assert.deepEqual(timing(wide.cycles.moving),e.long);
    assert.deepEqual(timing(late.cycles.moving),e.late);
    assert.deepEqual(wide.cycles.moving.slice(4),late.cycles.moving.slice(4));
    assert.deepEqual(heard(wide,'moving').filter(({cycle})=>cycle>=4),heard(late,'moving').filter(({cycle})=>cycle>=4));
    assert.notDeepEqual(heard(wide,'moving').filter(({cycle})=>cycle<4),heard(late,'moving').filter(({cycle})=>cycle<4));
    for(const cycle of wide.cycles.moving.slice(4)){
      assert.deepEqual([cycle.stepMs,cycle.startLeadMs,cycle.endLeadMs],[e.step,e.unit*e.target,e.unit*e.target]);
      for(const event of heard(wide,'moving').filter(({cycle:i})=>i===cycle.index)){
        assert.equal(event.durationMs,e.gate);
        assert.equal(event.atMs,cycle.startMs+event.index*e.step);
      }
    }
    assert.deepEqual(wide.checkpoints.map(({index,units,leadMs,referenceBoundaryMs,movingBoundaryMs})=>
      [index,units,leadMs,referenceBoundaryMs,movingBoundaryMs]),
      e.advanced.map((units,i)=>[i,units,units*e.unit,e.ref[i+1],e.long[i+1]]));
  }
});

test('reference stays fixed, ordinals/pitches/rests are immutable, and every moving event uses the actual interval clock',()=>{
  for(const [id,e] of Object.entries(SIGNED)){
    const draft=actual(e.advanced);
    const a=auditionPlan(id,null,'reference');
    const b=auditionPlan(id,draft,'moving');
    const both=auditionPlan(id,draft,'both');
    assert.equal(both.durationMs,e.end);
    assert.deepEqual(heard(both,'reference'),a.events);
    assert.deepEqual(heard(both,'moving'),b.events);
    const sameCell=Array.from({length:6},(_,cycle)=>e.cell.flatMap((midi,index)=>midi===null?[]:[[cycle,index,midi]])).flat();
    assert.deepEqual(a.events.map(byCells),sameCell);
    assert.deepEqual(b.events.map(byCells),sameCell);
    for(const event of both.events){
      const w=both.cycles[event.voice][event.cycle];
      assert.equal(event.id,event.voice+'-'+event.cycle+'-'+event.index);
      close(event.atMs,w.startMs+(w.endMs-w.startMs)*event.index/e.cell.length);
      close(event.endMs,event.atMs+event.durationMs);
      close(event.hz,440*2**((event.midi-69)/12));
      assert.deepEqual([event.gain,event.pan],[.145,event.voice==='reference'?-.32:.32]);
      assert.ok(event.atMs>=w.startMs&&event.endMs<w.endMs);
    }
    const reset=auditionPlan(id,startingDraft(id),'both');
    assert.deepEqual(timing(reset.cycles.moving),e.ref);
    assert.deepEqual(heard(reset,'moving').map(({atMs,midi})=>[atMs,midi]),a.events.map(({atMs,midi})=>[atMs,midi]));
    assert.equal(grade(id,startingDraft(id)).passed,false);
  }
});

test('late single-cycle leap, paused / unequal increments, wrong direction and wrong signed destination are separate foils',()=>{
  for(const [id,e] of Object.entries(SIGNED)){
    const accepted=grade(id,actual(e.advanced));
    const leap=actual([0,0,0,e.target]);
    assert.deepEqual(grade(id,leap),{...accepted,uniform:false,passed:false});
    const late=auditionPlan(id,leap);
    assert.deepEqual(late.cycles.moving.slice(4),auditionPlan(id,actual(e.advanced)).cycles.moving.slice(4));
    assert.deepEqual(late.cycles.moving.slice(0,3).map(({stepMs})=>stepMs),[e.step,e.step,e.step]);
    assert.ok(late.cycles.moving[3].stepMs<e.step);
    assert.equal(grade(id,actual([0,e.target/2,e.target/2,e.target])).uniform,false);
    assert.equal(grade(id,actual([0,1,e.target/2,e.target])).uniform,false);
    const reverse=actual(e.advanced.map((n)=>-n));
    assert.deepEqual(grade(id,reverse),{...accepted,direction:false,landing:false,passed:false});
    const negative=auditionPlan(id,reverse,'moving');
    assert.deepEqual(timing(negative.cycles.moving),e.negative);
    assert.equal(negative.durationMs,e.negativeEnd);
    assert.ok(negative.cycles.moving.slice(0,4).every(({stepMs})=>stepMs>e.step));
    const undershoot=actual([0,0,1,2]);
    assert.deepEqual(grade(id,undershoot),{...accepted,landing:false,passed:false});
  }
});

test('explicit continue still audibly moves after early landing and neither zero nor overlong guessed tempo can play',()=>{
  for(const [id,e] of Object.entries(SIGNED)){
    const early=[e.target/2,e.target,e.target,e.target];
    const fixed=auditionPlan(id,actual(early));
    const changing=auditionPlan(id,actual(early,'continue'));
    assert.deepEqual(changing.cycles.moving.slice(0,4),fixed.cycles.moving.slice(0,4));
    assert.notDeepEqual(changing.cycles.moving.slice(4),fixed.cycles.moving.slice(4));
    for(const cycle of changing.cycles.moving.slice(4))
      assert.equal(cycle.endLeadMs-cycle.startLeadMs,e.target/2*e.unit);
    assert.deepEqual(grade(id,actual(early,'continue')),{...grade(id,actual(early)),lock:false,passed:false});
    for(const foil of [actual([0,0,0,0],'continue'),actual([0,0,e.target,-e.target],'continue')]){
      assert.equal(grade(id,foil).timing,false);
      assert.equal(auditionPlan(id,foil,'moving'),null);
      assert.ok(auditionPlan(id,foil,'reference').events.length>0);
    }
  }
  const dense=auditionPlan('transfer',actual([-8,8,8,8]),'moving');
  assert.equal(dense.cycles.moving[1].stepMs,51);
  assert.ok(dense.events.filter(({cycle})=>cycle===1).every(({durationMs})=>durationMs===.72*51));
  assert.ok(dense.events.filter(({cycle})=>cycle>=4).every(({durationMs})=>durationMs===105));
});

test('a missing phase, a written zero, and no finishing authorization remain distinguishable with no ghost tones',()=>{
  for(const [id,e] of Object.entries(SIGNED)){
    const empty=emptyDraft(id);
    const zero=startingDraft(id);
    assert.deepEqual(empty.phases,[null,null,null,null]);
    assert.deepEqual(zero.phases,[0,0,0,0]);
    const unset=auditionPlan(id,empty,'both');
    assert.deepEqual(heard(unset,'moving'),[]);
    assert.deepEqual(heard(unset,'reference'),auditionPlan(id,null,'reference').events);
    assert.ok(unset.cycles.moving.every(({startMs,endMs,stepMs})=>startMs===null&&endMs===null&&stepMs===null));
    const holes=actual([0,null,e.advanced[2],e.advanced[3]],null);
    const plan=auditionPlan(id,holes,'both');
    assert.deepEqual([...new Set(heard(plan,'moving').map(({cycle})=>cycle))],[0,3]);
    assert.deepEqual(plan.checkpoints.map(({units})=>units),holes.phases);
    assert.equal(plan.checkpoints[1].movingBoundaryMs,null);
    assert.deepEqual(heard(plan,'reference'),heard(unset,'reference'));
    assert.equal(grade(id,holes).complete,false);
  }
});

test('signed timing keyboard writes are exact, immutable, bounded and never import invented grades',()=>{
  assert.equal(getStudy('constructor'),null);
  assert.equal(emptyDraft('wrong'),null);
  const plain=structuredClone(emptyDraft('guide'));
  const changed=update('guide',plain,{type:'phase',index:1,value:-1});
  assert.deepEqual(changed.phases,[null,-1,null,null]);
  assert.ok(Object.isFrozen(changed.phases));
  assert.ok(!Object.isFrozen(plain.phases));
  for(const action of [{type:'phase',index:4,value:1},{type:'phase',index:'1',value:1},
    {type:'phase',index:1,value:-1},{type:'phase',index:1,value:5},{type:'phase',index:1,value:'1'},
    {type:'finish',value:'outcome'},{type:'pitch',value:64}])
    assert.strictEqual(update('guide',changed,action),changed);
  assert.deepEqual(update('guide',changed,{type:'phase',index:1,value:null}),emptyDraft('guide'));
  for(const bad of [null,{...changed,passed:true},{...changed,finish:'automatic'},{...changed,phases:Array(4)},
    {...changed,phases:[0,1,1,12]},{...changed,phases:[0,1,1,1,2]}]){
    assert.equal(grade('guide',bad),null);
    assert.equal(auditionPlan('guide',bad),null);
  }
});
