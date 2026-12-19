import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan,emptyDraft,getStudy,grade,update } from '../src/trombone-slide-studio-model.js';

const ORACLE = {
  guide:{ targets:[53,52], clocks:[120,390,870,1210,1460], routes:[[[1,3],[2,3]],[[6,4],[7,4]]],
    split:[[[1,3],[7,4]],[[6,4],[2,3]]] },
  transfer:{ targets:[53,51], clocks:[160,510,1130,1570,1820], routes:[[[1,3],[3,3]]],
    split:[[[6,4],[3,3]]] },
};
const GRID={
  2:[46,45,44,43,42,41,40],
  3:[53,52,51,50,49,48,47],
  4:[58,57,56,55,54,53,52],
  5:[62,61,60,59,58,57,56],
};
const NOTES=Object.entries(GRID).flatMap(([p,pitches])=>pitches.map((midi,index)=>[index+1,Number(p),midi]));
const hz=(midi)=>440 * Math.pow(2,(midi-69)/12);
const write=(a,b,claim=null)=>({endpoints:[a,b].map(([position,partial])=>({position,partial})),claim});
const point=({atMs,midi,curve})=>[atMs,midi,curve];
const world=({id,kind,atMs,endMs,fromIndex,toIndex,fromPosition,toPosition,fromPartial,toPartial})=>
  [id,kind,atMs,endMs,fromIndex,toIndex,fromPosition,toPosition,fromPartial,toPartial];

test('both public briefs disclose musical score and supported choices, not preferred physical positions', () => {
  for(const [id,{targets,clocks}] of Object.entries(ORACLE)) {
    const study=getStudy(id);
    assert.deepEqual(study.targets.map(({midi})=>midi),targets);
    assert.deepEqual(study.targets.map(({pitch})=>pitch),id==='guide'?['F3','E3']:['F3','E♭3']);
    assert.deepEqual(study.positions,[1,2,3,4,5,6,7]);
    assert.deepEqual(study.partials,[2,3,4,5]);
    assert.deepEqual(study.claims.map(({id})=>id),[2,3,4,5,'partial-change']);
    assert.deepEqual(Object.values(study.timing),clocks);
    assert.ok(study.targets.every((row)=>!Object.hasOwn(row,'position')&&!Object.hasOwn(row,'partial')));
    const reference=auditionPlan(id,null,'reference');
    const [from,leave,arrive,end,durationMs]=clocks;
    assert.deepEqual([reference.id,reference.scope,reference.kind,reference.durationMs],
      [id,'reference','reference',durationMs]);
    assert.deepEqual(reference.endpoints.map(({midi,position,partial})=>[midi,position,partial]),
      targets.map((midi)=>[midi,null,null]));
    assert.deepEqual(reference.events.map(({atMs,endMs,points})=>[atMs,endMs,...points.map(point)]),[
      [from,leave,[from,targets[0],'set'],[leave,targets[0],'set']],
      [arrive,end,[arrive,targets[1],'set'],[end,targets[1],'set']],
    ]);
    assert.ok(reference.phases.every(({fromPosition,toPosition,fromPartial,toPartial})=>
      fromPosition===null&&toPosition===null&&fromPartial===null&&toPartial===null));
  }
});

test('equivalent guide alternate positions produce the same note frequencies but genuinely different one-partial route evidence', () => {
  const plans=[];
  for(const [id,{targets,clocks,routes}] of Object.entries(ORACLE)){
    for(const [a,b] of routes){
      const same=a[1];
      assert.equal(same,b[1]);
      const draft=write(a,b,same);
      assert.ok(Object.values(grade(id,draft)).every(Boolean));
      const plan=auditionPlan(id,draft);
      if(id==='guide')plans.push(plan);
      const [start,leave,arrive,end,durationMs]=clocks;
      assert.deepEqual([plan.kind,plan.durationMs,plan.events.length],['glide',durationMs,1]);
      const [event]=plan.events;
      assert.deepEqual([event.role,event.atMs,event.endMs,event.durationMs],['slide',start,end,end-start]);
      assert.deepEqual(event.points.map(point),[
        [start,targets[0],'set'],[leave,targets[0],'set'],[arrive,targets[1],'exponential'],[end,targets[1],'set'],
      ]);
      assert.deepEqual(plan.phases.map(world),[
        ['from','hold',start,leave,0,0,a[0],a[0],same,same],
        ['slide','glide',leave,arrive,0,1,a[0],b[0],same,same],
        ['to','hold',arrive,end,1,1,b[0],b[0],same,same],
      ]);
      assert.ok(event.points.every(({midi,hz:f})=>f===hz(midi)));
    }
  }
  assert.deepEqual(plans[0].events,plans[1].events);
  assert.notDeepEqual(plans[0].phases,plans[1].phases);
  assert.notDeepEqual(plans[0].endpoints,plans[1].endpoints);
});

