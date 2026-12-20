import test from 'node:test';
import a from 'node:assert/strict';
import {getStudy,emptyDraft,update,poseAt} from '../src/shakuhachi-pitch-gesture-model.js';
import {drawShakuhachiPitchGesture,hitShakuhachiPitchGesture,projectShakuhachiPitchGesture} from '../src/shakuhachi-pitch-gesture-scene.js';
const keys=['depart','reach','leave','home'];
function prepared(id,knots,gesture,breath){
 let d=update(id,emptyDraft(id),{type:'gesture',value:gesture});
 d=update(id,d,{type:'breath',value:breath});
 return knots.reduce((v,tick,i)=>update(id,v,{type:'knot',key:keys[i],value:tick}),d);
}
function render(study,draft,other={}){
 let path=[];const trace=[];
 const c={beginPath(){path=[];},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},
  stroke(){trace.push({style:this.strokeStyle,path:[...path]});},arc(x,y,r){path.push([x,y,r]);},
  createLinearGradient(){return {addColorStop(){}};},fillText(){},closePath(){},fill(){},
  fillRect(){},strokeRect(){},setLineDash(){},save(){},restore(){},rect(){},clip(){}};
 const gestureRows=keys.flatMap(key=>{
  const tick=draft.knots[key];
  return tick===null?[]:[{key,tick,...poseAt(study.id,draft,tick*study.tickMs)}];
 });
 const view={draft,gestureRows,...other},shape=projectShakuhachiPitchGesture(268,444,study,view);
 drawShakuhachiPitchGesture(c,shape,study,view);return trace;
}
test('reference and neutral viewing never apply a draft gesture; both actual stage cameras react to the authored profile',()=>{
 const study=getStudy('guide'),d=prepared('guide',[2,4,6,8],'meri','continuous');
 for(const viewpoint of ['stage','profile']){
  const g=projectShakuhachiPitchGesture(268,444,study,{viewpoint});
  for(const [i,t] of g.targets.entries()){
   a.ok(t.w>=44&&t.h>=44);
   a.deepEqual(hitShakuhachiPitchGesture(g,t.x+t.w/2,t.y+t.h/2),{kind:'position',value:i,key:keys[i]});
  }
  const m=1100,pose=poseAt('guide',d,m);
  const gap=scope=>render(study,d,{viewpoint,play:{scope,elapsedMs:m,pose}})
   .find(x=>x.style==='#fff1cb').path;
  a.deepEqual(gap('reference'),gap('neutral'));
  a.notDeepEqual(gap('tube'),gap('reference'));
 }
});
test('partial authoring and unordered knots never draw an invented connecting trail or a second audible seam',()=>{
 const study=getStudy('guide'),color=x=>x.map(y=>y.style);
 const partial=prepared('guide',[null,4,6,null],'meri','reattack');
 const wrong=prepared('guide',[4,2,6,8],'meri','reattack');
 for(const draft of [partial,wrong]){
  const x=color(render(study,draft));
  a.ok(!x.includes('#e9c9a4'));a.ok(!x.includes('#ffe0ac'));
 }
 const good=prepared('guide',[2,4,6,8],'meri','reattack');
 const z=color(render(study,good));
 a.ok(z.includes('#e9c9a4'));a.ok(z.includes('#ffe0ac'));
});
