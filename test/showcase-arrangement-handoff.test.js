import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STOPS,JOURNEY_KEY,newShowcase,recordShowcase} from '../src/showcase-journey-model.js';
import {SCENARIOS,ORIGINAL,assessArrangement,arrangementPlan} from '../src/arrangement-atelier-model.js';
import {
  ARRANGEMENT_HANDOFF_KEY,canUseArrangementHandoff,belongsToArrangementHandoff,createArrangementHandoff,
  readArrangementHandoff,encodeArrangementHandoff,arrangementHandoffPlan,arrangementHandoffInspection
} from '../src/showcase-arrangement-handoff-model.js';

const token='0123456789abcdef01234567',other='1234567890abcdef01234567';
const stopped=[newShowcase(token)];
for(const stop of STOPS)stopped.push(recordShowcase(stopped.at(-1),token,stop.id));
const route=stopped.at(-1);
const fixture=(owners,players,pitches)=>({
  spans:owners.map(player=>({owners:[player],octaves:0})),
  support:pitches.map((pitch,i)=>({player:players[i]??players[0],pitch})),
});
const A=()=>fixture(['oboe','viola'],['bassoon'],[36,43,41,45,43,47,36,40]);
const B=()=>fixture(['viola','oboe'],['bassoon','bassoon','bassoon','bassoon','viola','viola','viola','viola'],[36,43,41,45,55,59,48,52]);
const make=(d=A())=>createArrangementHandoff(route,token,d);
const bits=(events)=>events.map(({i,at,len,pitch})=>[i,at,len,pitch]);
const original=[
  [0,0,0.75,64],[1,1,0.5,67],[2,1.5,0.5,69],[3,2,1.5,67],
  [4,4,1.5,65],[5,5.5,0.5,69],[6,6,1.75,72],
  [7,8,0.75,71],[8,9,0.5,74],[9,9.5,0.5,71],[10,10,1.5,67],
  [11,12,0.75,64],[12,13,0.75,67],[13,14,1.75,72],
];

test('snapshot authoring and restore require same token plus all three real route positions',()=>{
  const record=make(),raw=encodeArrangementHandoff(record,route,token);
  assert.notEqual(ARRANGEMENT_HANDOFF_KEY,JOURNEY_KEY);
  assert(canUseArrangementHandoff(route,token));
  assert(canUseArrangementHandoff(JSON.stringify(route),token));
  for(const [fail,key] of [
    ...stopped.slice(0,3).map(s=>[s,token]),[route,null],[route,other],[route,'invalid'],[null,token],['{',token],
    [{token,done:STOPS.map(s=>s.id).reverse()},token],[{token,done:Array(3)},token],
    [{token,done:['contour-relay','tie-engraving','tie-engraving']},token]
  ]){
    assert.equal(canUseArrangementHandoff(fail,key),false);
    assert.equal(createArrangementHandoff(fail,key,A()),null);
    assert.equal(readArrangementHandoff(raw,fail,key),null);
    assert.equal(arrangementHandoffInspection(raw,fail,key),null);
    assert.equal(arrangementHandoffPlan(raw,fail,key,'melody'),null);
  }
  assert.deepEqual(route.done,['contour-relay','tie-engraving','arrangement-atelier']);
});

test('two independently legal authored choices retain all 14 original notes but do not collapse different backing',()=>{
  const exports=[A(),B()].map(d=>{
    assert(assessArrangement(SCENARIOS.transfer,d).passed);
    const r=make(d), raw=encodeArrangementHandoff(r,route,token);
    const ledger=arrangementHandoffInspection(raw,route,token);
    assert.deepEqual(readArrangementHandoff(raw,route,token),r);
    assert.deepEqual(r.draft,d);
    assert.equal(ledger.beat,.61);assert.equal(ledger.duration,9.92);
    assert.equal(ledger.events.length,22);
    assert.deepEqual(bits(ledger.melody),original);
    assert.deepEqual(bits(ORIGINAL),original);
    assert(ledger.events.every(e=>e.seconds===e.at*.61&&e.length===e.len*.61&&e.playerName&&e.pitchName));
    assert.deepEqual(ledger.support.map(e=>e.pitch),d.support.map(e=>e.pitch));
    assert.deepEqual(ledger.support.map(e=>e.player),d.support.map(e=>e.player));
    return ledger;
  });
  assert.notDeepEqual(exports[0].melody.map(e=>e.player),exports[1].melody.map(e=>e.player));
  assert.notDeepEqual(exports[0].support,exports[1].support);
});

