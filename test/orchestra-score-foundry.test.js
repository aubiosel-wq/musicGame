import assert from 'node:assert/strict';
import test from 'node:test';
import {auditionPlan,emptyDraft,getStudy,grade,scorePlan,tickToMs,update} from '../src/orchestra-score-foundry-model.js';

// Literal independent anchors/route evidence. Do not derive pass examples from grade.
const routeA=[
  ['P01','strings','held'],['P19','woodwinds','pulse'],['P05','brass','held'],['P19','woodwinds','held'],
];
const routeB=[
  ['P19','woodwinds','pulse'],['P03','strings','held'],['P19','brass','pulse'],['P01','strings','held'],
];
const ids=['horn-a','horn-b','trumpet-a','trumpet-b','bass-final'];
const official=[64,67,69,66,48];
const ops=['lead','support','motion'];
const voiceNames=['Flute 1','Flute 2','Oboe 1','Oboe 2','Clarinet 1 in B♭','Clarinet 2 in B♭',
  'Bassoon 1','Bassoon 2','Horn 1 in F','Horn 2 in F','Trumpet 1 in B♭','Trumpet 2 in B♭',
  'Tenor Trombone 1','Tenor Trombone 2','Bass Trombone','Tuba','Timpani','Suspended Cymbal',
  'Violin I','Violin II','Viola','Cello','Double Bass'];
const writtenInterval={P05:-2,P06:-2,P09:-7,P10:-7,P11:-2,P12:-2,P23:-12};
const asOwn=(p,id)=>p.find((e)=>e.id===id);
const actualClock=(tick)=>tick<64?tick*30000/104:64*30000/104+(tick-64)*30000/116;
const sampleHead=[[0,2,60],[2,3,64],[3,4,67],[5,7,72]];
const guideMelody=[
 [[0,2,60],[2,1,64],[3,1,67],[5,2,72]],[[0,2,69],[2,1,67],[4,3,64]],[[0,2,65],[3,1,69],[4,3,74]],[[0,2,71],[3,1,69],[4,4,67]],
 [[0,1,64],[1,2,67],[4,2,76],[6,2,72]],[[0,2,69],[2,2,72],[5,2,65]],[[0,2,65],[2,1,67],[4,3,69]],[[0,2,71],[3,1,74],[4,4,67]],
 [[0,2,60],[2,1,64],[3,1,67],[5,2,72]],[[0,2,72],[2,1,69],[4,3,64]],[[0,2,69],[2,1,67],[4,3,65]],[[0,2,74],[3,1,71],[4,3,67]],
 [[0,2,72],[2,1,67],[4,3,64]],[[0,2,65],[3,1,69],[4,3,72]],[[0,2,71],[3,1,69],[4,3,67]],[[0,8,60]],
];
const roots=[48,45,50,43,48,41,50,43,48,45,41,43,48,41,43,48];

function draft(route,values=official,cue={sourcePartId:route[2][0],startTick:92,writtenMidi:69}) {
  let d=emptyDraft();
  for(const [index,row] of route.entries())for(const [i,field] of ops.entries())d=update(d,{type:'segment',index,field,value:row[i]});
  for(const [i,id] of ids.entries())d=update(d,{type:'written',id,value:values[i]});
  if(cue)d=update(d,{type:'cue',...cue});
  return d;
}
const inScore=(d,id)=>scorePlan(d).parts.flatMap((p)=>p.events).find((n)=>n.id===id);

