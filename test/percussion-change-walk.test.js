import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,walkAt,auditionPlan} from '../src/percussion-change-walk-model.js';

const edit=(id,draft,type,value)=>update(id,draft,{type,value});
const make=(id,pad,departureTick,cueId)=>[['pad',pad],['depart',departureTick],['cue',cueId]]
  .reduce((draft,[key,value])=>edit(id,draft,key,value),emptyDraft(id));
const truth={
  guide:{handEnd:16,entry:22,eligible:{cello:19,oboe:20},first:'cello',last:'oboe',
    source:[['early',12,13,58],['cello',19,20,55],['oboe',20,21,72]]},
  transfer:{handEnd:9,entry:20,eligible:{flute:15,bassoon:17},first:'flute',last:'bassoon',
    source:[['early',12,13,60],['flute',15,16,76],['bassoon',17,18,50]]},
};
const sqDistancePointRect=(x,z,r)=>Math.max(r.minX-x,0,x-r.maxX)**2+Math.max(r.minZ-z,0,z-r.maxZ)**2;
const clock=250;
const tickAt=(id,draft,tick)=>walkAt(id,draft,tick*clock);

test('guide only stages east for its late cues; let-ring transfer requires fresh evidence',()=>{
  const all=[];
  for(const [id,x] of Object.entries(truth)){
    const s=getStudy(id);
    assert.equal(s.tickMs,250);
    assert.equal(s.ticks,24);
    assert.equal(s.durationMs,6000);
    assert.deepEqual([s.hand.atTick,s.hand.endTick,s.cymbalEndsAt,s.reentry.atTick],[8,x.handEnd,18,x.entry]);
    const accepted=[];
    for (const pad of ['east','west'])for(let at=8;at<=22;at++) {
      for(const cue of ['early',x.first,x.last,'cue-copy']){
        const d=make(id,pad,at,cue),g=grade(id,d);
        const free=at>=x.handEnd;
        const arrival=free?at+(pad==='east'?2:4):null;
        const settled=arrival===null?null:arrival+1;
        const real=Object.hasOwn(x.eligible,cue);
        const witness=real&&settled!==null&&settled<=x.eligible[cue];
        const entry=settled!==null&&settled<=x.entry;
        assert.deepEqual([g.complete,g.stage,g.holdReleased,g.source,g.readyForCue,g.reentry,g.passed,g.arrivalTick,g.readyTick],
          [true,true,free,real,witness,entry,free&&witness&&entry,arrival,settled], JSON.stringify({id,pad,at,cue}));
        assert.equal(auditionPlan(id,d,'draft').entryPlayed,entry);
        if(g.passed)accepted.push([pad,at,cue].join('/'));
      }
    }
    all.push(accepted.length);
    if(id==='guide')assert.deepEqual(accepted,['east/16/cello','east/16/oboe','east/17/oboe']);
    else{
      for(const key of ['east/12/flute','east/14/bassoon','west/10/flute','west/12/bassoon'])assert.ok(accepted.includes(key));
      assert.ok(!accepted.includes('east/16/bassoon'));
    }
  }
  assert.deepEqual(all,[3,16]);
});

test('the same actual percussion re-entry PCM plan can lose evidence of a real usable cue',()=>{
  const variants=[['guide','east',16,'cello',18,'oboe'],['transfer','east',14,'bassoon',16,'bassoon']];
  for(const [id,pad,validDepart,goodCue,lateDepart,lateCue] of variants){
    const good=make(id,pad,validDepart,goodCue),late=make(id,pad,lateDepart,lateCue),
      early=edit(id,good,'cue','early'),copied=edit(id,good,'cue','cue-copy');
    assert.equal(grade(id,good).passed,true);
    assert.deepEqual(auditionPlan(id,good,'draft').events,auditionPlan(id,null,'score').events);
    assert.equal(grade(id,late).readyForCue,false);
    assert.equal(grade(id,late).source,true);
    assert.equal(grade(id,late).missedReason,'late-for-cue');
    for(const wrong of [early,copied,late]){
      assert.equal(grade(id,wrong).passed,false);
      assert.equal(grade(id,wrong).reentry,true);
      assert.deepEqual(auditionPlan(id,wrong,'draft'),auditionPlan(id,good,'draft'));
    }
    assert.equal(grade(id,early).missedReason,'cue-not-live-in-window');
    assert.equal(grade(id,copied).source,false);
    const plain=getStudy(id).cueCandidates;
    assert.equal(plain.find(row=>row.id==='cue-copy').writtenMidi,
      plain.find(row=>row.id===truth[id].last).midi);
  }
});