test('same written endpoints on different partials are two real constant pitches with no fictional glide', () => {
  for(const [id,{targets,clocks,split}] of Object.entries(ORACLE)) {
    const [start,leave,arrive,end]=clocks;
    for(const [a,b] of split) {
      const correctClassification=write(a,b,'partial-change');
      const actual=grade(id,correctClassification);
      assert.deepEqual(actual,{
        complete:true,endpoints:true,fromPitch:true,toPitch:true,samePartial:false,
        moves:true,evidence:true,passed:false,
      });
      assert.equal(grade(id,write(a,b,a[1])).evidence,false);
      const plan=auditionPlan(id,correctClassification);
      assert.equal(plan.kind,'split');
      assert.deepEqual(plan.events, auditionPlan(id,null,'reference').events);
      assert.deepEqual(plan.events.map(({role,atMs,endMs,points})=>[role,atMs,endMs,...points.map(point)]),[
        ['from',start,leave,[start,targets[0],'set'],[leave,targets[0],'set']],
        ['to',arrive,end,[arrive,targets[1],'set'],[end,targets[1],'set']],
      ]);
      assert.deepEqual(plan.phases.map(world),[
        ['from','hold',start,leave,0,0,a[0],a[0],a[1],a[1]],
        ['gap','gap',leave,arrive,null,null,null,null,null,null],
        ['to','hold',arrive,end,1,1,b[0],b[0],b[1],b[1]],
      ]);
      assert.ok(plan.events.every(({atMs,endMs})=>endMs<=leave||atMs>=arrive));
    }
  }
});

test('wrong actual pitch, wrong explicit evidence, and a stationary same-partial note are separate foils', () => {
  const technicallyRight=write([1,3],[2,3],3);
  const wrongClaim=write([1,3],[2,3],4);
  const noClaim=write([1,3],[2,3]);
  assert.deepEqual(auditionPlan('guide',wrongClaim),auditionPlan('guide',technicallyRight));
  assert.deepEqual(auditionPlan('guide',noClaim),auditionPlan('guide',technicallyRight));
  assert.deepEqual(grade('guide',wrongClaim),{ ...grade('guide',technicallyRight),evidence:false,passed:false });
  assert.deepEqual(grade('guide',noClaim),{ ...grade('guide',technicallyRight),complete:false,evidence:false,passed:false });
  const otherEnd=write([1,3],[3,3],3);
  assert.deepEqual(grade('guide',otherEnd),{ ...grade('guide',technicallyRight),endpoints:false,toPitch:false,passed:false });
  assert.deepEqual(auditionPlan('guide',otherEnd).events[0].points.map(({midi})=>midi),[53,53,51,51]);
  const stationary=write([1,3],[1,3],3);
  assert.deepEqual(grade('guide',stationary),{
    complete:true,endpoints:false,fromPitch:true,toPitch:false,samePartial:true,moves:false,evidence:true,passed:false,
  });
  const still=auditionPlan('guide',stationary);
  assert.equal(still.kind,'steady');
  assert.deepEqual(still.events[0].points.map(point),[[120,53,'set'],[1210,53,'set']]);
  const samePositionDifferentPartial=write([1,2],[1,3],'partial-change');
  assert.equal(grade('guide',samePositionDifferentPartial).samePartial,false);
  assert.equal(auditionPlan('guide',samePositionDifferentPartial).kind,'split');
});