test('original full four-block score and 23 real numbered parts across four signed valid realizations',()=>{
  const s=getStudy();
  assert.deepEqual([s.bars,s.barTicks,s.ticks,s.ticksPerQuarter,s.meter],[16,8,128,2,'4/4']);
  assert.deepEqual(s.rehearsals.map(({label,measure,tick})=>[label,measure,tick]),[['A',1,0],['B',5,32],['C',9,64],['D',13,96]]);
  assert.deepEqual(s.tempos.map(({tick,bpm})=>[tick,bpm]),[[0,104],[64,116]]);
  assert.deepEqual(s.roster.map((p)=>p.name),voiceNames);
  assert.equal(s.source.leadCount,49);
  assert.equal(s.source.sha256,'52fe32f2cd4e8f69d15379f9aefa2eb659e130b9d223d78b8499e17761e0e749');
  const expected=guideMelody.flatMap((rows,i)=>rows.map(([at,d,pitch])=>[i*8+at,i*8+at+d,pitch]));
  const paths=[routeA,routeB,
    routeA.map((row,i)=>i===1?['P19','brass','pulse']:row),
    routeB.map((row,i)=>i===2?['P19','woodwinds','pulse']:row),
  ];
  const signatures=[];
  for(const recipe of paths){
    const d=draft(recipe),g=grade(d),p=scorePlan(d),a=auditionPlan(d);
    assert.ok(g.passed,JSON.stringify(g));
    assert.deepEqual(p.parts.map((part)=>part.id),voiceNames.map((_,i)=>'P'+String(i+1).padStart(2,'0')));
    assert.ok(p.parts.every((part)=>part.events.length>0&&Object.isFrozen(part.events)));
    const lead=a.events.filter((n)=>n.role==='lead');
    assert.equal(lead.length,49);
    assert.deepEqual(lead.map((n)=>[n.startTick,n.endTick,n.concertMidi]),expected);
    assert.deepEqual(lead.filter(({sourceStartTick})=>sourceStartTick<8).map((n)=>[n.startTick,n.endTick,n.concertMidi]),sampleHead);
    for(const n of lead)assert.equal(n.partId,recipe[Math.floor(n.sourceStartTick/32)][0]);
    assert.deepEqual(a.events.filter((n)=>n.role==='root').map((n)=>n.concertMidi),roots);
    signatures.push(JSON.stringify(a.events.map(({partId,startTick,endTick,concertMidi})=>[partId,startTick,endTick,concertMidi])));
  }
  assert.equal(new Set(signatures).size,4);
  assert.equal(auditionPlan(draft(routeA)).events.length,183);
  assert.equal(auditionPlan(draft(routeB)).events.length,207);
});

