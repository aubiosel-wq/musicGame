import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/appoggiatura-time-atelier-model.js';

function write(id,start,resolve,end,join='reattack'){
  return [['start',start],['resolve',resolve],['end',end],['join',join]]
    .reduce((d,[type,value])=>update(id,d,{type,value}),emptyDraft(id));
}
const tickEvents=(p,voice,tick)=>p.events.filter(e=>e.voice===voice).map(e=>[e.midi,(e.atMs-80)/tick,(e.endMs-80)/tick]);

test('two original owner spans and the pickup/downbeat are immutable',()=>{
  assert.deepEqual(getStudy('guide').owner,{midi:64,start:4,end:8,graceMidi:65});
  const s=getStudy('transfer');
  assert.deepEqual(s.owner,{midi:59,start:6,end:12,graceMidi:57});
  assert.deepEqual(s.barStarts,[6,18]);
  assert.deepEqual(s.beatStarts,[0,6,12,18]);
  assert.equal(s.prior.midi,s.owner.graceMidi);
  assert.throws(()=>{s.bass[0].midi=0;},TypeError);
  assert.equal(getStudy('__proto__'),null);
});

test('correct student boundaries keep prior note and resolve at the requested ratio',()=>{
  for(const [id,times,clock,duration,melody,bass] of [
    ['guide',[4,6,8],180,3040,[[67,0,4],[65,4,6],[64,6,8],[62,9,16]],[[55,0,4],[60,4,8],[55,8,16]]],
    ['transfer',[6,10,12],150,3760,[[57,0,6],[57,6,10],[59,10,12],[57,13,24]],[[50,0,6],[55,6,12],[50,12,24]]]
  ]){
    const d=write(id,...times);
    assert.deepEqual(Object.values(grade(id,d)),Array(9).fill(true));
    const mix=auditionPlan(id,d),solo=auditionPlan(id,d,'melody');
    assert.equal(mix.durationMs,duration);
    assert.equal(solo.durationMs,duration);
    assert.deepEqual(tickEvents(mix,'melody',clock),melody);
    assert.deepEqual(solo.events,mix.events.filter(e=>e.voice==='melody'));
    assert.deepEqual(tickEvents(mix,'bass',clock),bass);
    assert.ok(mix.events.every(e=>e.gain===.09&&e.hz>0&&e.wave==='sine'));
    assert.throws(()=>mix.events.pop(),TypeError);
  }
});

test('wrong borrowing, wrong ratio and same-pitch continuation are actual sounding counterfactuals',()=>{
  const borrow=write('guide',2,4,8),regular=write('guide',4,6,8);
  const a=auditionPlan('guide',borrow),b=auditionPlan('guide',regular);
  assert.deepEqual(tickEvents(a,'melody',180),[[67,0,2],[65,2,4],[64,4,8],[62,9,16]]);
  assert.deepEqual(tickEvents(a,'bass',180),tickEvents(b,'bass',180));
  assert.deepEqual(a.events.filter(e=>e.voice==='melody').map(e=>e.midi),b.events.filter(e=>e.voice==='melody').map(e=>e.midi));
  assert.equal(grade('guide',borrow).ownerEnd,true);
  assert.equal(grade('guide',borrow).priorPreserved,false);
  assert.equal(grade('guide',borrow).bassAnchor,false);
  const equal=write('transfer',6,9,12);
  assert.deepEqual(tickEvents(auditionPlan('transfer',equal,'melody'),'melody',150),[[57,0,6],[57,6,9],[59,9,12],[57,13,24]]);
  assert.deepEqual({...grade('transfer',equal),split:true,passed:true},grade('transfer',write('transfer',6,10,12)));
  const linked=write('transfer',6,10,12,'merge');
  assert.deepEqual(tickEvents(auditionPlan('transfer',linked,'melody'),'melody',150),[[57,0,10],[59,10,12],[57,13,24]]);
  const g=grade('transfer',linked);
  assert.ok(g.ownerStart&&g.ownerEnd&&g.split&&g.priorPreserved);
  assert.equal(g.attack,false);
  assert.equal(g.bassAnchor,false);
  assert.equal(g.passed,false);
});

test('physical order and bounded inputs gate sound, allow incomplete edits, and never mutate',()=>{
  const d=emptyDraft('guide'),start=update('guide',d,{type:'start',value:4});
  assert.equal(d.start,null);
  assert.equal(auditionPlan('guide',start),null);
  assert.equal(auditionPlan('transfer',start),null);
  assert.equal(update('guide',start,{type:'start',value:4.5}),null);
  assert.equal(update('guide',start,{type:'start',value:0}),null);
  assert.equal(update('guide',start,{type:'end',value:10}),null);
  assert.equal(update('guide',start,{type:'join',value:'merge'}),null);
  assert.equal(update('guide',start,{type:'end',get value(){throw Error('accessor');}}),null);
  assert.equal(auditionPlan('guide',write('guide',4,8,8)),null);
  assert.equal(auditionPlan('transfer',write('transfer',7,10,12,'merge')),null);
  assert.equal(auditionPlan('guide',write('guide',4,6,8),'bass'),null);
  assert.equal(grade('guide',write('guide',4,6,9)).ownerEnd,false);
  assert.equal(update('guide',start,{type:'start',value:null}).start,null);
});

test('exhaustively distinguishes correct source realizations from renderable foils',()=>{
  let trials=0,playable=0,passes=0;
  for(const [id,max,goal,joins] of [['guide',9,[4,6,8],['reattack']],['transfer',13,[6,10,12],['reattack','merge']]]){
    for(const join of joins)for(let at=1;at<=max;at++)for(let to=1;to<=max;to++)for(let end=1;end<=max;end++){
      const d=write(id,at,to,end,join),g=grade(id,d);
      const expect=at<to&&to<end&&(join==='reattack'||at<=6);
      assert.equal(Boolean(auditionPlan(id,d)),expect);
      assert.equal(g.valid,expect);
      assert.equal(g.passed,join==='reattack'&&at===goal[0]&&to===goal[1]&&end===goal[2]);
      trials++;playable+=Number(g.valid);passes+=Number(g.passed);
    }
  }
  assert.deepEqual([trials,playable,passes],[5123,621,2]);
});
