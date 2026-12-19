import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  getStudy,localStringOptions,adjacentDoubleStop,emptyDraft,update,grade,auditionPlan
} from '../src/violin-divisi-studio-model.js';

const source={
  guide:[[[55,62],0,850],[[62,69],1100,850]],
  transfer:[[[62,66],0,900],[[64,69],1150,850]]
};
const players=['p1','p2','p3','p4'];
const balancedA=['low','high','low','high'],balancedB=['high','high','low','low'];
const allBoth=Array(4).fill('both');
function fill(d,id,take,slot,method,assignments=[]){
  let out=update(id,d,{kind:'method',take,slot,value:method});
  for(const [i,value] of assignments.entries())out=update(id,out,{kind:'assign',take,slot,player:players[i],value});
  return out;
}
function signed(id){
  let d=emptyDraft(id);
  d=id==='guide'?fill(d,id,'a',0,'double',allBoth):fill(d,id,'a',0,'blocked');
  d=fill(d,id,'a',1,'double',allBoth);
  d=fill(d,id,'b',0,'divisi',balancedA);
  return fill(d,id,'b',1,'divisi',balancedB);
}
const carriers=(p,slot,role)=>p.events.filter(e=>e.slot===slot&&e.role===role);
const noteBits=events=>events.map(e=>[e.noteId,e.midi,e.atMs,e.durationMs]);

test('standard violin strings and local offsets require two physically adjacent distinct strings',()=>{
  const s=getStudy('guide');
  assert.deepEqual(s.strings.map(x=>[x.id,x.openMidi]),[['G',55],['D',62],['A',69],['E',76]]);
  assert.deepEqual(s.localPosition,{minOffset:0,maxOffset:5});
  assert.deepEqual(localStringOptions(55),[{string:'G',stringIndex:0,offset:0,midi:55}]);
  assert.deepEqual(localStringOptions(60),[{string:'G',stringIndex:0,offset:5,midi:60}]);
  assert.deepEqual(localStringOptions(61),[]);
  assert.deepEqual(localStringOptions(66),[{string:'D',stringIndex:1,offset:4,midi:66}]);
  assert.deepEqual(localStringOptions('62'),[]);
  assert.deepEqual(adjacentDoubleStop(64,69).map(e=>[e.string,e.offset]),[['D',2],['A',0]]);
  assert.equal(adjacentDoubleStop(62,66),null,'local same D string');
  assert.equal(adjacentDoubleStop(55,69),null,'different but nonadjacent G and A');
  assert.deepEqual(s.players.map(p=>[p.id,p.desk]),[['p1',1],['p2',1],['p3',2],['p4',2]]);
  assert.equal(s.physicalTechniqueAssessed,false);
});

test('public source has fixed written registers and clocks, held-out geometry verdict is not disclosed',()=>{
  for(const id of ['guide','transfer']){
    const s=getStudy(id),p=auditionPlan(id);
    assert.deepEqual(s.slots.map(c=>[c.notes.map(n=>n.midi),c.atMs,c.durationMs]),source[id]);
    assert(s.slots.every(c=>!Object.hasOwn(c,'expected')&&!Object.hasOwn(c,'expectedMethod')));
    assert.equal(p.durationMs,id==='guide'?2150:2200);
    assert.deepEqual(p.events.map(e=>[e.slot,e.role,e.midi,e.atMs,e.durationMs]),source[id].flatMap(([Midis,a,z],i)=>
      Midis.map((m,j)=>[i,j===0?'low':'high',m,a,z])));
    assert(p.events.every(e=>e.voice==='reference'&&e.player===null&&e.string===null));
  }
  assert.deepEqual(getStudy('transfer').slots.map(c=>c.brief.a),['evaluate','double']);
});

test('guide four real double stops vs 2+2 divisi keeps pitches, timing, distinct players and role IDs',()=>{
  const d=signed('guide'),r=grade('guide',d),fixed=auditionPlan('guide'),a=auditionPlan('guide','a',d),b=auditionPlan('guide','b',d);
  assert(r.pass&&r.complete);
  assert.equal(a.events.length,16);
  assert.equal(b.events.length,8);
  for(let slot=0;slot<2;slot++){
    for(const role of ['low','high']){
      const want=fixed.events.find(e=>e.slot===slot&&e.role===role);
      const aa=carriers(a,slot,role),bb=carriers(b,slot,role);
      assert.equal(aa.length,4);assert.equal(bb.length,2);
      assert.equal(new Set(aa.map(e=>e.player)).size,4);assert.equal(new Set(bb.map(e=>e.player)).size,2);
      for(const e of [...aa,...bb]) assert.deepEqual(noteBits([e]),noteBits([want]));
    }
    for(const player of players){
      const doubles=a.events.filter(e=>e.slot===slot&&e.player===player);
      assert.deepEqual(doubles.map(e=>e.role),['low','high']);
      assert.equal(new Set(doubles.map(e=>e.string)).size,2);
      assert.equal(b.events.filter(e=>e.slot===slot&&e.player===player).length,1);
    }
  }
  assert.notDeepEqual(carriers(b,0,'low').map(e=>e.player),carriers(b,1,'low').map(e=>e.player));
});

test('all six balanced player splits satisfy the local divisi brief, per desk splits not required',()=>{
  for(const id of ['guide','transfer']){
    for(let slot=0;slot<2;slot++){
      const valid=[];
      for(const p0 of ['low','high','both'])for(const p1 of ['low','high','both'])
      for(const p2 of ['low','high','both'])for(const p3 of ['low','high','both']){
        const pattern=[p0,p1,p2,p3],d=fill(signed(id),id,'b',slot,'divisi',pattern);
        const s=grade(id,d).takes[1].slots[slot];
        const correct=pattern.filter(p=>p==='low').length===2&&pattern.filter(p=>p==='high').length===2;
        assert.equal(s.pass,correct,JSON.stringify({id,slot,pattern}));
        if(s.pass)valid.push(pattern.join(','));
      }
      assert.equal(valid.length,6);
      assert(valid.includes('low,low,high,high'),'a desk need not be explicitly split');
    }
  }
});

