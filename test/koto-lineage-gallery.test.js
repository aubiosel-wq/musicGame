import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,getStudy,grade,recordAudition,update} from '../src/koto-lineage-gallery-model.js';

const fields=['item','zone','workCredit','kotoCredit','partnerCredit','editorCredit','instrument','publication','coverage'];
const specs={
 guide:{
  a:['g-1319027','record','miyagi-composer','miyagi','yoshida','none','shakuhachi','1930-12','side-one'],
  b:['g-1333952','record','miyagi-composer','miyagi','chemet','chemet','violin','1932','side-two'],
  claim:{workDate:'1929',origin:'credited-composer',session:'not-established',scope:'catalogued-items-only'},
 },
 transfer:{
  a:['t-000000543481','score','yatsuhashi-tune','none','none','wakahara','none','1913','one-edition'],
  b:['t-024395963','record','yatsuhashi-catalogue-composer','miyagi','none','none','none','19--','one-disc'],
  claim:{workDate:'unknown',origin:'attributed-unresolved',session:'not-established',scope:'catalogued-items-only'},
 },
};
const edit=(id,draft,board,kind,value)=>update(id,draft,{board,kind,value});
function build(id,{swap=false,reverse=false}={}){
 const spec=specs[id],assign=[['a',spec[swap?'b':'a']],['b',spec[swap?'a':'b']]];
 let draft=emptyDraft(id);
 if(reverse)assign.reverse();
 for(const [board,row] of assign){
  let cells=fields.map((kind,i)=>[kind,row[i]]);
  if(reverse)cells.reverse();
  for(const [kind,value] of cells)draft=edit(id,draft,board,kind,value);
 }
 const claims=Object.entries(spec.claim);
 if(reverse)claims.reverse();
 for(const [kind,value] of claims)draft=edit(id,draft,null,kind,value);
 return draft;
}
const plays=(id,d)=>Object.fromEntries(['a','b'].map(b=>[b,recordAudition(auditionPlan(id,d,b),true)]));
const coordinates=list=>list.map(({midi,atMs,durationMs})=>[midi,atMs,durationMs]);

test('lossless official item identifiers and citations separate phase/year, archive IDs and recording date',()=>{
 const [a,b]=getStudy('guide').items,[c,d]=getStudy('transfer').items;
 assert.deepEqual([a,b,c,d].map(i=>[i.archiveId,i.pid,i.bibId,i.accession,i.publication,i.digitizedAt,i.sessionDate]),[
  ['1319027','1319027',null,'13106','1930-12','2009-02-28',null],
  ['1333952','1333952',null,'13220','1932','2009-02-28',null],
  ['000000543481','922199','000000543481','特115-916','1913','2009-03-31',null],
  ['024395963',null,'024395963','NK-3007','19--',null,null],
 ]);
 assert.deepEqual([a.href,b.href,c.href,d.href],[
  'https://ndlsearch.ndl.go.jp/books/R100000039-I1319027','https://ndlsearch.ndl.go.jp/books/R100000039-I1333952',
  'https://ndlsearch.ndl.go.jp/books/R100000002-I000000543481','https://ndlsearch.ndl.go.jp/books/R100000002-I024395963',
 ]);
 assert.match(c.detail,/若原孤山「訳」/);assert.match(d.detail,/\[19--\]/);
 assert.equal(getStudy('guide').historicalMatchAssessed,false);
});