test('reference, isolated sources and draft have a single fixed score clock and literal acoustic tail',()=>{
  for (const [id,x] of Object.entries(truth)) {
    const score=auditionPlan(id,null,'score'),iso=auditionPlan(id,null,'sources');
    assert.equal(score.durationMs,6000);
    assert.equal(iso.durationMs,6000);
    assert.equal(iso.entryPlayed,false);
    assert.deepEqual(iso.events,score.events.filter(n=>n.role==='source'));
    assert.deepEqual(iso.events.map(({id,atTick,endTick,midi})=>[id,atTick,endTick,midi]),x.source);
    for(const n of iso.events)assert.ok(Math.abs(n.hz-440*2**((n.midi-69)/12))<1e-10);
    const strikes=score.events.filter(n=>n.role==='cymbal');
    const expected=id==='guide'?Array.from({length:16},(_,i)=>[8+i/2,i===15?18:9.5+i/2]):[[8,18]];
    assert.deepEqual(strikes.map(n=>[n.atTick,n.endTick]),expected);
    const tail=strikes.at(-1);
    assert.equal(tail.endTick,18);
    assert.ok(tail.gain>0);
    assert.equal(tail.releaseMs,tail.durationMs-tail.attackMs);
    const missed=id==='guide'?make(id,'east',15,'oboe'):make(id,'east',18,'bassoon');
    assert.equal(grade(id,missed).missedReason,id==='guide'?'hands-occupied':'late-for-entry');
    assert.deepEqual(auditionPlan(id,missed,'draft').events,score.events.filter(n=>n.role!=='snare'));
    assert.equal(score.events.find(n=>n.role==='snare').startMs,x.entry*250);
    const exact=make(id,'east',x.entry-3,x.last);
    assert.equal(grade(id,exact).readyTick,x.entry);
    assert.equal(auditionPlan(id,exact,'draft').entryPlayed,true);
    for(const n of score.events){
      assert.equal(n.endMs,n.endTick*250);
      assert.equal(n.startMs,n.atTick*250);
      assert.equal(n.durationMs,n.endMs-n.startMs);
      assert.ok(n.attackMs+n.releaseMs<=n.durationMs);
    }
  }
  const rings=auditionPlan('transfer',make('transfer','west',10,'flute'),'draft').events
    .find(n=>n.role==='cymbal');
  assert.ok(rings.atTick<10&&rings.endTick>15);
  assert.equal(tickAt('transfer',make('transfer','west',10,'flute'),15).phase,'ready');
});

test('the committed avatar follows continuous physical bends; setup and readiness do not move it',()=>{
  const east=make('guide','east',16,'cello');
  assert.deepEqual([tickAt('guide',east,15.999).x,tickAt('guide',east,16.5).x,tickAt('guide',east,17.5).x],[0,.5,1.5]);
  assert.equal(tickAt('guide',east,16).phase,'walking');
  assert.equal(tickAt('guide',east,18).phase,'setup');
  assert.equal(tickAt('guide',east,19).phase,'ready');
  const west=make('transfer','west',10,'flute');
  const points=[[10,0,0,0],[10.5,0,.5,0],[11,0,1,1],[11.5,-.5,1,1],
    [12,-1,1,1],[13,-2,1,2],[13.5,-2,.5,2],[14,-2,0,null],[15,-2,0,null]];
  for(const [t,x,z,segment] of points){
    const at=tickAt('transfer',west,t);
    assert.deepEqual([at.x,at.z,at.segment],[x,z,segment]);
  }
  assert.equal(tickAt('transfer',west,14.999).phase,'setup');
  assert.equal(tickAt('transfer',west,15).phase,'ready');
  assert.equal(tickAt('transfer',make('transfer','west',8,'flute'),12).phase,'blocked');
  assert.equal(tickAt('guide',make('guide','east',15,'oboe'),20).phase,'blocked');
  assert.deepEqual([tickAt('guide',make('guide','east',15,'oboe'),20).x,
    tickAt('guide',make('guide','east',15,'oboe'),20).z],[0,0]);
  assert.equal(tickAt('transfer',west,24).travelFraction,1);
});

