import test from 'node:test';
import a from 'node:assert/strict';
import {createTideMetricContrastSession} from '../src/compound-tide-metric-contrast-session.js';
import {projectTideMetricContrast as project,hitTideMetricContrast as hit} from '../src/compound-tide-metric-contrast-scene.js';
const complete=t=>({natural:true,nativeClock:true,elapsedMs:3000,eventsScheduled:t.plan.events.length});
const mark=(s,t,ms)=>ms.forEach(i=>a.ok(s.action('toggle',t,i)));
const hear=(s,t)=>{const x=s.start(t);a.ok(x);a.ok(s.finish(x,complete(x)));};
const two=[0,3,6,9],three=[0,2,4,6,8,10];
test('neither one committed anonymous take nor two committed drafts disclose the answer before explicit comparison',()=>{
 const s=createTideMetricContrastSession('guide',1);
 mark(s,'a',three);mark(s,'b',two);
 a.equal(s.action('commit','a'),false);a.equal(s.compare(),null);
 hear(s,'a');a.ok(s.action('commit','a'));
 a.equal(s.view().revealed,null);a.equal(s.view().ready,false);
 hear(s,'b');a.ok(s.action('commit','b'));a.equal(s.view().ready,true);a.equal(s.view().revealed,null);
 const r=s.compare();a.equal(r.passed,true);a.equal(r.takes.a.meter,'3/4');a.equal(r.takes.b.meter,'6/8');
 a.ok(s.action('toggle','b',1));a.equal(s.view().revealed,null);a.equal(s.compare(),null);
 a.ok(s.action('commit','b'));a.equal(s.compare().passed,false);a.deepEqual(s.view().audibleReceipts,['a','b']);
});
test('quiet, solo, incomplete, stopped and stale callbacks cannot authorize grading',()=>{
 const s=createTideMetricContrastSession();
 a.equal(s.start('a',{audible:false}),null);a.equal(s.action('commit','a'),false);
 const solo=s.start('a',{scope:'lower'});a.equal(s.finish(solo,complete(solo)),false);
 const t=s.start('a');a.equal(s.finish(t,{...complete(t),elapsedMs:2999.98}),false);
 const stopped=s.start('a');s.cancel();a.equal(s.finish(stopped,complete(stopped)),false);
 const previous=s.start('a');s.reset('transfer',1);
 const current=s.start('b');
 a.equal(s.finish(previous,complete(previous)),false);a.ok(s.finish(current,complete(current)));
 a.equal(s.finish(current,complete(current)),false);a.deepEqual(s.view().audibleReceipts,['b']);
 a.equal(s.compare(),null);
});
test('physical equal cells and half-open hit areas remain uniform without leaking grouping geometry',()=>{
 let count=0;
 for(let w=282;w<1141;w++)for(const h of [270,320,348,400]){
  const p=project(w,h);a.ok(p.available);a.equal(p.targets.length,12);
  for(const t of p.targets){
   a.ok(t.w>=44&&t.h>=44&&t.left>=0&&t.right<=w);a.equal(p.targets[0].w,t.w);
   a.equal(hit(p,t.x,t.y),t);a.equal(hit(p,t.left,t.top),t);a.equal(hit(p,t.right,t.y),null);
  }
  count++;
 }
 a.equal(count,3436);a.equal(hit(project(281,270),30,88),null);
});