test('guide real twin pitches/durations and lower roles remain exact when selected shakuhachi replaces violin',()=>{
 const draft=build('guide'),[a,b]=['a','b'].map(bench=>auditionPlan('guide',draft,bench));
 const lower=[[48,0,240],[55,320,200],[52,640,250],[57,960,210]],upper=[[72,160,260],[74,480,250],[69,800,260],[71,1120,220]];
 const line=(p,name)=>p.events.filter(e=>e.part===name);
 assert.equal(a.kind,'synthetic');assert.equal(b.kind,'synthetic');assert.equal(a.durationMs,1500);assert.equal(b.durationMs,1500);
 assert.deepEqual(line(a,'lower'),line(b,'lower'));
 assert.deepEqual(coordinates(line(a,'lower')),lower);
 assert.ok(line(a,'lower').every(e=>e.voice==='koto'&&e.actor==='miyagi'&&e.section===null));
 assert.deepEqual(coordinates(line(a,'upper')),upper);assert.deepEqual(coordinates(line(b,'upper')),upper);
 assert.ok(line(a,'upper').every(e=>e.voice==='shakuhachi'&&e.actor==='yoshida'));
 assert.ok(line(b,'upper').every(e=>e.voice==='violin'&&e.actor==='chemet'));
 const changed=edit('guide',draft,'a','instrument','violin'),updated=auditionPlan('guide',changed,'a');
 assert.deepEqual(line(a,'lower'),line(updated,'lower'));assert.deepEqual(coordinates(line(updated,'upper')),upper);
 assert.ok(line(updated,'upper').every(e=>e.voice==='violin'&&e.actor==='yoshida'));
 assert.equal(grade('guide',changed,plays('guide',changed)).boards[0].rolesPass,false);
});

test('transfer score and performer exhibit use same six authored cue coordinates but do not conflate a print credit with a player',()=>{
 const d=build('transfer'),score=auditionPlan('transfer',d,'a'),record=auditionPlan('transfer',d,'b');
 assert.equal(score.durationMs,1960);assert.equal(record.durationMs,1960);
 const signed=[55,60,58,65,62,67].map((m,i)=>[m,320*i,142]);
 assert.deepEqual(coordinates(score.events),signed);assert.deepEqual(coordinates(record.events),signed);
 assert.deepEqual(score.events.map(e=>[e.id,e.part,e.section]),signed.map((_,i)=>['section-'+(i+1),'section',i+1]));
 assert.equal(score.exhibit.editorCredit,'wakahara');assert.equal(score.exhibit.kotoCredit,'none');
 assert.ok(score.events.every(e=>e.voice==='score'&&e.actor===null));
 assert.ok(record.events.every(e=>e.voice==='koto'&&e.actor==='miyagi'));
 assert.equal(record.exhibit.editorCredit,'none');assert.equal(record.exhibit.kotoCredit,'miyagi');
});

test('either physical order, field order and audition order may complete the two distinct documentary exhibits',()=>{
 for(const id of ['guide','transfer'])for(const swap of [false,true])for(const reverse of [false,true]){
  const d=build(id,{swap,reverse}),infos=grade(id,d);
  assert.equal(infos.complete,true);assert.equal(infos.pass,false);
  const p=Object.fromEntries((reverse?['b','a']:['a','b']).map(b=>[b,recordAudition(auditionPlan(id,d,b),true)]));
  assert.equal(grade(id,d,p).pass,true);
 }
});

test('a plausible correct synthetic surface and complete pair do not rescue two swapped exact archive IDs',()=>{
 for(const id of ['guide','transfer']){
  const d=build(id),a=d.boards[0].item,b=d.boards[1].item;
  const wrong=edit(id,edit(id,d,'a','item',b),'b','item',a);
  for(const r of ['a','b'])assert.deepEqual(auditionPlan(id,wrong,r).events,auditionPlan(id,d,r).events);
  const g=grade(id,wrong,plays(id,wrong));
  assert.equal(g.pairPass,true);assert.equal(g.claimPass,true);assert.equal(g.heardPass,true);assert.equal(g.pass,false);
  for(const row of g.boards){
   assert.equal(row.itemPass,false);
   assert.equal(row.rolesPass,true);assert.equal(row.zonePass,true);
   assert.equal(row.publicationPass,true);assert.equal(row.coveragePass,true);
  }
  const duplicate=edit(id,d,'b','item',a);
  assert.equal(grade(id,duplicate,plays(id,duplicate)).pairPass,false);
 }
});

