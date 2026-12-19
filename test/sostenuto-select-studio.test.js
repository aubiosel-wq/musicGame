import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan, emptyDraft, getStudy, grade, update } from '../src/sostenuto-select-studio-model.js';

const ORACLE = {
  guide: {
    meter:'4/4', tick:180, duration:2880, goal:[11,12], press:[1,2,3,4],
    notes:[
      ['low-1','low',48,0,5], ['upper-1','upper',67,6,7], ['upper-2','upper',69,8,9],
      ['upper-3','upper',64,10,11], ['upper-4','upper',72,13,15],
    ],
    rightAtLegal:['low-1','upper-1','upper-2'],
  },
  transfer: {
    meter:'6/8', tick:205, duration:3690, goal:[14,15], press:[4,5,6],
    notes:[
      ['low-1','low',45,0,7], ['upper-1','upper',72,1,4], ['low-2','low',52,3,8], ['upper-2','upper',69,8,9],
      ['upper-3','upper',71,10,11], ['upper-4','upper',67,12,13], ['upper-5','upper',76,16,18],
    ],
    rightAtLegal:['low-1','low-2','upper-2','upper-3','upper-4'],
  },
};

const set = (pedal,down,lift) => ({pedal,down,lift});
const find = (plan,id) => plan.events.find((row)=>row.id===id);
const ids = (events,flag) => events.filter((row)=>row[flag]).map(({id})=>id);
const written = ({id,role,midi,startTick,keyOffTick}) => [id,role,midi,startTick,keyOffTick];
const played = ({id,midi,atMs,keyOffMs,endMs}) => [id,midi,atMs,keyOffMs,endMs];

test('original note attacks/releases, pitch, and source clock do not change among all three actual realized pedal takes', () => {
  for(const [id,expected] of Object.entries(ORACLE)) {
    const study = getStudy(id);
    const [lift] = expected.goal;
    assert.deepEqual([study.meter,study.tickMs,study.durationMs,study.goal.supportThroughTick,study.goal.leaveByTick],
      [expected.meter,expected.tick,expected.duration,...expected.goal]);
    assert.deepEqual(study.notes.map(written),expected.notes);
    const baseline = auditionPlan(id,null,'dry');
    assert.equal(baseline.scope,'dry');
    for(const pedal of ['dry','center','right']) {
      const plan = auditionPlan(id,set(pedal,expected.press[0],lift));
      assert.deepEqual([plan.id,plan.scope,plan.pedal,plan.durationMs],[id,'draft',pedal,expected.duration]);
      assert.deepEqual(plan.events.map(written),expected.notes);
      assert.deepEqual(plan.events.map(({id,atMs,keyOffMs,gain,pan})=>[id,atMs,keyOffMs,gain,pan]),
        baseline.events.map(({id,atMs,keyOffMs,gain,pan})=>[id,atMs,keyOffMs,gain,pan]));
      for(const [i,event] of plan.events.entries()) {
        const [,role,midi,on,up]=expected.notes[i];
        assert.equal(event.hz,440*2**((midi-69)/12));
        assert.deepEqual([event.atMs,event.keyOffMs,event.endMs,event.durationMs,event.nominalDurationMs,event.gain,event.pan],
          [on*expected.tick,up*expected.tick,event.soundEndTick*expected.tick,
            (event.soundEndTick-on)*expected.tick,(up-on)*expected.tick,role==='low'?.20:.145,role==='low'?-.20:.23]);
        assert.ok(event.endMs>=event.keyOffMs&&event.endMs<=expected.duration);
      }
      assert.equal(new Set(plan.events.map(({id})=>id)).size,expected.notes.length);
    }
  }
});