test('heldout local same-D cell is explicitly unavailable in A; B keeps same-string notes on separate players',()=>{
  const d=signed('transfer'),r=grade('transfer',d),a=auditionPlan('transfer','a',d),b=auditionPlan('transfer','b',d);
  assert(r.pass&&r.complete);
  const blocked=r.takes[0].slots[0];
  assert(blocked.blockedPass&&blocked.pass&&!blocked.pairPossible);
  assert(!blocked.coveragePass&&!blocked.coverageRequired&&blocked.lowCount===0&&blocked.highCount===0);
  assert.equal(a.events.filter(e=>e.slot===0).length,0);
  assert.equal(a.events.filter(e=>e.slot===1).length,8);
  assert.deepEqual(a.omitted,[{slot:0,player:null,desk:null,roles:['low','high'],reason:'declared-blocked'}]);
  assert.deepEqual(carriers(b,0,'low').map(e=>[e.midi,e.string,e.offset]),[[62,'D',0],[62,'D',0]]);
  assert.deepEqual(carriers(b,0,'high').map(e=>[e.midi,e.string,e.offset]),[[66,'D',4],[66,'D',4]]);
  assert.equal(new Set(b.events.filter(e=>e.slot===0).map(e=>e.player)).size,4);
  assert.equal(a.events[0].atMs,1150,'blocked slot does not advance the remaining event clock');
});

test('illegal same-D double claims do not create a single phantom carrier or cover a missing line',()=>{
  const d=fill(signed('transfer'),'transfer','a',0,'double',allBoth),r=grade('transfer',d),plan=auditionPlan('transfer','a',d);
  const failed=r.takes[0].slots[0];
  assert(failed.complete&&!failed.pass&&!failed.physicalPass&&!failed.coveragePass&&!failed.methodPass);
  assert.equal(plan.events.filter(e=>e.slot===0).length,0);
  assert.deepEqual(plan.omitted.filter(e=>e.slot===0).map(e=>[e.player,e.reason]),players.map(p=>[p,'same-string']));
  const partial=fill(signed('transfer'),'transfer','b',0,'divisi',['both','low','high','high']);
  const mixed=grade('transfer',partial).takes[1].slots[0];
  assert(mixed.coveragePass&&!mixed.physicalPass&&!mixed.occupancyPass&&!mixed.pass);
  assert.equal(auditionPlan('transfer','b',partial).events.filter(e=>e.slot===0).length,3);
  assert(!auditionPlan('transfer','b',partial).events.some(e=>e.slot===0&&e.player==='p1'));
});

test('method, balanced coverage, filled seats, and physical possibility are not substitute evidence',()=>{
  const d=fill(signed('guide'),'guide','b',0,'divisi',['low','low','low','high']);
  const imbalanced=grade('guide',d).takes[1].slots[0];
  assert(imbalanced.physicalPass&&imbalanced.occupancyPass&&imbalanced.coveragePass&&imbalanced.methodPass);
  assert(!imbalanced.balancePass&&!imbalanced.assignmentPass&&!imbalanced.pass);
  const other=fill(signed('guide'),'guide','a',0,'divisi',allBoth);
  const declared=grade('guide',other).takes[0].slots[0];
  assert(declared.doubleDutyPass&&declared.physicalPass&&!declared.methodPass&&!declared.pass);
  const invented=fill(signed('guide'),'guide','a',0,'blocked');
  assert(!grade('guide',invented).pass);
  assert(grade('guide',invented).takes[0].slots[0].pairPossible);
  const missing=fill(signed('transfer'),'transfer','a',0,null);
  assert(!grade('transfer',missing).complete&&!grade('transfer',missing).pass);
});

test('stale, malformed and forged blocked assignments cannot grade, while public and plan snapshots cannot change originals',()=>{
  const base=emptyDraft('guide');
  assert.deepEqual(update('guide',base,{kind:'assign',take:'a',slot:0,player:1,value:'both'}),base);
  assert.deepEqual(update('guide',base,{kind:'method',take:'z',slot:0,value:'double'}),base);
  assert.deepEqual(update('guide',base,{kind:'assign',take:'a',slot:2,player:'p2',value:'both'}),base);
  assert(!grade('guide',emptyDraft('transfer')).complete);
  const blocked=signed('transfer');
  const attempted=update('transfer',blocked,{kind:'assign',take:'a',slot:0,player:'p1',value:'both'});
  assert.deepEqual(attempted,blocked,'explicit blocked cells ignore playing claims until method changes');
  const forged=signed('transfer');forged.takes[0].slots[0].players[0]='both';
  assert(!grade('transfer',forged).pass);
  assert.equal(auditionPlan('transfer','a',forged).events.filter(e=>e.slot===0).length,0);
  assert.equal(auditionPlan('guide','whole'),null);
  for(const id of [null,undefined,'__proto__','constructor','unavailable']){
    assert.equal(getStudy(id),null);assert.equal(grade(id,base),null);assert.equal(auditionPlan(id),null);
  }
  const view=getStudy('guide'),plan=auditionPlan('guide');
  view.strings[0].openMidi=0;view.slots[0].notes[0].midi=0;plan.events[0].midi=0;
  assert.equal(getStudy('guide').strings[0].openMidi,55);
  assert.equal(auditionPlan('guide').events[0].midi,55);
});
