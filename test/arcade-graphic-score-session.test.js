import test from 'node:test';
import a from 'node:assert/strict';
import {createGraphicScoreSession} from '../src/arcade-graphic-score-session.js';
import {projectGraphicScorePlinth as project,hitGraphicScorePlinth as hit} from '../src/arcade-graphic-score-scene.js';
import {getStudy} from '../src/arcade-graphic-score-model.js';
const rules={guide:{dir:'west-east',p:[1,5,48],q:[4,6,67],r:[8,11,57]},transfer:{dir:'east-west',p:[7,11,48],q:[6,8,67],r:[1,4,57],s:[5,6,74]}};
const fixture=(g,id,v,alt=false)=>{
 g.commit({type:'read',version:v,direction:rules[id].dir});
 for(const [plate,val] of Object.entries(rules[id])){
  if(plate==='dir')continue;
  const [startTick,endTick,midi]=val;
  a.notEqual(g.commit({type:'write',version:v,plate,startTick,endTick,midi:alt&&plate==='r'?60:midi}),'invalid');
 }
};
const witness=t=>({natural:true,elapsedMs:2400,nativeClock:t.mode==='audio',nativeCount:t.mode==='audio'?t.plan.events.length:0,completeView:true});
function playback(g,v,scope='all',mode='audio'){
 const t=g.request(v,scope,mode);a.ok(t);return [t,g.finish(t,witness(t))];
}
test('two deliberately different full takes, mode-separated, current-revision and explicit review',()=>{
 const g=createGraphicScoreSession();
 a.equal(g.request('a','all','audio'),null);a.equal(g.check('audio'),null);
 fixture(g,'guide','a');fixture(g,'guide','b');a.equal(playback(g,'a','p')[1],false);
 a.equal(playback(g,'a')[1],true);a.equal(playback(g,'b','all','visual')[1],true);
 a.equal(g.check('audio'),null);a.equal(g.check('visual'),null);
 playback(g,'b');a.equal(g.view().marked,null);
 a.equal(g.check('audio').assessment.distinct,false);
 a.equal(g.commit({type:'write',version:'b',plate:'r',startTick:8,endTick:11,midi:60}),'written');
 a.equal(g.check('audio'),null);a.equal(g.view().receipts.a.mode,'audio');
 playback(g,'b');a.equal(g.check('audio').assessment.passed,true);
});
test('changing only direction invalidates semantic proof without changing literal audio, and stale or incomplete callbacks cannot qualify',()=>{
 const g=createGraphicScoreSession('transfer');
 fixture(g,'transfer','a');fixture(g,'transfer','b',true);
 playback(g,'a');const pending=g.request('b','all','audio');
 a.equal(g.commit({type:'read',version:'b',direction:'west-east'}),'written');
 a.equal(g.finish(pending,witness(pending)),false);
 const change=g.request('b','all','audio');a.deepEqual(change.plan,pending.plan);
 a.equal(g.finish(change,{...witness(change),elapsedMs:2399.9}),false);
 playback(g,'b');a.equal(g.check('audio').assessment.versions.b.direction,false);
 const old=g.request('b','all','audio');g.reset('guide');g.reset('transfer');
 a.equal(g.finish(old,witness(old)),false);a.equal(g.check('audio'),null);
});
test('optional visual receipt requires positive continuity; does not substitute audible permission',()=>{
 const g=createGraphicScoreSession('transfer');fixture(g,'transfer','a');fixture(g,'transfer','b',true);
 const bad=g.request('a','all','visual');a.equal(g.finish(bad,{...witness(bad),completeView:false}),false);
 playback(g,'a','all','visual');playback(g,'b','all','visual');a.equal(g.check('audio'),null);
 a.deepEqual([g.check('visual').mode,g.check('visual').assessment.passed],['visual',true]);
});
test('paints physical direction relative to camera but keeps author meaning, collision-free targets through 320px',()=>{
 let layouts=0,hits=0;
 for(const id of ['guide','transfer'])for(let w=216;w<=1150;w++)for(const h of [422,428,520]){
  const study=getStudy(id),west=project(w,h,study,{side:'west'}),east=project(w,h,study,{side:'east'});
  for(const plan of [west,east]){
   layouts++;a.equal(Math.sign(plan.arrow[1][0]-plan.arrow[0][0]),(id==='guide'?1:-1)*plan.sign);
   for(const t of plan.targets){
    a.ok(t.w>=44&&t.h>=44&&t.left>=0&&t.right<=w);
    a.equal(hit(plan,t.x,t.y),t);hits++;
    a.equal(hit(plan,t.left,t.top),t);hits++;
    a.equal(hit(plan,t.right,t.y),null);hits++;
   }
   for(const [i,b] of plan.targets.entries())for(const q of plan.targets.slice(i+1))a.ok(b.right<=q.left||q.right<=b.left||b.bottom<=q.top||q.bottom<=b.top);
  }
 }
 a.equal(layouts,11220);a.equal(hits,117810);a.equal(hit(project(215,428,getStudy('guide')),20,20),null);
});