test('same markers produce genuine center-selective and right-wide sustain, while choosing dry ignores markers', () => {
  for(const [id,expected] of Object.entries(ORACLE)) {
    const down=expected.press[0], [lift]=expected.goal;
    const center=draftPlan(id,'center',down,lift);
    const right=draftPlan(id,'right',down,lift);
    const dry=draftPlan(id,'dry',down,lift);
    const lows=expected.notes.filter(([,role])=>role==='low').map(([noteId])=>noteId);
    assert.deepEqual(center.capturedIds,lows);
    assert.deepEqual(right.capturedIds,[]);
    assert.deepEqual(dry.capturedIds,[]);
    assert.deepEqual(ids(center.events,'pedalExtended'),lows);
    assert.deepEqual(ids(right.events,'pedalExtended'),expected.rightAtLegal);
    assert.deepEqual(ids(dry.events,'pedalExtended'),[]);
    assert.deepEqual([dry.downTick,dry.liftTick],[null,null]);
    assert.deepEqual(ids(right.events,'heldAtDown'),ids(center.events,'heldAtDown'));
    assert.deepEqual(dry.events.map(played),auditionPlan(id,null,'dry').events.map(played));
    assert.ok(Object.values(grade(id,set('center',down,lift))).every(Boolean));
    assert.deepEqual(grade(id,set('right',down,lift)),{
      complete:true,ordered:true,mode:false,capture:false,lowSupport:true,upperClean:false,passed:false,
    });
    assert.deepEqual(grade(id,set('dry',null,null)),{
      complete:true,ordered:true,mode:false,capture:false,lowSupport:false,upperClean:true,passed:false,
    });
  }
});
const draftPlan = (id,pedal,down,lift) => auditionPlan(id,set(pedal,down,lift));

test('equality orders old nominal releases, pedal action, then new note attacks on the same tick', () => {
  for(const pedal of ['right','center']) {
    const plan=draftPlan('transfer',pedal,4,14);
    assert.deepEqual([find(plan,'upper-1').heldAtDown,find(plan,'upper-1').pedalExtended,find(plan,'upper-1').soundEndTick],
      [false,false,4]); // old upper key release happens first
  }
  const pressedBeforeE=draftPlan('transfer','center',3,14);
  assert.deepEqual(pressedBeforeE.capturedIds,['low-1','upper-1']);
  assert.deepEqual([find(pressedBeforeE,'low-2').captured,find(pressedBeforeE,'low-2').soundEndTick],[false,8]);
  assert.deepEqual([find(pressedBeforeE,'upper-1').captured,find(pressedBeforeE,'upper-1').soundEndTick],[true,14]);
  const rightBeforeE=draftPlan('transfer','right',3,14);
  assert.deepEqual([find(rightBeforeE,'low-2').heldAtDown,find(rightBeforeE,'low-2').soundEndTick],[false,14]);
  const selectedAtZero=draftPlan('guide','center',0,11);
  assert.deepEqual(selectedAtZero.capturedIds,[]);
  assert.equal(find(selectedAtZero,'low-1').soundEndTick,5);
  const releaseEqualsLift=draftPlan('guide','right',2,11);
  assert.equal(find(releaseEqualsLift,'upper-3').pedalExtended,false);
  assert.equal(find(releaseEqualsLift,'upper-3').soundEndTick,11);
});

test('independent exact corrective foils change only the physics they purport to compare', () => {
  for(const [id,expected] of Object.entries(ORACLE)) {
    const down=expected.press[0], [goalStart,goalEnd]=expected.goal;
    const base=draftPlan(id,'center',down,goalStart);
    const early=grade(id,set('center',down,goalStart-1));
    assert.deepEqual(early,{ ...grade(id,set('center',down,goalStart)),lowSupport:false,passed:false });
    const actualEarly=draftPlan(id,'center',down,goalStart-1);
    assert.deepEqual(actualEarly.capturedIds,base.capturedIds);
    assert.deepEqual(actualEarly.events.filter(({role})=>role==='upper').map(played),
      base.events.filter(({role})=>role==='upper').map(played));
    const excess=grade(id,set('center',down,goalEnd+1));
    assert.ok(excess.capture&&excess.upperClean&&!excess.lowSupport&&!excess.passed);
    const late=grade(id,set('center',expected.press.at(-1)+1,goalStart));
    assert.ok(late.mode&&!late.capture&&!late.lowSupport&&!late.passed);
    const earlyRelease=draftPlan(id,'center',down,down+1);
    assert.deepEqual(earlyRelease.capturedIds,base.capturedIds);
    assert.deepEqual(earlyRelease.events.map(played),auditionPlan(id,null,'dry').events.map(played));
  }
});

