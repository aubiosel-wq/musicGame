import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,experiment,emptyDraft,update,draftTrace,grade} from '../src/sax-octave-linkage-model.js';

const IDS=['s1','s2','s3','s4','s5'], ROUTES=['off','body','bocal','both'];
const SIG={
 guide:{inputs:[[false,true],[true,true],[true,true],[true,false],[false,false]],routes:['off','body','body','bocal','off'],
  keep:['s3'],switch:'s4',close:'s5'},
 transfer:{inputs:[[true,false],[true,false],[true,true],[true,true],[false,true]],routes:['bocal','bocal','body','body','off'],
  keep:['s2','s4'],switch:'s3',close:'s5'}
};
const set=(id,d,type,value)=>update(id,d,{type,value});
function withRoutes(id,rs){
 return rs.reduce((d,value,i)=>update(id,d,{type:'route',step:IDS[i],value}),emptyDraft(id));
}
function witnesses(id,d,keep,swap,close){
 return set(id,set(id,set(id,d,'keep',keep),'switch',swap),'close',close);
}

test('when thumb is released neither hole opens; held two inputs select exactly one hole',()=>{
 const oracle=[
  [false,false,false,false,'off'],[false,true,false,false,'off'],
  [true,false,false,true,'bocal'],[true,true,true,false,'body']
 ];
 for(const [octaveDown,gDown,bodyOpen,bocalOpen,route] of oracle){
  const o=experiment(octaveDown,gDown);
  assert.deepEqual(o,{octaveDown,gDown,bodyOpen,bocalOpen,route});
  assert.ok(Object.isFrozen(o));assert.equal(o.bodyOpen&&o.bocalOpen,false);
 }
 assert.equal(experiment(1,true),null);
 assert.equal(experiment(true,'true'),null);
});

test('prespecified written octave references do not determine the vent; opposite signed switches',()=>{
 for(const [id,q] of Object.entries(SIG)){
  const s=getStudy(id);
  assert.deepEqual(s.steps.map(t=>[t.octaveDown,t.gDown]),q.inputs);
  assert.deepEqual(s.steps.map(t=>experiment(t.octaveDown,t.gDown).route),q.routes);
  assert.deepEqual(s.octavePairs,[{lower:'G4',upper:'G5',semitones:12},{lower:'A4',upper:'A5',semitones:12}]);
  assert.ok(Object.isFrozen(s.steps[0]));
  assert.deepEqual(Object.keys(s.steps[0]).sort(),['gDown','id','octaveDown','written']);
  assert.ok(s.brief.includes('不推断实际发声'));
 }
 const g=getStudy('guide').steps;
 assert.equal(g[1].written,g[0].written);
 assert.notEqual(experiment(g[1].octaveDown,g[1].gDown).route,experiment(g[0].octaveDown,g[0].gDown).route);
 assert.equal(experiment(g[1].octaveDown,g[1].gDown).route,'body');
 assert.equal(experiment(g[3].octaveDown,g[3].gDown).route,'bocal');
});

test('draft display can honestly show a conflict or a fabricated transition never graded true',()=>{
 const id='guide',q=SIG[id];
 assert.ok(draftTrace(id,emptyDraft(id)).every(x=>x.route===null&&x.change==='unfilled'));
 const d=witnesses(id,withRoutes(id,['off','body','bocal','body','off']),'s3','s4','s5');
 assert.equal(draftTrace(id,d)[3].change,'switch');
 assert.equal(grade(id,d).switch,false);
 const x=update(id,d,{type:'route',step:'s4',value:'both'});
 assert.deepEqual(draftTrace(id,x).slice(3).map(r=>r.change),['conflict','conflict']);
 assert.equal(grade(id,x).routes.s4,false);
 const fixed=witnesses(id,withRoutes(id,q.routes),'s3','s4','s5');
 assert.equal(grade(id,fixed).passed,true);
 assert.equal(grade(id,set(id,fixed,'switch','s2')).switch,false);
 assert.equal(grade(id,set(id,fixed,'close','s1')).close,false);
});

test('all 2,048 route predictions and 250 chosen witness triples are checked as distinct axes',()=>{
 let routeCount=0,witnessCount=0,routePass=0,witnessPass=0;
 for(const [id,q] of Object.entries(SIG)){
  for(const r0 of ROUTES)for(const r1 of ROUTES)for(const r2 of ROUTES)for(const r3 of ROUTES)for(const r4 of ROUTES){
   const rs=[r0,r1,r2,r3,r4],d=witnesses(id,withRoutes(id,rs),q.keep[0],q.switch,q.close);
   const exact=rs.every((v,i)=>v===q.routes[i]),g=grade(id,d);
   assert.equal(g.complete,true);assert.equal(g.routeCorrect,exact);assert.equal(g.passed,exact);
   routeCount++;if(g.passed)routePass++;
  }
  const b=withRoutes(id,q.routes);
  for(const keep of IDS)for(const swap of IDS)for(const close of IDS){
   const g=grade(id,witnesses(id,b,keep,swap,close));
   const valid=q.keep.includes(keep)&&swap===q.switch&&close===q.close;
   assert.equal(g.passed,valid);witnessCount++;if(g.passed)witnessPass++;
  }
 }
 assert.deepEqual([routeCount,routePass,witnessCount,witnessPass],[2048,2,250,3]);
});

test('only immutable branded drafts accept explicit actions; the demo never changes them',()=>{
 const id='guide',d=emptyDraft(id);
 experiment(true,true);
 assert.equal(d.routes.s1,null);
 assert.equal(grade(id,d).complete,false);
 assert.equal(update(id,d,{type:'route',step:'bad',value:'body'}),null);
 assert.equal(update(id,d,{type:'route',step:'s1',value:'ghost'}),null);
 assert.equal(update(id,d,{type:'route',step:'s1',get value(){throw Error('read');}}),null);
 assert.equal(update('transfer',d,{type:'route',step:'s1',value:'body'}),null);
 assert.equal(draftTrace(id,{...d}),null);
 assert.equal(grade(id,{...d}),null);
 assert.equal(getStudy('__proto__'),null);
});