test('independent explicit playback modes equal the old renderer input and do not synthesize an original-only substitute',()=>{
  const d=B(),r=make(d);
  for(const mode of ['melody','support','all']) {
    assert.deepEqual(arrangementHandoffPlan(r,route,token,mode),arrangementPlan(SCENARIOS.transfer,d,mode));
  }
  assert.deepEqual(arrangementHandoffPlan(r,route,token),arrangementHandoffPlan(r,route,token,'all'));
  for(const mode of ['reference','guided','together',null,1])assert.equal(arrangementHandoffPlan(r,route,token,mode),null);
  const melody=arrangementHandoffPlan(r,route,token,'melody'),support=arrangementHandoffPlan(r,route,token,'support');
  assert.deepEqual([...new Set(melody.events.map(e=>e.player))],['viola','oboe']);
  assert.deepEqual([...new Set(support.events.map(e=>e.player))],['bassoon','viola']);
  assert(melody.events.every(e=>e.kind==='melody')&&support.events.every(e=>e.kind==='support'));
});

test('serialized sidecar has exact tiny scope, including no grade, receipt, evidence or audio progress',()=>{
  const d=A(), r=make(d), raw=encodeArrangementHandoff(r,route,token);
  assert.deepEqual(Object.keys(r),['version','room','scenario','token','draft']);
  assert.deepEqual(Object.keys(r.draft),['spans','support']);
  assert.deepEqual(Object.keys(r.draft.spans[0]),['owners','octaves']);
  assert.deepEqual(Object.keys(r.draft.support[0]),['player','pitch']);
  assert.doesNotMatch(raw,/grade|pass|score|receipt|heard|played|duration|audio|done|mastery/);
  assert(raw.length<800);
  assert(belongsToArrangementHandoff(raw,token));
  assert(!belongsToArrangementHandoff(raw,other)&&!belongsToArrangementHandoff(raw,null));
  assert(!belongsToArrangementHandoff({token},token));
  assert.deepEqual(route.done,STOPS.map(x=>x.id));
});

test('shape-only forgeries with pitches/part conflicts and stale exercise snapshots fail reassessment',()=>{
  const bad=[];
  for(const change of [
    d=>d.spans[0].octaves=1,
    d=>d.spans[0].owners=['oboe','bassoon'],
    d=>d.spans[1].owners=['oboe'], // does not hand off
    d=>d.spans[0].owners=['bassoon'], // upper notes outside own range
    d=>d.support[0]={player:'oboe',pitch:60}, // playing melody and support at same time
    d=>d.support[0].pitch=33,
    d=>d.support[0].pitch=37, // within range, wrong chord
    d=>{d.support=[36,43,41,48,43,50,36,43].map(pitch=>({player:'bassoon',pitch}));}, // no authored third
    d=>{d.support[0]={player:'',pitch:null};}, // absent required anchor
    d=>{d.support[0]={player:'bassoon',pitch:null};}, // incomplete pair
  ]){
    const d=A();change(d);bad.push({...make(),draft:d});assert.equal(make(d),null);
  }
  for(const x of bad){
    assert.equal(readArrangementHandoff(x,route,token),null);
    assert.equal(encodeArrangementHandoff(x,route,token),null);
    assert.equal(arrangementHandoffPlan(x,route,token),null);
  }
});

test('strict field and array validation rejects extra metadata, sparse arrays, unknown version and oversize',()=>{
  const r=make(), sparse=A(), handmade=A(), exotic=A(), ghost=A();
  delete sparse.support[2];
  handmade.spans[0].owners.two='bassoon';
  Object.defineProperty(exotic.support[0], 'grade', {value:true});
  ghost.support[0][Symbol('receipt')]='none';
  for(const record of [
    '{bad','x'.repeat(4097),null,[],{...r,version:2},{...r,token:other},{...r,scenario:'guided'},
    {...r,room:'tie-engraving'},{...r,done:true},{...r,draft:{...A(),events:[]}},
    ...[sparse,handmade,exotic,ghost].map(draft=>({...r,draft})),
  ])assert.equal(readArrangementHandoff(record,route,token),null);
});

test('legitimate paired blank rests round-trip, and physical work views are defensive snapshots',()=>{
  const d=A();
  d.support[5]={pitch:null,player:''};
  d.support[7]={pitch:null,player:''};
  const record=make(d);
  assert(record);
  const encoded=encodeArrangementHandoff(record,route,token);
  assert.equal(arrangementHandoffInspection(encoded,route,token).support.length,6);
  d.spans[0].owners[0]='bassoon';
  d.support[0].pitch=99;
  assert.equal(record.draft.spans[0].owners[0],'oboe');
  assert.equal(record.draft.support[0].pitch,36);
  const ledger=arrangementHandoffInspection(encoded,route,token);
  ledger.melody[0].at=99;
  const again=arrangementHandoffInspection(encoded,route,token);
  assert.deepEqual(bits(again.melody),original);
});
