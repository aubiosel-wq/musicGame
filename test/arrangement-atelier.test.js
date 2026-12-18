import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENARIOS,ORIGINAL,blankArrangement,compareMelody,assessArrangement,arrangementPlan,writtenPitch} from '../src/arrangement-atelier-model.js';
import {arrangementTargets} from '../src/arrangement-atelier-scene.js';

const setup=(owners,parts,pitches)=>({
  spans:owners.map(player=>({owners:[player],octaves:0})),
  support:pitches.map((pitch,i)=>({pitch,player:Array.isArray(parts)?parts[i]:parts})),
});
const g=()=>setup(['flute','clarinet'],'cello',[36,43,41,48,43,47,36,43]);
const a=()=>setup(['oboe','viola'],'bassoon',[36,43,41,45,43,47,36,40]);
const b=()=>setup(['viola','oboe'],['bassoon','bassoon','bassoon','bassoon','viola','viola','viola','viola'],[36,43,41,45,55,59,48,52]);
const events=(plan)=>plan.events.map(({pitch,at,len,seconds,length})=>[pitch,at,len,seconds,length]);

test('guide and at least two held-out solutions independently pass with identical original sounding events',()=>{
  const reference=arrangementPlan(SCENARIOS.guided,blankArrangement(),'reference');
  for(const [room,state] of [[SCENARIOS.guided,g()],[SCENARIOS.transfer,a()],[SCENARIOS.transfer,b()]]){
    const result=assessArrangement(room,state),written=arrangementPlan(room,state,'melody');
    assert.equal(result.passed,true);
    assert.equal(result.contour.matched,14);
    assert.deepEqual(events(written),events(reference));
    const full=arrangementPlan(room,state,'together');
    assert.deepEqual(events(full.events.length?{events:full.events.filter(x=>x.kind==='melody')}:full),events(reference));
    assert.equal(full.events.filter(e=>e.kind==='support').length,8);
  }
  assert.notDeepEqual(arrangementPlan(SCENARIOS.transfer,a(),'support').events,arrangementPlan(SCENARIOS.transfer,b(),'support').events);
});
test('arrangement ledger rejects missing, duplicate, and octavated melody events regardless of playable owners',()=>{
  const draft=g();
  draft.spans[0].owners=[];
  assert.equal(assessArrangement(SCENARIOS.guided,draft).contour.missing.length,7);
  draft.spans[0].owners=['flute','cello'];
  const doubled=assessArrangement(SCENARIOS.guided,draft);
  assert.equal(doubled.contour.duplicates.reduce((count,note)=>count+note.count,0),7);
  assert.equal(doubled.contour.missing.length,0);assert.equal(doubled.passed,false);
  draft.spans[0].owners=['flute'];draft.spans[0].octaves=1;
  const shifted=assessArrangement(SCENARIOS.guided,draft);
  assert.equal(shifted.contour.missing.length,7);
  assert.equal(shifted.contour.altered.length,7);
  assert.equal(shifted.outOfRange.length,0);
  assert.equal(shifted.passed,false);
});
test('changing duration or onset is not equivalent even when pitch or part stays identical',()=>{
  const different=ORIGINAL.map(item=>({...item}));
  different[0].len=.5;different[5].at+=.25;
  assert.equal(compareMelody(ORIGINAL,different).exact,false);
  assert.deepEqual(compareMelody(ORIGINAL,different).missing,[0,5]);
  assert.deepEqual(compareMelody(ORIGINAL,different).altered.map(n=>n.i),[0,5]);
  assert.equal(compareMelody(ORIGINAL,[...ORIGINAL].reverse()).exact,true);
});
test('look-alike drafts still fail unplayable range, same-player simultaneity and missing handoff',()=>{
  const range=a();range.spans[0].owners=['bassoon'];
  assert.ok(assessArrangement(SCENARIOS.transfer,range).outOfRange.some(e=>e.kind==='melody'));
  const collide=b();collide.support[0]={player:'viola',pitch:48};
  assert.deepEqual(assessArrangement(SCENARIOS.transfer,collide).overlaps,[0]);
  const staticLine=g();staticLine.spans[1].owners=['flute'];
  const noHandoff=assessArrangement(SCENARIOS.guided,staticLine);
  assert.equal(noHandoff.contour.exact,true);assert.equal(noHandoff.handoff,false);assert.equal(noHandoff.passed,false);
  const closeness=a();closeness.support[0]={pitch:63,player:'bassoon'};
  const grade=assessArrangement(SCENARIOS.transfer,closeness);assert.equal(grade.rows[0].below,false);assert.equal(grade.rows[0].harmony,false);
});
test('the held-out commission and support shape grade more than swapping hardware names',()=>{
  const missing=a();missing.support[7]={player:'',pitch:null};missing.support[5]={player:'',pitch:null};
  assert.equal(assessArrangement(SCENARIOS.transfer,missing).passed,true);
  missing.support[3]={player:'',pitch:null};
  assert.equal(assessArrangement(SCENARIOS.transfer,missing).passed,false);
  const roots=a();roots.support=[36,43,41,48,43,50,36,43].map(pitch=>({player:'bassoon',pitch}));
  assert.equal(assessArrangement(SCENARIOS.transfer,roots).meetsThird,false);
  const noBassoon=setup(['oboe','viola'],'viola',[48,55,53,57,55,59,48,52]);
  assert.equal(assessArrangement(SCENARIOS.transfer,noBassoon).meetsBassoon,false);
  const jump=a();jump.support[1].pitch=55;
  assert.deepEqual(assessArrangement(SCENARIOS.transfer,jump).leaps.map(row=>[row.from,row.to]),[[0,1],[1,2]]);
});
test('B♭ clarinet uses raised written pitches while playback stays in concert pitch',()=>{
  const clarinet=SCENARIOS.guided.players[1],sound=arrangementPlan(SCENARIOS.guided,g(),'melody').events.filter(n=>n.player===clarinet.id);
  assert.equal(sound[0].pitch,71);
  assert.equal(writtenPitch(clarinet,sound[0].pitch),73);
  assert.equal(writtenPitch(SCENARIOS.guided.players[0],64),64);
  assert.equal(sound.every(note=>ORIGINAL.some(base=>base.i===note.i&&base.pitch===note.pitch)),true);
});
test('projected assignment and support controls have visible hit centers on common widths',()=>{
  for(const [w,h] of [[294,177],[366,221],[840,383]]){
    const {seats,pads}=arrangementTargets(w,h);
    assert.equal(seats.length,6);assert.equal(pads.length,8);
    assert.ok([...seats,...pads].every(({spot:[x,y]})=>x>=10&&x<w-10&&y>=10&&y<h-10));
  }
});
