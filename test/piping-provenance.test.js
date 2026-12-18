import test from 'node:test';
import assert from 'node:assert/strict';
import {TRADITION,CASES,ITEMS,PLACES,SOURCES,blankDispatch,routeCard,attachEvidence,checkDispatch} from '../src/piping-provenance-model.js';
import {provenanceProject,provenanceBayPoint,provenanceCratePoint} from '../src/piping-provenance-scene.js';
const map=(c)=>Object.fromEntries(c.items.map(id=>[id,{venue:ITEMS[id].venue,source:ITEMS[id].source,field:ITEMS[id].field}]));
test('four individually attributed performances in the named ITMA uilleann piping cases preserve original source dates and rights boundaries',()=>{
 assert.equal(TRADITION.name,'Uilleann piping');assert.match(TRADITION.background,/ich\.unesco\.org/);
 for(const [id,str] of [['browne','Munster buttermilk'],['hannan','Gorman’s reel'],['moran','The green linnet'],['keane','Fáinne Geal an Lae']]){
  const a=ITEMS[id];assert.ok(a.title.includes(str));assert.ok(a.credit.includes('uilleann pipes'));assert.match(a.access,/itma\.ie/);
  assert.match(a.rights,id==='keane'?/没有提供通用/:/In Copyright/);
 }
 assert.match(ITEMS.browne.actual,/1995 年 6 月 20 日/);
 assert.match(ITEMS.hannan.actual,/2006 年 11 月 18 日.*Market Place Theatre/);
 assert.match(ITEMS.moran.actual,/2011 年 7 月 8 日.*Community Hall/);
 assert.match(ITEMS.keane.actual,/2018 年 6 月 20 日.*2020 年/);
 assert.match(ITEMS.browne.catalogue,/19593$/);assert.match(ITEMS.hannan.catalogue,/19754$/);assert.match(ITEMS.moran.catalogue,/21310$/);
});
test('independent held-out materials and rooms cannot be inherited from the guide',()=>{
 const g=CASES.guide,t=CASES.transfer;
 assert.notDeepEqual(g.items,t.items);assert.ok(t.items.every(id=>!g.items.includes(id)));
 assert.ok(t.bays.every(id=>!g.bays.includes(id)));
 assert.equal(checkDispatch(t,map(g),new Set(g.sources)).score,0);
});
test('placing both items correctly is not sufficient when a named primary evidence card is missing or unread',()=>{
 for(const c of Object.values(CASES)){
  const working=map(c),first=checkDispatch(c,working,new Set());
  assert.ok(first.rows.every(r=>r.venue&&r.field&&!r.source));assert.equal(first.score,4);
  const wrong={...working,[c.items[0]]:{...working[c.items[0]],source:'tradition-source'}};
  const second=checkDispatch(c,wrong,new Set(c.sources));assert.equal(second.score,5);
  assert.equal(checkDispatch(c,working,new Set(c.sources)).pass,true);
 }
});
test('a later website release and a genre label do not support the original place or event',()=>{
 const t=CASES.transfer,a=map(t);
 a.keane.venue='release';a.keane.field='published-2020';a.moran.field='genre-name';
 const r=checkDispatch(t,a,new Set(t.sources));
 assert.equal(r.score,3);assert.equal(r.pass,false);assert.equal(r.rows[0].source,true);
 assert.match(SOURCES['keane-source'].what,/2018.*2020/);assert.match(PLACES.release.title,/发布/);
});
test('routing and attachment only mutate named active cards and in-scope candidates',()=>{
 const t=CASES.transfer,a=blankDispatch(t);
 assert.equal(routeCard(t,a,'browne','poetry'),a);assert.equal(routeCard(t,a,'keane','studio'),a);
 assert.equal(attachEvidence(t,a,'keane','source','browne-source'),a);
 const b=routeCard(t,a,'keane','poetry');assert.equal(b.keane.venue,'poetry');assert.equal(a.keane.venue,'');
 const c=attachEvidence(t,b,'keane','source','keane-source');assert.equal(c.keane.source,'keane-source');assert.equal(b.keane.source,'');
});
test('rehearsal crates and destination docks are independently reachable in projected desktop and touch layouts',()=>{
 for(const [w,h] of [[850,435],[294,200]]){
  const p=provenanceProject(w,h);
  const targets=[0,1].map(i=>provenanceCratePoint(p,i)).concat([0,1,2].map(i=>provenanceBayPoint(p,i)));
  assert.ok(targets.every(([x,y,z])=>x>0&&x<w&&y>0&&y<h&&z>0));
  for(let i=0;i<targets.length;i++)for(let j=i+1;j<targets.length;j++)assert.ok(Math.hypot(targets[i][0]-targets[j][0],targets[i][1]-targets[j][1])>25);
 }
});