test('independent hard-coded chart and native recipe taxonomy agree for all 784 ordered physical pairs in each case', () => {
  for(const [id,{targets,routes}] of Object.entries(ORACLE)){
    let passes=0;
    for(const a of NOTES)for(const b of NOTES){
      const [aPos,aPartial,aMidi]=a;
      const [bPos,bPartial,bMidi]=b;
      const same=aPartial===bPartial;
      const moves=aPos!==bPos;
      const actualFrom=aMidi===targets[0],actualTo=bMidi===targets[1];
      const expectation=actualFrom&&actualTo&&same&&moves;
      const claim=same?aPartial:'partial-change';
      const draft=write(a,b,claim);
      const result=grade(id,draft);
      assert.deepEqual(result,{
        complete:true,endpoints:actualFrom&&actualTo,fromPitch:actualFrom,toPitch:actualTo,samePartial:same,
        moves,evidence:true,passed:expectation,
      });
      if(expectation)passes++;
      const plan=auditionPlan(id,draft);
      assert.deepEqual(plan.endpoints.map(({position,partial,midi})=>[position,partial,midi]),[a,b]);
      assert.deepEqual([plan.kind,plan.events.length],[same?(moves?'glide':'steady'):'split',same?1:2]);
      assert.equal(plan.events[0].points[0].midi,aMidi);
      assert.equal(plan.events.at(-1).points.at(-1).midi,bMidi);
      for(const {gain,pan,points} of plan.events) {
        assert.equal(gain,.16);
        assert.equal(pan,0);
        assert.ok(points.every((point)=>point.hz===hz(point.midi)));
      }
    }
    assert.equal(passes,routes.length);
  }
});

test('partial/blank exercises preserve clock but never fill in a missing endpoint or mint evidence', () => {
  const empty=emptyDraft('transfer');
  const blank=auditionPlan('transfer',empty);
  assert.equal(blank.kind,'partial');
  assert.deepEqual(blank.events,[]);
  assert.deepEqual(blank.phases.map(({kind})=>kind),['silence','gap','silence']);
  let draft=update('transfer',empty,{type:'position',index:1,value:3});
  const onlyPosition=auditionPlan('transfer',draft);
  assert.deepEqual(onlyPosition.events,[]);
  assert.deepEqual(onlyPosition.endpoints[1],{index:1,position:3,partial:null,midi:null,pitch:null,hz:null});
  draft=update('transfer',draft,{type:'partial',index:1,value:3});
  draft=update('transfer',draft,{type:'claim',value:3});
  const result=auditionPlan('transfer',draft);
  assert.deepEqual(result.events.map(({id,atMs,endMs,points})=>[id,atMs,endMs,points.map(point)]),
    [['to',1130,1570,[[1130,51,'set'],[1570,51,'set']]]]);
  assert.deepEqual(grade('transfer',draft),{
    complete:false,endpoints:false,fromPitch:false,toPitch:true,samePartial:false,moves:false,evidence:false,passed:false,
  });
  assert.ok(Object.isFrozen(result.events[0].points[0]));
});

test('bounds reject invalid positions, partials, wrong numeric formats, and unexpected draft data', () => {
  assert.equal(getStudy('toString'),null);
  assert.equal(emptyDraft('unknown'),null);
  const draft=structuredClone(emptyDraft('guide'));
  const correct=update('guide',draft,{type:'position',index:0,value:1});
  assert.strictEqual(update('guide',correct,{type:'position',index:0,value:1}),correct);
  for(const action of [
    {type:'position',index:0,value:8},{type:'position',index:1,value:0},{type:'position',index:2,value:1},
    {type:'position',index:'0',value:1},{type:'partial',index:0,value:1},{type:'partial',index:0,value:'3'},
    {type:'claim',value:'continuous'},{type:'note',value:53},
  ]) assert.strictEqual(update('guide',correct,action),correct);
  assert.ok(!Object.isFrozen(draft.endpoints[0]));
  assert.ok(Object.isFrozen(correct.endpoints[0]));
  assert.equal(draft.endpoints[0].position,null);
  for(const bad of [
    null,{...correct,passed:true},{...correct,claim:6},{...correct,endpoints:[{position:8,partial:4},correct.endpoints[1]]},
    {...correct,endpoints:Array(2)},{...correct,endpoints:[{...correct.endpoints[0],pitch:53},correct.endpoints[1]]},
  ]){
    assert.equal(auditionPlan('guide',bad),null);
    assert.equal(grade('guide',bad),null);
  }
  assert.equal(auditionPlan('guide',correct,'both'),null);
});
