import assert from 'node:assert/strict';
import {mountCadenceWorkshop,projectCadenceWorkshop,printedCadenceWorkshop} from '../src/cadence-workshop-scene.js';

const publicCase=(meter,tickCount,tickMs)=>({id:'case_'+meter,title:'neutral',key:meter===4?'C 大调':'E♭ 大调',meter,barCount:4,tickCount,tickMs,
 durationMs:tickCount*tickMs,ticks:Array.from({length:tickCount+1},(_,tick)=>({id:'tick'+tick,tick,startMs:tick*tickMs,label:'测试 · 格 '+tick}))});
const seen={events:[
 {id:'b1',role:'bass',at:2,endTick:6,midi:48,note:'C3',expected:true},
 {id:'s1',line:'soprano',at:3,endTick:5,midi:64,note:'E4',correct:true},
 {id:'i1',line:'inner',at:2,endTick:8,midi:55,note:'G3',answer:'private'},
 {id:'b2',voice:'bass',startMs:10*240,endMs:12*240,midi:55}
]};
const identity={promised:null,actual:null,outcome:null,grouping:null,bassBefore:null,bassAt:null,sopranoBefore:null,sopranoAt:null};
const selected={promised:12,actual:12,outcome:'evaded',grouping:'forward',bassBefore:'b1',bassAt:null,sopranoBefore:null,sopranoAt:'s1'};
const opts=Object.fromEntries(['bassBefore','bassAt','sopranoBefore','sopranoAt'].map(k=>[k,Array.from({length:16},(_,i)=>({id:k[0]+i,label:'中性事件 '+i}))]));
const P=v=>[v.kind,v.tick??v.choice??v.event??v.page??'-'].join(':');
assert.equal(mountCadenceWorkshop(null).available,false);
assert.equal(mountCadenceWorkshop({getContext(){throw Error('denied');}}).available,false);
let layers=0,targets=0,markers=0;
for(const [meter,count,ms] of [[4,32,240],[3,24,310]]){
 const meta=publicCase(meter,count,ms);
 for(const [w,h] of [[245,490],[286,548],[390,560],[740,589],[1220,635]]){
  const draw=(tool,draft,selection,options,raw,page=0)=>projectCadenceWorkshop(w,h,{meta,tool,draft,selection,options,raw},{page});
  const blind=draw('promised',{...identity,take:'a'}, {tick:null});
  const blindB=draw('promised',{...identity,take:'b'}, {tick:null},undefined,null);
  assert.equal(JSON.stringify(blind),JSON.stringify(blindB),'take cannot change blank initial neutral geometry');
  assert.equal(blind.events.length,0);assert.ok(!blind.hasRaw);
  const g=draw('actual',selected,{tick:12},undefined,seen);
  assert.equal(g.markers[0].tick,g.markers[1].tick);
  assert.equal(g.markers[0].x,g.markers[1].x,'actual and expected same tick must use exact same time position');
  assert.notEqual(g.markers[0].y,g.markers[1].y);assert.notEqual(g.markers[0].shape,g.markers[1].shape);
  const shifted=draw('actual',{...selected,actual:16},{tick:16},undefined,seen);
  assert.equal(shifted.markers[0].x,g.markers[0].x);assert.ok(shifted.markers[1].x>g.markers[1].x);
  assert.deepEqual(shifted.events,g.events,'mark movement cannot retime or transpose the source');
  assert.ok(g.events.some(e=>e.id==='b1'&&e.line==='bass'&&e.at===2&&e.end===6&&e.midi===48));
  for(const e of g.events)assert.ok(e.x===g.x(e.at)&&e.x2===g.x(e.end)&&!('answer' in e)&&!('correct' in e)&&!('expected' in e));
  const ghost=draw('bassAt',identity,{event:null},[],null);
  assert.equal(ghost.controls.length,0);assert.equal(ghost.events.length,0);
  const read=printedCadenceWorkshop(meta,selected,seen),silent=printedCadenceWorkshop(meta,identity,null);
  assert.match(read.description.join('\n'),/低音 B1 · C3 · 原谱格 2–6/);
  assert.ok(!silent.description.join('').includes('C3')&&!silent.description.join('').includes('B1'));
  for(const tool of Object.keys(identity)){
   const selection=Object.hasOwn(opts,tool)?{event:null}:tool==='actual'||tool==='promised'?{tick:null}:{choice:null};
   const visible=draw(tool,identity,selection,opts[tool]);
   const all=new Set();
   for(let p=0;p<visible.pages;p++){
    const layer=draw(tool,identity,selection,opts[tool],null,p);layers++;targets+=layer.controls.length;
    for(const [i,c] of layer.controls.entries()){
     assert.ok(c.w>=46&&c.h>=46&&c.left>=0&&c.right<=w&&c.top>=0&&c.bottom<=h);
     if(c.kind!=='page')all.add(P(c));
     for(const b of layer.controls.slice(i+1))assert.ok(c.right<=b.left||b.right<=c.left||c.bottom<=b.top||b.bottom<=c.top);
    }
   }
   assert.equal(all.size,visible.items.length);
  }
  markers+=shifted.markers.length;
 }
}
console.log(JSON.stringify({ok:true,layers,targets,markers,sameTickSeparatesShapes:true,actualTimeAndSourceInvariant:true,blindTakeNeutral:true,lockedControlsEmpty:true,noHiddenScoreFields:true}));
