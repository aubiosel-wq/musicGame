import test from 'node:test';
import assert from 'node:assert/strict';
import {
 getCorridor,createWalk,walkAt,updateWalk,entryHref,demoPlan,recordDemo,demoOutcome,chooseDocBadge,
} from '../src/koto-practice-corridor-model.js';
import {getKotoCorridorArchitecture} from '../src/koto-practice-corridor-architecture.js';

const nodes={hub:[0,5.65],junction:[0,3.35],west:[-2,3.35],east:[2,3.35],
 press:[-3.25,1.60],release:[3.25,1.60],middle:[0,1.60],lineage:[0,-.40],listening:[-2.45,-.45]};
const links={
 'hub/press':['hub','junction','west','press'],'hub/release':['hub','junction','east','release'],
 'hub/lineage':['hub','junction','middle','lineage'],'press/release':['press','west','junction','east','release'],
 'press/lineage':['press','west','junction','middle','lineage'],'release/lineage':['release','east','junction','middle','lineage'],
 'hub/listening':['hub','junction','middle','listening'],'press/listening':['press','west','junction','middle','listening'],
 'release/listening':['release','east','junction','middle','listening'],'lineage/listening':['lineage','middle','listening'],
};
const xy=p=>[p.x,p.z];
const act=(w,kind,more={})=>updateWalk(w,{kind,...more});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
const choose=(direction,cutoff='natural')=>({direction,cutoff});
function go(to,w=createWalk()){
 w=act(act(w,'request',{target:to}),'depart');
 for(let i=0;i<8&&w.status==='walking';i++)w=act(w,'step');
 return w;
}
function pointOn(p,a,b){
 const d=[b[0]-a[0],b[1]-a[1]],l=d[0]**2+d[1]**2;
 const t=l?Math.max(0,Math.min(1,((p[0]-a[0])*d[0]+(p[1]-a[1])*d[1])/l)):0;
 return Math.hypot(p[0]-a[0]-t*d[0],p[1]-a[1]-t*d[1]);
}
function rectDistance(p,r){
 const dx=Math.max(r.minX-p[0],0,p[0]-r.maxX),dz=Math.max(r.minZ-p[1],0,p[1]-r.maxZ);
 return Math.hypot(dx,dz);
}
function rectSpanClearance(a,b,r){
 // For disjoint closed line/rectangle the minimizing pair is an endpoint
 // or a corner, except parallel faces whose endpoint/corner also realizes it.
 // Slab intersection explicitly returns zero for overlapping intervals.
 let lower=0,upper=1;
 for(const [i,lo,hi] of [[0,r.minX,r.maxX],[1,r.minZ,r.maxZ]]){
  const delta=b[i]-a[i];
  if(!delta){if(a[i]<lo||a[i]>hi){lower=1;upper=0;}continue;}
  const part=[(lo-a[i])/delta,(hi-a[i])/delta].sort((x,y)=>x-y);
  lower=Math.max(lower,part[0]);upper=Math.min(upper,part[1]);
 }
 if(lower<=upper)return 0;
 const corners=[[r.minX,r.minZ],[r.minX,r.maxZ],[r.maxX,r.minZ],[r.maxX,r.maxZ]];
 return Math.min(rectDistance(a,r),rectDistance(b,r),...corners.map(p=>pointOn(p,a,b)));
}