test('independent swept centerline clearance never permits a rack cut, disk overlap or offstage jump',()=>{
  const paths=[['east',[[0,0],[2,0]],16,2],['west',[[0,0],[0,1],[-2,1],[-2,0]],10,4]];
  const g=getStudy('guide').stage;
  assert.deepEqual(g.rack,{minX:-1.55,maxX:-.45,minZ:-.36,maxZ:.50});
  assert.deepEqual(g.floor,{minX:-2.75,maxX:2.75,minZ:-.75,maxZ:1.75});
  assert.equal(g.radius,.22);
  assert.equal(g.unitsPerTick,1);
  assert.equal(g.setupTicks,1);
  // Every axis-aligned segment achieves the exact point-to-obstacle minimum
  // at its fixed axis and the variable coordinate clamped to the obstacle midpoint.
  const exactMinClearance=([a,b],r)=>{
    const axis=a[0]===b[0]?1:0;
    const m=axis?(r.minZ+r.maxZ)/2:(r.minX+r.maxX)/2;
    const closest=[...a]; closest[axis]=Math.max(Math.min(a[axis],b[axis]),Math.min(m,Math.max(a[axis],b[axis])));
    return Math.sqrt(sqDistancePointRect(...closest,r));
  };
  for(const [pad,coords,departure,travel] of paths){
    assert.deepEqual(g.routes[pad].path.map(({x,z})=>[x,z]),coords);
    for(let i=1;i<coords.length;i++){
      const p=coords[i-1],q=coords[i],dist=exactMinClearance([p,q],g.rack);
      assert.ok(dist>=.45-1e-12);
      for(const [x,z] of [p,q])
        assert.ok(x-g.radius>=g.floor.minX&&x+g.radius<=g.floor.maxX&&z-g.radius>=g.floor.minZ&&z+g.radius<=g.floor.maxZ);
    }
    let last;
    for(let i=0;i<=travel*64;i++){
      const d=make('transfer',pad,departure,'bassoon'),now=tickAt('transfer',d,departure+i/64);
      assert.ok(sqDistancePointRect(now.x,now.z,g.rack)>=g.radius**2);
      if(last)assert.ok(Math.abs(Math.hypot(now.x-last.x,now.z-last.z)-1/64)<1e-10);
      last=now;
    }
  }
  assert.ok(sqDistancePointRect(-1,0,g.rack)===0,'crafted c→west shortcut intersects rack');
});

test('invalid shape and scope fail closed; sparse commits and references never fabricate a cue',()=>{
  const id='guide',blank=emptyDraft(id);
  assert.equal(getStudy('__proto__'),null);
  assert.equal(emptyDraft('unknown'),null);
  assert.equal(grade(id,{...blank,proof:true}),null);
  for(const patch of [{type:'pad',value:'home'},{type:'pad',value:'__proto__'},
    {type:'depart',value:7},{type:'depart',value:'16'},{type:'depart',value:16.1},{type:'cue',value:'bassoon'},
    {type:'cue',value:'cello',chosen:true},{type:'not-an-action',value:null}]){
    assert.equal(update(id,blank,patch),null);
  }
  assert.equal(update(id,blank,{type:'cue',value:null}),blank);
  assert.equal(grade(id,blank).passed,false);
  assert.equal(grade(id,blank).missedReason,'unfinished');
  assert.equal(walkAt(id,blank,0).phase,'home');
  assert.equal(walkAt(id,blank,6001),null);
  assert.equal(walkAt(id,blank,Infinity),null);
  assert.equal(auditionPlan(id,null,'other'),null);
  assert.equal(auditionPlan(id,null,'draft'),null);
  assert.equal(auditionPlan(id,blank,'draft').entryPlayed,false);
  const noCue=make(id,'east',16,null);
  assert.equal(grade(id,noCue).passed,false);
  assert.equal(auditionPlan(id,noCue,'draft').entryPlayed,true);
  assert.deepEqual(auditionPlan(id,make(id,'east',16,'cello'),'score'),auditionPlan(id,null,'score'));
  assert.ok(Object.isFrozen(getStudy(id).stage.routes.west.segments[0].from));
  assert.ok(Object.isFrozen(auditionPlan(id,null,'score').events[0]));
  assert.ok(Object.isFrozen(noCue));
});
