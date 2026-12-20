import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan} from '../src/javanese-gong-cycle-model.js';

const fixtures={
  guide:{beats:16,tick:200,right:'a',wrong:'b',markers:[4,8,12],interior:8,last:6,pickup:8,cut:[1280,2000],duration:[3400,3920],next:17},
  transfer:{beats:32,tick:150,right:'b',wrong:'a',markers:[8,16,24],interior:24,last:20,pickup:24,cut:[3080,3980],duration:[5000,5450],next:33}
};
const roles=['pulse','marker','gong'];
const allPass={complete:true,phase:true,marker:true,terminal:true,pickup:true,nextCycle:true,evidence:true,passed:true};
const expectedFields=['version','markerBeat','gongBeat','pickupBeat','nextBeat','basis'];
const patch=(id,d,fields)=>Object.entries(fields).reduce((out,[type,value])=>update(id,out,{type,value}),d);
const answer=(id,f)=>patch(id,emptyDraft(id),{version:f.right,markerBeat:f.interior,gongBeat:f.beats,pickupBeat:f.pickup,nextBeat:f.next,basis:'source-stamp'});
const only=(plan,role)=>plan.events.filter(e=>e.role===role);
const counts=plan=>roles.map(role=>only(plan,role).length);
const ids=(plan,role)=>only(plan,role).map(e=>e.beat);
const beats=n=>Array.from({length:n},(_,i)=>i+1);