test('all twenty directed routes retain their signed tree geometry and clear the floor, props, and four destination footprints',()=>{
 const room=getCorridor();
 assert.deepEqual(Object.fromEntries(room.nodes.map(n=>[n.id,xy(n)])),nodes);
 assert.equal(room.avatarRadius,.22);
 assert.deepEqual(room.edges,[['hub','junction'],['junction','west'],['west','press'],['junction','east'],['east','release'],
  ['junction','middle'],['middle','lineage'],['middle','listening']]);
 const architecture=getKotoCorridorArchitecture(),staticRects=[...architecture.propKeepouts,
  ...architecture.solids.filter(s=>s.max[1]>.01).map(s=>({minX:s.min[0],maxX:s.max[0],minZ:s.min[2],maxZ:s.max[2]}))];
 let clearance=Infinity,legacyClearance=Infinity,obstacleClearance=Infinity,branchClearance=Infinity;
 for(const [names,ids] of Object.entries(links)){
  const [from,to]=names.split('/'),start=walkAt(from,to,0),finish=walkAt(from,to,80);
  assert.deepEqual(start.path.map(p=>p.id),ids);
  assert.deepEqual(walkAt(to,from,0).path.map(p=>p.id),[...ids].reverse());
  assert.deepEqual(xy(start.position),nodes[from]);assert.deepEqual(xy(finish.position),nodes[to]);
  const pairs=ids.slice(1).map((n,i)=>[nodes[ids[i]],nodes[n]]);
  const total=pairs.reduce((sum,[a,b])=>sum+Math.hypot(a[0]-b[0],a[1]-b[1]),0);
  close(start.totalDistance,total);close(walkAt(to,from,0).totalDistance,total);
  for(const [a,b] of pairs){
   for(const {minX,maxX,minZ,maxZ} of [room.floor,architecture.visualFloor])
    for(const p of [a,b])assert.ok(p[0]>=minX+.22&&p[0]<=maxX-.22&&p[1]>=minZ+.22&&p[1]<=maxZ-.22);
   for(const station of room.stations){
    const c=rectSpanClearance(a,b,station.obstacle);
    clearance=Math.min(clearance,c);
    if([a,b].includes(nodes.listening))branchClearance=Math.min(branchClearance,c);
    else if(station.id!=='listening')legacyClearance=Math.min(legacyClearance,c);
   }
   for(const r of staticRects)
    obstacleClearance=Math.min(obstacleClearance,rectSpanClearance(a,b,r));
  }
  for(let i=0;i<=20;i++){
   const x=xy(walkAt(from,to,total*i/20).position),y=xy(walkAt(to,from,total*(20-i)/20).position);
   close(x[0],y[0]);close(x[1],y[1]);
   assert.ok(pairs.some(([a,b])=>pointOn(x,a,b)<1e-10));
  }
 }
 close(legacyClearance,.48);
 close(clearance,.40851123689715024);
 assert.ok(clearance>room.avatarRadius);
 assert.ok(obstacleClearance>room.avatarRadius);
 close(branchClearance,.40851123689715024);
 assert.ok(branchClearance-room.avatarRadius>.18);
});

test('request, physical departure, step and actual arrival are distinct; only final explicit activation yields proper inert href',()=>{
 let w=createWalk();
 assert.equal(w.status,'idle');assert.equal(w.at,'hub');assert.equal(entryHref(w),null);
 w=act(w,'request',{target:'press'});
 assert.equal(w.status,'requested');assert.deepEqual(xy(w.position),nodes.hub);
 assert.equal(w.target,'press');assert.equal(w.arrived,false);assert.equal(demoPlan(w,choose('up')),null);
 assert.equal(entryHref(w,'press'),null);assert.equal(act(w,'step'),w);
 w=act(w,'depart');
 assert.equal(w.status,'walking');assert.equal(w.at,null);assert.equal(entryHref(w,'press'),null);
 for(const name of ['junction','west']){
  w=act(w,'step');assert.equal(w.status,'walking');assert.deepEqual(xy(w.position),nodes[name]);assert.equal(entryHref(w,'press'),null);
 }
 w=act(w,'step');
 assert.equal(w.status,'arrived');assert.equal(w.arrived,true);assert.equal(w.at,'press');
 assert.deepEqual(xy(w.position),nodes.press);assert.equal(w.journeyProgress,1);
 assert.equal(entryHref(w,'press'),'./koto-press-studio.html');assert.equal(entryHref(w,'release'),null);
 assert.equal(entryHref(structuredClone(w),'press'),null);assert.equal(entryHref({...w,at:'release'},'release'),null);
});