test('an arranger is not a composer or the uncredited player; documentary edits do not invent a different note source',()=>{
 const guide=build('guide'),wrong=edit('guide',guide,'b','editorCredit','none');
 assert.deepEqual(auditionPlan('guide',guide,'b').events,auditionPlan('guide',wrong,'b').events);
 assert.equal(grade('guide',wrong,plays('guide',wrong)).boards[1].rolesPass,false);
 const author=edit('guide',guide,'b','workCredit','chemet-composer');
 assert.equal(grade('guide',author,plays('guide',author)).boards[1].rolesPass,false);
 const transfer=build('transfer'),phony=edit('transfer',transfer,'a','kotoCredit','wakahara');
 assert.deepEqual(auditionPlan('transfer',phony,'a').events,auditionPlan('transfer',transfer,'a').events);
 assert.equal(grade('transfer',phony,plays('transfer',phony)).boards[0].rolesPass,false);
 const misplaced=edit('transfer',transfer,'a','zone','record');
 assert.equal(grade('transfer',misplaced,plays('transfer',misplaced)).boards[0].zonePass,false);
 assert.equal(auditionPlan('transfer',misplaced,'a').events.length,0);
});

test('publication chronology and scope are independent of the correct player texture and origins may remain unknown',()=>{
 for(const [id,board,year] of [['guide','a','1929'],['guide','b','2009'],['transfer','a','2009'],['transfer','b','1913']]){
  const d=build(id),b=edit(id,d,board,'publication',year);
  assert.deepEqual(auditionPlan(id,b,board).events,auditionPlan(id,d,board).events);
  const report=grade(id,b,plays(id,b)).boards.find(r=>r.id===board);
  assert.equal(report.rolesPass,true);assert.equal(report.itemPass,true);assert.equal(report.publicationPass,false);
 }
 for(const id of ['guide','transfer']){
  const d=build(id),scope=edit(id,d,'a','coverage','whole-work');
  assert.equal(grade(id,scope,plays(id,scope)).boards[0].coveragePass,false);
  for(const [field,value] of [['session','publication-is-session'],['scope','all-traditions'],
   ['origin',id==='guide'?'proved-first-author':'debunked-attribution'],['workDate',id==='guide'?'1930-12':'1913']]){
   const bad=edit(id,d,null,field,value),g=grade(id,bad,plays(id,d));
   assert.equal(g.claims[field],false);assert.equal(g.claimPass,false);assert.equal(g.heardPass,true);assert.equal(g.pass,false);
  }
 }
});

test('current complete native proof interface is bound per bench/ticket and cannot survive an edit/undo to an item',()=>{
 const d=build('guide'),proof=plays('guide',d),a=auditionPlan('guide',d,'a');
 assert.equal(recordAudition(a,false),null);assert.equal(recordAudition(a,'true'),null);
 assert.equal(recordAudition(structuredClone(a),true),null);
 assert.equal(recordAudition(auditionPlan('guide',emptyDraft('guide'),'a'),true),null);
 assert.equal(grade('guide',d,{a:proof.b,b:proof.a}).heardPass,false);
 assert.equal(grade('guide',d,plays('transfer',build('transfer'))).heardPass,false);
 const changed=edit('guide',d,'a','item','g-1333952'),back=edit('guide',changed,'a','item','g-1319027');
 assert.deepEqual(back,d);assert.deepEqual(auditionPlan('guide',back,'a').events,a.events);
 const later=grade('guide',back,{...proof,a:recordAudition(a,true)});
 assert.equal(later.boards[0].heard,false);assert.equal(later.boards[1].heard,true);assert.equal(later.pass,false);
 assert.equal(grade('guide',back,plays('guide',back)).pass,true);
 assert.equal(grade('guide',build('guide'),proof).heardPass,false);
});

test('unknown fields cannot manufacture archives, and immutable snapshots never share event/source writable data',()=>{
 const d=emptyDraft('transfer'),wrong=edit('transfer',d,'a','item','unrelated');
 assert.deepEqual(wrong,d);
 assert.deepEqual(edit('transfer',d,'a','publication','1900'),d);
 assert.deepEqual(edit('transfer',d,'a','session','not-established'),d);
 const g=getStudy('transfer');g.items[0].archiveId='fake';g.choices.publication[0].id='other';
 assert.equal(getStudy('transfer').items[0].archiveId,'000000543481');
 const signed=auditionPlan('transfer',build('transfer'),'a');
 assert.ok(Object.isFrozen(signed)&&Object.isFrozen(signed.events)&&Object.isFrozen(signed.events[0])&&Object.isFrozen(signed.exhibit));
 assert.equal(grade('elsewhere',d),null);assert.equal(auditionPlan('transfer',d,'c'),null);
});