test('written instrument spelling and signed transposition independently recover every actual sounding row',()=>{
  const d=draft(routeA),p=scorePlan(d);
  const steps={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  const find=(id)=>inScore(d,id);
  const expected=[
    ['horn-a','P09',40,44,57,'E',0,4,64],
    ['horn-b','P09',44,48,60,'G',0,4,67],
    ['trumpet-a','P12',96,98,67,'A',0,4,69],
    ['trumpet-b','P12',98,100,64,'F',1,4,66],
    ['bass-final','P23',120,128,36,'C',0,3,48],
  ];
  for(const [id,seat,start,end,concert,step,alter,octave,w] of expected) {
    const n=find(id);
    assert.deepEqual([n.partId,n.startTick,n.endTick,n.concertMidi,n.written.step,n.written.alter,n.written.octave,n.written.midi],
      [seat,start,end,concert,step,alter,octave,w]);
  }
  const obs=new Map(p.parts.map((x)=>[x.id,x]));
  assert.deepEqual(obs.get('P12').transpose,{diatonic:-1,chromatic:-2,octaveChange:0});
  assert.deepEqual(obs.get('P09').transpose,{diatonic:-4,chromatic:-7,octaveChange:0});
  assert.deepEqual(obs.get('P23').transpose,{diatonic:0,chromatic:0,octaveChange:-1});
  assert.deepEqual(obs.get('P21').clef,{sign:'C',line:3});
  assert.deepEqual(obs.get('P18').clef,{sign:'percussion',line:null});
  assert.ok(p.parts.every((part)=>Number.isInteger(part.keyFifths)));
  for(const part of p.parts)for(const n of part.events) {
    if(n.kind==='unpitched'){
      assert.equal(n.partId,'P18');assert.equal(n.concertMidi,null);assert.equal(n.written,null);
      assert.equal(n.soundKey,'suspended-cymbal');
    }else {
      const w=n.written;
      assert.equal(12*(w.octave+1)+steps[w.step]+w.alter,w.midi);
      assert.equal(w.midi+(writtenInterval[part.id]??0),n.concertMidi,`${part.id} ${n.id}`);
    }
  }
  assert.deepEqual([...new Set(obs.get('P17').events.map((n)=>n.concertMidi))].sort(),[43,48]);
});

test('wrong pasted concert values and wrong octaves are sounded and exported as entered, never accepted or normalized',()=>{
  const wrong=draft(routeA,[57,60,67,64,36]);
  const g=grade(wrong);
  assert.ok(g.complete&&g.identity&&g.handoffs&&g.cue&&!g.passed&&!g.transposition);
  assert.deepEqual(ids.map((id)=>g.writtenChecks[id]),[false,false,false,false,false]);
  const plan=auditionPlan(wrong);
  assert.deepEqual(ids.map((id)=>asOwn(plan.events,id).written.midi),[57,60,67,64,36]);
  assert.deepEqual(ids.map((id)=>asOwn(plan.events,id).concertMidi),[50,53,65,62,24]);
  assert.ok(!g.ranges,'real written C2 results in a concert C1 outside this modeled safe window');
  const otherOctave=draft(routeA,[64,67,69,66,60]);
  const t=grade(otherOctave);
  assert.ok(t.ranges&&t.identity&&!t.writtenChecks['bass-final']&&!t.passed);
  assert.equal(inScore(otherOctave,'bass-final').concertMidi,48);
  const omitted=draft(routeA,[64,67,69,66,null]);
  assert.equal(inScore(omitted,'bass-final'),undefined);
  assert.ok(grade(omitted).identity&&!grade(omitted).complete&&!grade(omitted).passed);
});

test('same audible pitch and correct entries cannot hide wrong muted cue source, cue placement, or cue spelling',()=>{
  for(const recipe of [routeA,routeB]){
    const d=draft(recipe);
    const p=scorePlan(d),tpt=p.parts.find(({id})=>id==='P12');
    assert.deepEqual(tpt.events.map((e)=>[e.startTick,e.endTick,e.concertMidi]),[[96,98,67],[98,100,64]]);
    assert.equal(tpt.cues.length,1);
    const c=tpt.cues[0];
    assert.deepEqual([c.sourcePartId,c.partId,c.startTick,c.endTick,c.written.midi,c.concertMidi,c.silent],
      [recipe[2][0],'P12',92,95,69,67,true]);
    const provider=p.parts.find((part)=>part.id===c.sourcePartId).events.find((e)=>e.role==='lead'&&e.startTick===92);
    assert.deepEqual([provider.endTick,provider.concertMidi],[95,67]);
    assert.equal(provider.written.midi,c.sourcePartId==='P05'?69:67);
    const alternate=recipe===routeA?'P19':'P05';
    for(const [patch,failed] of [[{sourcePartId:alternate},'source'],[{startTick:96},'position'],[{writtenMidi:67},'pitch']]){
      const foil=draft(recipe,official,{sourcePartId:recipe[2][0],startTick:92,writtenMidi:69,...patch});
      const result=grade(foil);
      assert.ok(result.transposition&&result.cueChecks.rest&&result.cueChecks.entry&&!result.cueChecks[failed]&&!result.passed);
      assert.ok(!auditionPlan(foil).events.some((e)=>e.kind==='cue'||e.id==='P12-cue'));
      assert.deepEqual(auditionPlan(foil,'P12','reentry'),auditionPlan(d,'P12','reentry'));
    }
  }
});

test('support assignment and articulation produce actual changes; never grade a UI label as sound',()=>{
  const d=draft(routeA);
  let same=d;
  for(const [index,value] of ['P01','P03','P05','P01'].entries())same=update(same,{type:'segment',index,field:'lead',value});
  const handoff=grade(same);
  assert.ok(handoff.identity&&handoff.occupancy&&handoff.ranges&&!handoff.handoffs&&!handoff.passed);
  assert.equal(handoff.handoffCount,0);
  const sameFamily=update(d,{type:'segment',index:2,field:'support',value:'woodwinds'});
  assert.ok(grade(sameFamily).handoffs&&!grade(sameFamily).separateSupport&&!grade(sameFamily).passed);
  const a=scorePlan(d).parts.flatMap((p)=>p.events).filter((n)=>n.role==='support'&&n.startTick>=64&&n.endTick<=96);
  const b=scorePlan(sameFamily).parts.flatMap((p)=>p.events).filter((n)=>n.role==='support'&&n.startTick>=64&&n.endTick<=96);
  assert.notDeepEqual(a,b);
  const motion=update(d,{type:'segment',index:1,field:'motion',value:'held'});
  assert.ok(grade(motion).handoffs&&grade(motion).separateSupport&&!grade(motion).bothMotions&&!grade(motion).passed);
  assert.ok(auditionPlan(motion).events.length<auditionPlan(d).events.length);
  const tooDense=update(draft(routeB),{type:'segment',index:3,field:'motion',value:'pulse'});
  assert.ok(grade(tooDense).bothMotions&&!grade(tooDense).quietEnd&&!grade(tooDense).passed);
});

test('every seat/family and specified window traverses one correct common tempo map and the same source events',()=>{
  assert.equal(tickToMs(-1),null);
  assert.equal(tickToMs(129),null);
  assert.equal(tickToMs(64),32*60000/104);
  for(const recipe of [routeA,routeB]){
    const d=draft(recipe),full=auditionPlan(d),p=scorePlan(d);
    assert.equal(full.durationMs,actualClock(128));
    const scopeMap=Object.fromEntries(p.parts.map((x)=>[x.id,x.family]));
    for(const scope of ['all','woodwinds','brass','percussion','strings',...p.parts.map((s)=>s.id)]){
      for(const [window,lo,hi] of [[null,0,128],['horn',40,48],['reentry',88,104]]) {
        const plan=auditionPlan(d,scope,window);
        assert.deepEqual([plan.startTick,plan.endTick,plan.durationMs],[lo,hi,actualClock(hi)-actualClock(lo)]);
        const want=full.events.filter((n)=>(scope==='all'||scope===n.partId||scope===scopeMap[n.partId])
          && n.sourceStartTick<hi&&n.sourceEndTick>lo);
        assert.deepEqual(plan.events.map(({id})=>id),want.map(({id})=>id));
        for(const [i,n] of plan.events.entries()){
          const w=want[i];
          const absoluteStart=Math.max(lo,w.sourceStartTick),absoluteEnd=Math.min(hi,w.sourceEndTick);
          assert.deepEqual([n.sourceStartTick,n.sourceEndTick,n.startTick,n.endTick,n.atMs,n.durationMs,n.concertMidi],
            [w.sourceStartTick,w.sourceEndTick,absoluteStart-lo,absoluteEnd-lo,
              actualClock(absoluteStart)-actualClock(lo),actualClock(absoluteEnd)-actualClock(absoluteStart),w.concertMidi]);
          assert.equal(n.continuesAtStart,w.sourceStartTick<lo);
          assert.equal(n.continuesAtEnd,w.sourceEndTick>hi);
          assert.equal(n.kind===w.kind,true);
        }
      }
    }
  }
});

test('blank, malformed and obsolete writes are not manufactured into a finished score, remote receipt, or lead',()=>{
  const fresh=emptyDraft();
  assert.ok(Object.isFrozen(fresh.segments[0]));
  assert.deepEqual(fresh.written,Object.fromEntries(ids.map((id)=>[id,null])));
  assert.ok(!grade(fresh).identity&&!grade(fresh).transposition&&!grade(fresh).complete&&!grade(fresh).passed);
  assert.ok(!auditionPlan(fresh).events.some((e)=>e.role==='lead'||e.partId==='P12'));
  for(const bad of [{type:'written',id:'horn-a',value:'64'},{type:'written',id:'trombone-1-fake',value:64},
    {type:'segment',field:'lead',index:0,value:'P99'},{type:'cue',sourcePartId:'P05',startTick:42,writtenMidi:67},
    {type:'cue',sourcePartId:'P05',startTick:92,writtenMidi:69,autoplay:true}]){
    assert.equal(update(fresh,bad),fresh);
  }
  assert.equal(auditionPlan(fresh,'P00'),null);
  assert.equal(auditionPlan(fresh,'all','phantom'),null);
  assert.equal(grade({...fresh,heard:true}),null);
  assert.equal(scorePlan({...fresh,written:{...fresh.written,pid:23}}),null);
  const d=draft(routeB);
  assert.equal(update(d,{type:'segment',index:2,field:'lead',value:'P19'}),d);
  const replaced=update(d,{type:'segment',index:2,field:'lead',value:'P03'});
  assert.equal(replaced.cue.sourcePartId,'P19','do not rewrite stale user cue to a new true source');
  assert.equal(grade(replaced).cueChecks.source,false);
  assert.equal(update(replaced,{type:'cue',value:null}).cue,null);
});