test('original 16 and 32 beat grids teach structural position, not role counts or candidate labels',()=>{
  for(const [id,f] of Object.entries(fixtures)){
    const s=getStudy(id),correct=auditionPlan(id,f.right),foil=auditionPlan(id,f.wrong);
    assert.equal(s.beats,f.beats);
    assert.equal(s.tickMs,f.tick);
    assert.deepEqual(s.versions,[{id:'a',label:'版本 A'},{id:'b',label:'版本 B'}]);
    assert.deepEqual(Object.keys(s.question),['interiorBeat']);
    assert.deepEqual(counts(correct),[f.beats,3,1]);
    assert.deepEqual(counts(foil),counts(correct));
    assert.deepEqual(only(correct,'pulse'),only(foil,'pulse'));
    assert.deepEqual(ids(correct,'marker'),f.markers);
    assert.deepEqual(ids(correct,'gong'),[f.beats]);
    assert.deepEqual(ids(foil,'marker'),f.markers.filter(b=>b!==f.interior).concat(f.beats));
    assert.deepEqual(ids(foil,'gong'),[f.interior]);
    assert.deepEqual(correct.events.filter(e=>e.role!=='pulse').map(e=>e.beat),foil.events.filter(e=>e.role!=='pulse').map(e=>e.beat));
    assert.equal(s.source.course,'MUS 311H');
    assert.match(s.source.context,/^https:\/\/manoa\.hawaii\.edu\//);
    assert.match(s.source.program,/^https:\/\/music\.washington\.edu\//);
    assert.match(s.source.note,/原创.*不是转录/);
  }
});

test('full playback uses neutral fixed voices and exact integer 48k sample boundaries',()=>{
  const spec={pulse:[392,.028,44,5,16],marker:[660,.1,116,7,34],gong:[147,.12,148,12,62]};
  for(const [id,f] of Object.entries(fixtures))for(const version of [f.right,f.wrong]){
    const p=auditionPlan(id,version,'full');
    assert.deepEqual([p.caseId,p.version,p.scope,p.beats,p.tickMs,p.pause],[id,version,'full',f.beats,f.tick,null]);
    assert.deepEqual(ids(p,'pulse'),beats(f.beats));
    assert.equal(p.durationMs,f.duration[0]);
    assert.equal(p.durationSamples,f.duration[0]*48);
    for(const e of p.events){
      assert.equal(e.id,e.role+'-'+e.beat);
      assert.equal(e.atMs,80+(e.beat-1)*f.tick);
      assert.equal(e.startSample,e.atMs*48);
      assert.equal(e.endSample,e.endMs*48);
      assert.equal(e.wave,'sine');
      assert.deepEqual([e.hz,e.gain,e.endMs-e.atMs,e.attackMs,e.releaseMs],spec[e.role]);
      assert.ok(e.endMs<=p.durationMs);
      assert.ok(e.attackMs+e.releaseMs<e.endMs-e.atMs);
    }
  }
});

test('an authored interruption contains no missing-beat attacks and resumes on the exact stamped source beat',()=>{
  for(const [id,f] of Object.entries(fixtures))for(const version of [f.right,f.wrong]){
    const s=getStudy(id),full=auditionPlan(id,version),p=auditionPlan(id,version,'return');
    const [startMs,endMs]=f.cut;
    assert.deepEqual(p.pause,{startMs,endMs,lastHeardBeat:f.last,resumeBeat:f.pickup});
    assert.deepEqual([s.evidence.lastHeardBeat,s.evidence.resumeBeat,s.evidence.pauseMs],[f.last,f.pickup,endMs-startMs]);
    assert.equal(p.durationMs,f.duration[1]);
    assert.equal(p.durationSamples,f.duration[1]*48);
    assert.deepEqual(ids(p,'pulse'),beats(f.beats).filter(b=>b<=f.last||b>=f.pickup));
    assert.deepEqual(p.events.filter(e=>e.beat<=f.last),full.events.filter(e=>e.beat<=f.last));
    assert.ok(p.events.every(e=>e.atMs>=endMs||e.endMs<=startMs));
    assert.equal(p.events.find(e=>e.beat===f.pickup).atMs,endMs);
    assert.equal(p.events.find(e=>e.beat===f.pickup).startSample,endMs*48);
    for(const e of p.events.filter(e=>e.beat>=f.pickup)){
      const raw=full.events.find(x=>x.id===e.id);
      assert.ok(raw);
      assert.equal(e.atMs,endMs+(e.beat-f.pickup)*f.tick);
      assert.equal(e.endMs-e.atMs,raw.endMs-raw.atMs);
      assert.equal(e.role,raw.role);
    }
  }
});

test('the next cycle entry is a silent forward projection, independent of current-cycle pickup',()=>{
  for(const [id,f] of Object.entries(fixtures)){
    const s=getStudy(id),d=answer(id,f);
    assert.deepEqual(s.nextEntry,{unwrappedBeat:f.next,localBeat:1,kind:'projected'});
    assert.equal(f.next,f.beats+1);
    for(const ver of [f.right,f.wrong])for(const scope of ['full','return']){
      const p=auditionPlan(id,ver,scope);
      assert.equal(Math.max(...p.events.map(e=>e.beat)),f.beats);
      assert.equal(p.events.some(e=>e.beat===f.next),false);
    }
    assert.deepEqual(grade(id,patch(id,d,{nextBeat:f.pickup})),{...allPass,nextCycle:false,passed:false});
    assert.deepEqual(grade(id,patch(id,d,{pickupBeat:1})),{...allPass,pickup:false,passed:false});
    assert.deepEqual(grade(id,patch(id,d,{nextBeat:1})),{...allPass,nextCycle:false,passed:false});
    assert.equal(update(id,d,{type:'pickupBeat',value:f.next}),null);
  }
});

test('only the disputed interior role, true terminal and an evidence-backed return can issue a receipt',()=>{
  for(const [id,f] of Object.entries(fixtures)){
    const d=answer(id,f);
    assert.deepEqual(grade(id,d),allPass);
    assert.deepEqual(grade(id,patch(id,d,{version:f.wrong})),{...allPass,phase:false,marker:false,terminal:false,passed:false});
    for(const fakeBasis of ['count-gap','react-fast']){
      assert.deepEqual(grade(id,patch(id,d,{basis:fakeBasis})),{...allPass,evidence:false,passed:false});
    }
    assert.deepEqual(grade(id,patch(id,d,{markerBeat:f.markers[0]})),{...allPass,marker:false,passed:false});
    assert.deepEqual(grade(id,patch(id,d,{gongBeat:f.interior})),{...allPass,terminal:false,passed:false});
    assert.deepEqual(grade(id,patch(id,d,{pickupBeat:f.pickup-1})),{...allPass,pickup:false,passed:false});
    const choices=[[null,'a','b'],[null,f.markers[0],f.interior,f.beats],[null,f.interior,f.beats],
      [null,1,f.last,f.pickup-1,f.pickup],[null,1,f.beats,f.next],[null,'source-stamp','count-gap','react-fast']];
    let tried=0,passed=0;
    for(const v of choices[0])for(const m of choices[1])for(const g of choices[2])for(const p of choices[3])for(const n of choices[4])for(const b of choices[5]){
      const x={caseId:id,version:v,markerBeat:m,gongBeat:g,pickupBeat:p,nextBeat:n,basis:b};
      const actual=grade(id,x).passed;
      assert.equal(actual,v===f.right&&m===f.interior&&g===f.beats&&p===f.pickup&&n===f.next&&b==='source-stamp');
      tried++;passed+=Number(actual);
    }
    assert.deepEqual([tried,passed],[2880,1]);
  }
});

test('malformed input and wall-clock evidence are excluded and saved drafts cannot mutate the schedule',()=>{
  const id='guide',d=emptyDraft(id);
  assert.equal(getStudy('__proto__'),null);
  assert.equal(emptyDraft(null),null);
  assert.equal(auditionPlan(id,'A'),null);
  assert.equal(auditionPlan(id,'a','timed-tap'),null);
  assert.equal(auditionPlan(id,null),null);
  assert.equal(grade('transfer',d),null);
  assert.deepEqual(grade(id,d),{complete:false,phase:false,marker:false,terminal:false,pickup:false,nextCycle:false,evidence:false,passed:false});
  assert.deepEqual(Object.keys(d),['caseId',...expectedFields]);
  assert.equal(grade(id,{...d,latency:0}),null);
  assert.equal(update(id,d,{type:'latency',value:0}),null);
  assert.equal(update(id,d,{type:'basis',value:'react-fast',timestamp:9000}),null);
  assert.equal(update(id,d,{type:'basis',get value(){throw Error('getter read')}}),null);
  assert.equal(grade(id,{...d,get basis(){throw Error('getter read')}}),null);
  for(const bad of [undefined,0,-1,8.01,'8',NaN,Infinity,18]){
    assert.equal(update(id,d,{type:'nextBeat',value:bad}),null);
  }
  assert.throws(()=>{getStudy(id).versions[0].label='Answer';},TypeError);
  assert.throws(()=>{auditionPlan(id,'a').events[0].beat=17;},TypeError);
  const changed=update(id,d,{type:'pickupBeat',value:8});
  assert.notEqual(d,changed);
  assert.equal(d.pickupBeat,null);
  assert.equal(changed.pickupBeat,8);
  assert.equal(update(id,changed,{type:'pickupBeat',value:null}).pickupBeat,null);
});