test('all offered choices across two cases match independent original event-ledger computation and multiple valid plans', () => {
  for(const [id,expected] of Object.entries(ORACLE)) {
    const {downTicks,liftTicks,tickCount}=getStudy(id);
    assert.deepEqual(downTicks,Array.from({length:tickCount-1},(_,i)=>i));
    assert.deepEqual(liftTicks,Array.from({length:tickCount},(_,i)=>i+1));
    const solutions=[];
    for(const pedal of ['center','right']) for(const down of downTicks) for(const lift of liftTicks) {
      const edit=set(pedal,down,lift), emitted=auditionPlan(id,edit), verdict=grade(id,edit);
      if(down>=lift) {
        assert.equal(emitted,null);
        assert.equal(verdict.passed,false);
        continue;
      }
      const expectedNotes=expected.notes.map(([noteId,,midi,on,up])=>{
        const latch=pedal==='center'&&on<down&&up>down;
        const effect=(latch||pedal==='right')&&up>down&&up<lift;
        return [noteId,midi,on,up,effect?lift:up,latch,effect];
      });
      assert.deepEqual(emitted.events.map(({id,midi,startTick,keyOffTick,soundEndTick,captured,pedalExtended}) =>
        [id,midi,startTick,keyOffTick,soundEndTick,captured,pedalExtended]),expectedNotes);
      const accepted=pedal==='center'&&expected.press.includes(down)&&expected.goal.includes(lift);
      assert.equal(verdict.passed,accepted,[id,pedal,down,lift].join(':'));
      if(accepted) solutions.push([down,lift]);
    }
    assert.deepEqual(solutions,expected.press.flatMap((down)=>expected.goal.map((lift)=>[down,lift])));
  }
});

test('write only bounded pedal fields; partial/reversed choice cannot supply a draft sound or false result', () => {
  assert.equal(getStudy('constructor'),null);
  assert.equal(emptyDraft('wrong'),null);
  const start=emptyDraft('guide');
  assert.equal(auditionPlan('guide',start),null);
  assert.ok(auditionPlan('guide',null,'dry'));
  const mode=update('guide',start,{type:'pedal',value:'center'});
  const partial=update('guide',mode,{type:'down',value:2});
  assert.equal(grade('guide',partial).complete,false);
  assert.equal(auditionPlan('guide',partial),null);
  assert.strictEqual(update('guide',partial,{type:'down',value:'2'}),partial);
  assert.strictEqual(update('guide',partial,{type:'down',value:15}),partial);
  assert.strictEqual(update('guide',partial,{type:'note',value:48}),partial);
  const reversed=update('guide',partial,{type:'lift',value:2});
  assert.equal(grade('guide',reversed).complete,true);
  assert.equal(grade('guide',reversed).ordered,false);
  assert.equal(auditionPlan('guide',reversed),null);
  const actual=update('guide',reversed,{type:'lift',value:11});
  const foil=update('guide',actual,{type:'pedal',value:'right'});
  assert.deepEqual(actual,set('center',2,11));
  assert.deepEqual(foil,set('right',2,11));
  assert.ok(Object.isFrozen(actual));
  assert.equal(auditionPlan('guide',actual,'reference'),null);
  assert.equal(grade('guide',{...actual,midi:48}),null);
  assert.equal(auditionPlan('guide',{...actual,reviewed:true}),null);
});
