import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,grade,auditionPlan,mechanismPlan} from '../src/brass-trajectory-bridge-model.js';

const signs=['guide','transfer'],ids=['A','B','C'];
const orders=['GSR','GRS','SGR','SRG','RGS','RSG'];
const marks=[200,620,710,800,890,980,1550];
const q=(atMs,hz,curve='set')=>({atMs,hz,curve});
const e=(i,a,b,points)=>({id:'tone-'+i,atMs:a,endMs:b,durationMs:b-a,
 wave:'triangle',gain:.135,attackMs:18,releaseMs:35,points});
const pack=(k,markerMs=k==='G'?800:980)=>({
 held:k==='G'?'partial':'valves',changed:k==='G'?'tube':'partial',
 sound:k==='G'?'intermediate':k==='S'?'step':'restart',markerMs});
function set(id,o,d,card,values){
 return Object.entries(values).reduce((old,[type,value])=>{
  const n=update(id,o,old,{type,card,value});assert.ok(n);return n;
 },d);
}
const signed=(id,o)=>ids.reduce((d,card,i)=>set(id,o,d,card,pack(orders[o][i])),emptyDraft(id,o));
const bits=g=>[g.complete,g.held,g.changed,g.sound,g.placement,g.passed];

test('opaque card public descriptors do not encode the mechanism or compare result',()=>{
 for(const id of signs){
  const baseline=getStudy(id);
  assert.deepEqual(baseline.markerOptions.map(x=>x.id),marks);
  assert.deepEqual(baseline.clock,{startMs:200,moveMs:620,seamMs:980,endMs:1550});
  assert.deepEqual(baseline.cards.map(x=>x.id),ids);
  assert.deepEqual([baseline.startHz,baseline.endHz],id==='guide'?[300,450]:[450,300]);
  assert.equal(baseline.durationMs,1840);assert.ok(Object.isFrozen(baseline.options.sound[0]));
  for(const o of orders.keys())assert.deepEqual(getStudy(id,o),{...baseline,order:o});
  assert.equal(getStudy(id,'0'),null);assert.equal(getStudy(id,6),null);
 }
 assert.equal(getStudy('constructor'),null);assert.equal(emptyDraft('guide',-1),null);
});

test('36 true anonymous plans, identical seam and end limits; phase and envelope genuinely differ',()=>{
 const seen=ids.map(()=>({G:0,S:0,R:0}));
 for(const id of signs)for(const [o,word] of orders.entries()){
  const [a,b]=id==='guide'?[300,450]:[450,300];
  for(const [i,card] of ids.entries()){
   const k=word[i],p=auditionPlan(id,o,card);
   seen[i][k]++;
   assert.deepEqual(Object.keys(p),['id','order','card','durationMs','events']);
   assert.equal(p.durationMs,1840);assert.equal(p.events[0].atMs,200);
   assert.equal(p.events.at(-1).endMs,1550);
   const expected=k==='G'?[e(0,200,1550,[q(200,a),q(620,a),q(980,b,'exponential'),q(1550,b)])]:
    k==='S'?[e(0,200,1550,[q(200,a),q(980,b),q(1550,b)])]:
     [e(0,200,980,[q(200,a),q(980,a)]),e(1,980,1550,[q(980,b),q(1550,b)])];
   assert.deepEqual(p.events,expected);
   assert.ok(Object.isFrozen(p.events[0].points[0]));
   assert.ok(p.events.every(t=>t.atMs*48===Math.round(t.atMs*48)&&t.endMs*48===Math.round(t.endMs*48)));
  }
  const g=mechanismPlan(id,o,ids[word.indexOf('G')]),s=mechanismPlan(id,o,ids[word.indexOf('S')]),
   r=mechanismPlan(id,o,ids[word.indexOf('R')]);
  assert.equal(g.tube.curve,'continuous');assert.equal(g.partial.curve,'steady');
  assert.deepEqual([g.tube.fromLevel,g.tube.toLevel],a<b?[2,1]:[1,2]);
  assert.equal(s.tube.curve,'steady');assert.equal(s.partial.curve,'discrete');
  assert.deepEqual([s.partial.fromLevel,s.partial.toLevel],a<b?[1,2]:[2,1]);
  assert.deepEqual(s.tube,r.tube);assert.deepEqual(s.partial,r.partial);
 }
 assert.deepEqual(seen,ids.map(()=>({G:4,S:4,R:4})));
});

test('all 3024 input rows independently check mechanism, sound and actual witness position',()=>{
 for(const id of signs)for(const [o,word] of orders.entries())for(const [i,card] of ids.entries()){
  const k=word[i],p=pack(k),good=signed(id,o);
  let n=0;
  for(const held of ['partial','valves'])for(const changed of ['tube','partial'])
   for(const sound of ['intermediate','step','restart'])for(const markerMs of marks){
    const g=grade(id,o,set(id,o,good,card,{held,changed,sound,markerMs}));
    const a=held===p.held,b=changed===p.changed,c=sound===p.sound;
    const m=k==='G'?[710,800,890].includes(markerMs):markerMs===980;
    assert.deepEqual(bits(g.rows[card]),[true,a,b,c,m,a&&b&&c&&m]);
    assert.deepEqual(bits(g),bits(g.rows[card]));if(g.passed)n++;
   }
  assert.equal(n,k==='G'?3:1);
 }
 const d=signed('guide',0),a=update('guide',0,d,{type:'sound',card:'B',value:'restart'});
 assert.deepEqual(bits(grade('guide',0,a).rows.B),[true,true,true,false,true,false]);
 assert.equal(a.rows.B.markerMs,d.rows.B.markerMs);
});

test('isolated ephemeral draft cannot carry forward order, case or arbitrary marker',()=>{
 const d=emptyDraft('guide',2);
 assert.equal(grade('guide',2,d).complete,false);
 assert.equal(grade('guide',2,{...d}),null);assert.equal(grade('guide',0,d),null);
 assert.equal(grade('transfer',2,d),null);assert.equal(auditionPlan('guide',1,'slide'),null);
 assert.equal(mechanismPlan('guide',99,'A'),null);
 const same=update('guide',2,d,{type:'sound',card:'A',value:null});assert.equal(same,d);
 assert.ok(Object.isFrozen(d.rows.A));
 for(const a of [null,{type:'markerMs',card:'B',value:'980'},{type:'markerMs',card:'B',value:981},
  {type:'markerMs',card:'B',value:Infinity},{type:'sound',card:'a',value:'step'},
  {type:'pitch',card:'A',value:300},{type:'held',card:'A',value:'open'},
  {type:'held',card:'B',value:'partial',approved:true}])
  assert.equal(update('guide',2,d,a),null);
 const partial=update('guide',2,d,{type:'held',card:'A',value:'valves'});
 assert.equal(partial.rows.B,d.rows.B);assert.equal(grade('guide',2,partial).rows.A.complete,false);
});