test('live interpolation, size cap, pause, reverse, transit and restarts do not teleport or unlock other benches',()=>{
 let w=act(act(createWalk(),'request',{target:'lineage'}),'depart');
 w=act(w,'advance',{distance:1000});close(w.distance,1.25);
 assert.deepEqual(xy(w.position),[0,4.4]);
 assert.equal(act(w,'request',{target:'press'}),w);
 w=act(w,'pause');const p=xy(w.position);assert.equal(w.status,'paused');
 assert.equal(act(w,'step'),w);assert.equal(act(w,'advance',{distance:1}),w);assert.equal(entryHref(w),null);
 w=act(w,'cancel');assert.equal(w.direction,'back');assert.equal(w.status,'paused');assert.deepEqual(xy(w.position),p);
 w=act(act(w,'depart'),'step');assert.equal(w.at,'hub');assert.equal(w.status,'idle');assert.equal(entryHref(w),null);
 const press=go('press');
 w=act(act(press,'request',{target:'release'}),'depart');assert.deepEqual(w.path.map(x=>x.id),links['press/release']);
 w=act(w,'step');assert.deepEqual(xy(w.position),nodes.west);
 w=act(w,'step');assert.deepEqual(xy(w.position),nodes.junction);
 w=act(w,'cancel');assert.equal(w.direction,'back');assert.deepEqual(xy(w.position),nodes.junction);
 w=act(w,'step');assert.deepEqual(xy(w.position),nodes.west);assert.equal(entryHref(w,'press'),null);
 w=act(w,'step');assert.equal(w.at,'press');assert.equal(entryHref(w),'./koto-press-studio.html');
 const pending=act(w,'request',{target:'release'}),undone=act(pending,'cancel');
 assert.equal(entryHref(pending),null);assert.equal(entryHref(undone),'./koto-press-studio.html');
 for(const [id,href] of [['release','./koto-release-studio.html'],['lineage','./koto-lineage-gallery.html']]){
  const result=go(id,undone);assert.equal(entryHref(result,id),href);assert.ok(!/[?#]/.test(href));
 }
});

test('inaccessible requests/invalid distance and fabricated states do not move on graph or enable entry',()=>{
 const w=createWalk(),request=act(w,'request',{target:'junction'});
 assert.equal(request,w);
 for(const bad of [-1,Infinity,NaN,'1'])assert.equal(walkAt('hub','press',bad),null);
 assert.equal(walkAt('hub','unregistered',0),null);
 const travelling=act(act(w,'request',{target:'lineage'}),'depart');
 assert.equal(act(travelling,'advance',{distance:Infinity}),travelling);
 assert.equal(act(travelling,'advance',{distance:-1}),travelling);
 assert.equal(demoPlan(travelling,choose('up')),null);
 assert.equal(entryHref({status:'arrived',at:'lineage'}),null);
 assert.equal(act({status:'arrived',at:'lineage'},'step').at,'hub');
});

test('one original pluck identity and actual fixed ramps differ in direction while preserving the event and end',()=>{
 const press=go('press'),release=go('release');
 const p=demoPlan(press,choose('up')),r=demoPlan(release,choose('down'));
 for(const plan of [p,r]){
  assert.equal(plan.kind,'synthetic');assert.equal(plan.scope,'pitch');assert.equal(plan.durationMs,1320);
  assert.equal(plan.events.length,1);
  const [e]=plan.events;
  assert.deepEqual([e.id,e.voice,e.string,e.midi,e.atMs,e.durationMs],['pluck','main',5,62,180,980]);
  assert.deepEqual(e.knots.map(k=>k.atMs),[180,420,780,1160]);
 }
 assert.deepEqual(p.events[0].knots.map(k=>k.cents),[0,0,100,100]);
 assert.deepEqual(r.events[0].knots.map(k=>k.cents),[100,100,0,0]);
 close(p.events[0].knots[0].hz,293.6647679174076);close(p.events[0].knots[2].hz,311.1269837220809);
 close(p.events[0].knots[0].hz,r.events[0].knots[3].hz);
 close(p.events[0].knots[3].hz,r.events[0].knots[0].hz);
 assert.deepEqual(demoPlan(press,choose('down')).events,r.events);
 assert.deepEqual(demoPlan(release,choose('up')).events,p.events);
 assert.deepEqual(demoPlan(press,choose('steady')).events[0].knots.map(k=>k.cents),[0,0]);
 assert.deepEqual(demoPlan(release,choose('steady')).events[0].knots.map(k=>k.cents),[100,100]);
});

test('early damp provides only part of the actual pitch trajectory; late reaches exact pitch without a new onset',()=>{
 const w=go('press');
 for(const [direction,start] of [['up',0],['down',100]]){
  const early=demoPlan(w,choose(direction,'early')),late=demoPlan(w,choose(direction,'late'));
  const e=early.events[0],l=late.events[0];
  assert.equal(early.events.length,1);assert.equal(late.events.length,1);
  assert.equal(e.atMs,180);assert.equal(l.atMs,180);assert.equal(e.atMs+e.durationMs,610);assert.equal(l.atMs+l.durationMs,940);
  assert.deepEqual(e.knots.map(k=>k.atMs),[180,420,610]);assert.deepEqual(l.knots.map(k=>k.atMs),[180,420,780,940]);
  close(e.knots.at(-1).cents,start+(direction==='up'?1:-1)*100*(610-420)/(780-420));
  assert.equal(l.knots.at(-1).cents,100-start);
  const partial=demoOutcome(w,recordDemo(early,true),choose(direction,'early'));
  const finish=demoOutcome(w,recordDemo(late,true),choose(direction,'late'));
  assert.equal(partial.reachedTarget,false);assert.equal(finish.reachedTarget,true);
  assert.equal(finish.attackCount,1);assert.equal(finish.historicalEvidence,false);
 }
 assert.equal(demoPlan(w,choose('unknown')),null);
 assert.equal(demoPlan(w,choose('up','play-unbounded')),null);
});

test('document corner has separately identifiable local abstract cues and manually chosen badges without score or historical evidence',()=>{
 const w=go('lineage'),doc=demoPlan(w);
 assert.equal(doc.kind,'synthetic');assert.equal(doc.scope,'doc');assert.equal(doc.durationMs,620);
 assert.deepEqual(doc.events.map(e=>[e.id,e.voice,e.actor,e.midi,e.atMs,e.durationMs]),[
  ['doc-model','score',null,65,120,95],['doc-limit','score',null,69,380,95],
 ]);
 assert.ok(doc.events.every(e=>!Object.hasOwn(e,'knots')));
 const badges=chooseDocBadge(w,[],'cannot-prove-origin');
 assert.deepEqual(chooseDocBadge(w,[...badges,'unverified'],'model-only'),['model-only','cannot-prove-origin']);
 assert.deepEqual(chooseDocBadge(go('press'),[],'model-only'),[]);
 assert.equal(demoOutcome(w,null),null);
 assert.deepEqual(demoOutcome(w,recordDemo(doc,true)),{station:'lineage',scope:'doc',cueCount:2,historicalEvidence:false});
});

test('readback requires exact completed applicable native plan, correct choice and current arrival without room transfer',()=>{
 const w=go('press'),plan=demoPlan(w,choose('up')),proof=recordDemo(plan,true);
 assert.equal(recordDemo(plan,false),null);assert.equal(recordDemo(plan,'true'),null);
 assert.equal(recordDemo(structuredClone(plan),true),null);
 assert.equal(demoOutcome(w,proof,choose('down')),null);
 const out=demoOutcome(w,proof,choose('up'));
 assert.equal(out.endCents,100);assert.equal(out.attackCount,1);
 let pending=act(w,'request',{target:'release'});
 assert.equal(demoOutcome(pending,proof),null);
 pending=act(pending,'cancel');assert.deepEqual(demoOutcome(pending,proof),out);
 const release=go('release',w),again=go('press',release);
 assert.equal(demoOutcome(release,proof),null);assert.equal(demoOutcome(again,proof),null);
 assert.equal(demoOutcome(createWalk(),proof),null);
 assert.ok(Object.isFrozen(w)&&Object.isFrozen(plan.events[0].knots)&&Object.isFrozen(out));
 assert.deepEqual(Object.keys(out),['station','scope','direction','cutoff','attackCount','startCents','endCents','atMs','endMs','durationMs','reachedTarget','historicalEvidence']);
});

test('the fourth branch is a quiet route only, with no new synthetic note, document proof or indirect entry',()=>{
 const model=getCorridor(),door=model.stations.at(-1);
 assert.deepEqual(door,{id:'listening',label:'听证廊门',href:'./japanese-score-listening-desk.html',
  x:-2.45,z:-1.55,obstacle:{minX:-3.24,maxX:-1.66,minZ:-1.79,maxZ:-1.30},approach:{x:-2.45,z:-.45}});
 assert.equal(model.stations.length,4);
 assert.deepEqual(Object.keys(model.options),['directions','cutoffs','docBadges']);
 const pending=act(createWalk(),'request',{target:'listening'});
 assert.equal(pending.status,'requested');assert.equal(entryHref(pending,'listening'),null);
 assert.equal(act(pending,'step'),pending);
 let w=act(pending,'depart');
 for(const name of ['junction','middle']){
  w=act(w,'step');
  assert.equal(w.status,'walking');
  assert.deepEqual(xy(w.position),nodes[name]);
  assert.equal(entryHref(w,'listening'),null);
 }
 w=act(w,'step');
 assert.deepEqual(xy(w.position),nodes.listening);
 assert.equal(w.status,'arrived');assert.equal(w.at,'listening');
 assert.equal(entryHref(w),'./japanese-score-listening-desk.html');
 assert.equal(entryHref(w,'press'),null);
 assert.equal(entryHref(w,'lineage'),null);
 assert.equal(entryHref(structuredClone(w),'listening'),null);
 assert.equal(demoPlan(w),null);
 for(const {id:direction} of model.options.directions)for(const {id:cutoff} of model.options.cutoffs){
  assert.equal(demoPlan(w,choose(direction,cutoff)),null);
  assert.equal(recordDemo(demoPlan(w,choose(direction,cutoff)),true),null);
 }
 assert.deepEqual(chooseDocBadge(w,['model-only'],'cannot-prove-origin'),[]);
 const lineage=go('lineage'),prior=recordDemo(demoPlan(lineage),true);
 assert.ok(prior);
 assert.equal(demoOutcome(w,prior),null);
 assert.equal(demoOutcome(go('lineage',w),prior),null);
 assert.equal(demoPlan(act(w,'reset')),null);
});

test('each directed route can walk outbound, pause and reverse exactly without changing legitimate legacy or quiet gates',()=>{
 const stations=new Map(getCorridor().stations.map(s=>[s.id,s.href]));
 for(const [key,initial] of Object.entries(links))for(const backward of [false,true]){
  const [from,to]=backward?key.split('/').reverse():key.split('/');
  const expected=backward?[...initial].reverse():initial;
  const start=from==='hub'?createWalk():go(from);
  assert.equal(start.at,from);
  const requested=act(start,'request',{target:to});
  assert.deepEqual(requested.path.map(x=>x.id),expected);
  assert.equal(requested.at,from);assert.equal(entryHref(requested),null);
  const unchanged=act(requested,'cancel');
  assert.equal(unchanged.at,from);
  assert.equal(entryHref(unchanged),stations.get(from)??null);
  let w=act(requested,'depart');
  for(const [i,next] of expected.slice(1).entries()){
   assert.equal(entryHref(w),null);
   w=act(w,'step');
   assert.deepEqual(xy(w.position),nodes[next]);
   assert.equal(w.at,i===expected.length-2?to:null);
  }
  assert.equal(entryHref(w),stations.get(to)??null);
  assert.equal(w.status,to==='hub'?'idle':'arrived');

  // Reverse from a true interior point, not a vertex or fabricated state.
  w=act(requested,'depart');
  const total=w.totalDistance,mid=total*.53;
  for(let i=0;i<40&&mid-w.distance>1e-9;i++)w=act(w,'advance',{distance:Math.min(.73,mid-w.distance)});
  close(w.distance,mid);
  const q=xy(w.position),onPath=xy(walkAt(from,to,mid).position);
  close(onPath[0],q[0]);close(onPath[1],q[1]);
  const p=act(w,'pause');
  assert.equal(p.status,'paused');assert.equal(act(p,'step'),p);
  const turn=act(p,'cancel');
  assert.equal(turn.direction,'back');
  assert.deepEqual(xy(turn.position),q);
  assert.equal(entryHref(turn),null);
  w=act(turn,'depart');
  w=act(w,'advance',{distance:.3});
  close(w.distance,mid-.3);
  assert.equal(entryHref(w),null);
  for(let i=0;i<15&&w.status==='walking';i++){
   const distance=w.distance;
   w=act(w,'step');
   if(w.status==='walking'){
    assert.ok(w.distance<distance);assert.equal(entryHref(w),null);
   }
  }
  assert.deepEqual(xy(w.position),nodes[from]);
  assert.equal(w.at,from);
  assert.equal(entryHref(w),stations.get(from)??null);
 }
});
