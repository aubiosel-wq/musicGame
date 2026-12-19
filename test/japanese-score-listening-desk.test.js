import test from 'node:test';
import assert from 'node:assert/strict';
import {getStudy,emptyDraft,update,auditionPlan,recordAudition,grade} from '../src/japanese-score-listening-desk-model.js';

const ANSWERS={
 guide:{
  sources:{rScore:'r-wagaku',rAudio:'r-ndl-1925',eScore:'e-wagaku',eAudio:'e-geidai-sho'},
  seats:{line:'left',bed:'right'},witness:'w2',
  claims:{date:'release-not-origin',performance:'only-sho',scope:'local-role-not-tradition'},
 },
 transfer:{
  sources:{rScore:'r-geidai-kinko-tozan',rAudio:'r-ndl-1949',eScore:'e-geidai-1922',eAudio:'e-geidai-percussion'},
  seats:{line:'right',bed:'left'},witness:'w3',
  claims:{date:'manuscript-not-origin',performance:'three-percussion-only',scope:'local-role-not-tradition'},
 },
};
const MODES=['a-full','b-full','b-without-bed'],ids=Object.keys(ANSWERS);
const find=(a,id)=>a.find(x=>x.id===id);
const assign=(id,d,kind,map)=>Object.entries(map).reduce((p,[slot,value])=>update(id,p,{kind,slot,value}),d);
function filled(id){
 const a=ANSWERS[id];
 let d=assign(id,emptyDraft(id),'source',a.sources);
 d=assign(id,d,'seat',a.seats);
 d=assign(id,d,'claim',a.claims);
 return update(id,d,{kind:'witness',value:a.witness});
}
const proof=(id,d,scope)=>recordAudition(auditionPlan(id,d,scope),true);
const hear=(id,d)=>Object.fromEntries(MODES.map(scope=>[scope,proof(id,d,scope)]));
const audio=(id,d)=>MODES.map(scope=>auditionPlan(id,d,scope));
const span=e=>[e.midi,e.atMs,e.atMs+e.durationMs,e.gain,e.pan];
const cover=(e,a,b)=>e.atMs<=a&&e.atMs+e.durationMs>=b;
const overlap=(e,a,b)=>e.atMs<b&&e.atMs+e.durationMs>a;

test('currents pass only with all three separately scoped authored auditions, not authentic completion',()=>{
 for(const id of ids){
  const d=filled(id),start=grade(id,d),earned=hear(id,d);
  for(const key of ['sourcePass','seatingPass','witnessPass','datePass','performancePass','scopePass','complete'])
   assert.equal(start[key],true,`${id}/${key}`);
  assert.equal(start.heard,false); assert.equal(start.pass,false);
  for(const missing of MODES){
   const remaining={...earned};delete remaining[missing];
   const g=grade(id,d,remaining);
   assert.equal(g.auditions[missing],false);assert.equal(g.pass,false);
  }
  const end=grade(id,d,earned);
  assert.equal(end.heard,true); assert.equal(end.pass,true);
  assert.equal(end.authenticListeningVerified,false);
 }
});

test('source cards preserve eight distinct institutional items, not re-labelled recordings or images',()=>{
 const p=getStudy('guide'),s=p.sources;
 assert.equal(new Set(s.map(q=>q.id)).size,8);assert.equal(new Set(s.map(q=>q.href)).size,8);
 assert.deepEqual(s.map(q=>q.kind).sort(),Array(4).fill('notation').concat(Array(4).fill('performance')));
 assert.equal(find(s,'r-ndl-1925').href,'https://ndlsearch.ndl.go.jp/books/R100000039-I1313924');
 assert.equal(find(s,'r-ndl-1949').href,'https://ndlsearch.ndl.go.jp/books/R100000039-I2913325');
 assert.equal(find(s,'e-geidai-1922').href,'https://jmapps.ne.jp/geidailib/det.html?data_id=7811');
 assert.equal(find(s,'e-geidai-percussion').href,'https://koizumi.geidai.ac.jp/asia/jp/japan/knw07/002210.html');
 assert.match(find(s,'r-geidai-kinko-tozan').detail,/琴古流与都山流尺八/);
 assert.match(find(s,'e-wagaku').detail,/不认定所选模式/);
 assert.match(find(s,'r-ndl-1925').detail,/发行/);
 assert.match(find(s,'r-ndl-1949').detail,/星田一山（尺八）/);
 assert.match(find(s,'e-geidai-sho').detail,/第一段是另一作品/);
 assert.equal(p.external.length,3);
 for(const q of [...s,...p.external])assert.doesNotMatch(q.href,/\.(mp3|wav|ogg|svg|webp)(#|$)/i);
 assert.deepEqual(p.sources,getStudy('transfer').sources);
 assert.throws(()=>{p.sources[0].href='https://example.test/?replace=true';},TypeError);
 assert.throws(()=>{p.windows[0].endMs=20;},TypeError);
 assert.equal(getStudy('toString'),null);assert.equal(emptyDraft('unknown'),null);
});

test('authentic source swaps and documentary category mismatches fail independently with byte-equivalent plans',()=>{
 for(const id of ids){
  const d=filled(id),p=hear(id,d),base=audio(id,d),other=ANSWERS[id==='guide'?'transfer':'guide'];
  for(const [slot,value] of Object.entries(other.sources)){
   const falseIdentity=update(id,d,{kind:'source',slot,value}),review=grade(id,falseIdentity,p);
   assert.deepEqual(audio(id,falseIdentity),base);
   assert.equal(review.sourceChecks[slot],false);assert.equal(review.sourcePass,false);
   assert.ok(review.seatingPass&&review.witnessPass&&review.datePass&&review.performancePass&&review.scopePass&&review.heard);
   assert.equal(review.pass,false);
  }
  const formatError=update(id,d,{kind:'source',slot:'rScore',value:d.sources.rAudio});
  assert.equal(grade(id,formatError,p).sourceChecks.rScore,false);
  assert.deepEqual(audio(id,formatError),base);
 }
});

test('dates-as-origin, media-as-ensemble and synthetic-as-external each fail despite actual performances of both drafts',()=>{
 for(const id of ids){
  const d=filled(id),p=hear(id,d);
  for(const [slot,value] of [['date',id==='guide'?'origin-1925':'origin-1922'],
   ['performance','whole-kangen'],['scope','link-proves-listening']]){
   const next=update(id,d,{kind:'claim',slot,value}),g=grade(id,next,p);
   assert.deepEqual(audio(id,next),audio(id,d));
   for(const [key,claims] of [['date',g.datePass],['performance',g.performancePass],['scope',g.scopePass]])assert.equal(claims,key!==slot);
   assert.ok(g.sourcePass&&g.seatingPass&&g.witnessPass&&g.heard);
   assert.equal(g.pass,false);assert.equal(g.authenticListeningVerified,false);
  }
  const sameColour=update(id,d,{kind:'claim',slot:'scope',value:'pluck-proves-work'});
  assert.equal(grade(id,sameColour,p).scopePass,false);
 }
});

test('played material shares every pluck clock, gain, direction and pitch while only B adds actual parts',()=>{
 const expected={
  guide:[[64,180,520,.132,0],[69,820,1170,.132,0],[67,1580,1920,.132,0],[65,2260,2680,.132,0],[62,3100,3520,.132,0]],
  transfer:[[60,160,490,.132,0],[65,920,1265,.132,0],[63,1995,2260,.132,0],[67,2695,3010,.132,0],[62,3525,3835,.132,0]],
 };
 for(const id of ids){
  const [a,b,control]=audio(id,filled(id));
  assert.equal(a.durationMs,id==='guide'?3800:4200);
  assert.ok(a.events.every(e=>e.stem==='pluck'));
  assert.deepEqual(a.events.map(span),expected[id]);
  for(const p of [b,control]){
   assert.deepEqual(p.events.filter(e=>e.stem==='pluck'),a.events);assert.equal(p.durationMs,a.durationMs);
   assert.equal(new Set(p.events.map(e=>e.id)).size,p.events.length);
   assert.ok(p.events.every(e=>e.atMs>=0&&e.durationMs>0&&e.atMs+e.durationMs<p.durationMs));
  }
  assert.deepEqual(control.events,b.events.filter(e=>e.stem!=='bed'));
  assert.equal(b.events.filter(e=>e.stem==='bed').length,id==='guide'?6:9);
  assert.equal(b.events.filter(e=>e.stem==='line').length,id==='guide'?4:5);
  assert.ok(b.events.every(e=>e.stem==='pluck'||e.pan===(e.stem==='line'?(id==='guide'?-.56:.56):(id==='guide'?.56:-.56))));
  assert.throws(()=>{b.events[0].durationMs=8;},TypeError);
 }
});

test('guide quiet A and held-out same actual pluck have contrasting correct evidence, not a count or colour shortcut',()=>{
 const g=filled('guide'),x=filled('transfer'),[ga,gb,gc]=audio('guide',g),[xa,xb,xc]=audio('transfer',x);
 assert.ok(!ga.events.some(e=>overlap(e,1950,2070)));
 assert.deepEqual(gb.events.filter(e=>cover(e,1950,2070)).map(e=>e.midi).sort((a,b)=>a-b),[62,67,72,74]);
 assert.deepEqual(gc.events.filter(e=>cover(e,1950,2070)).map(e=>e.midi),[72]);
 assert.deepEqual(xa.events.filter(e=>cover(e,2050,2190)).map(span),[[63,1995,2260,.132,0]]);
 assert.deepEqual(xb.events.filter(e=>cover(e,2050,2190)).map(e=>e.midi).sort((a,b)=>a-b),[62,63,65,69,72]);
 assert.deepEqual(xc.events.filter(e=>cover(e,2050,2190)).map(e=>e.midi).sort((a,b)=>a-b),[63,69]);
 for(const [id,d] of [['guide',g],['transfer',x]]){
  const p=hear(id,d);
  for(const value of ['w1','w2','w3',null]){
   const next=update(id,d,{kind:'witness',value}), verdict=grade(id,next,p);
   assert.equal(verdict.witnessPass,value===ANSWERS[id].witness);
   assert.equal(verdict.pass,value===ANSWERS[id].witness);
   assert.equal(verdict.heard,true);
  }
 }
});

test('moving only one authored stem changes its pan, leaves clock/pitch/source and A unchanged, and revokes B even after undo',()=>{
 for(const id of ids){
  const d=filled(id),orig=audio(id,d),p=hear(id,d),other=d.seats.bed;
  const swap=update(id,d,{kind:'seat',slot:'line',value:other}), moved=audio(id,swap);
  assert.equal(grade(id,swap,p).seatingPass,false);
  assert.equal(grade(id,swap,p).auditions['a-full'],true);
  for(const scope of MODES.slice(1))assert.equal(grade(id,swap,p).auditions[scope],false);
  assert.deepEqual(moved[0],orig[0]);assert.deepEqual(swap.sources,d.sources);
  const stripPan=e=>Object.fromEntries(Object.entries(e).filter(([k])=>k!=='pan'));
  for(const i of [1,2]){
   assert.deepEqual(moved[i].events.map(stripPan),orig[i].events.map(stripPan));
   assert.deepEqual(moved[i].events.filter(e=>e.stem!=='line'),orig[i].events.filter(e=>e.stem!=='line'));
   assert.ok(moved[i].events.filter(e=>e.stem==='line').every(e=>e.pan===-orig[i].events.find(q=>q.id===e.id).pan));
  }
  const undo=update(id,swap,{kind:'seat',slot:'line',value:d.seats.line});
  assert.deepEqual(audio(id,undo),orig);
  const undone=grade(id,undo,p);
  assert.equal(undone.seatingPass,true);assert.equal(undone.heard,false);assert.equal(undone.pass,false);
  const fresh=hear(id,undo);
  assert.equal(grade(id,undo,{...fresh,'a-full':p['a-full']}).pass,true);
 }
});

test('wrong physical placement cannot be rescued by genuine audio or exact time window',()=>{
 for(const id of ids){
  const d=filled(id),bad=update(id,d,{kind:'seat',slot:'bed',value:d.seats.line}),p=hear(id,bad);
  const verdict=grade(id,bad,p);
  assert.equal(verdict.witnessPass,true);assert.equal(verdict.heard,true);
  assert.equal(verdict.seatChecks.bed,false);assert.equal(verdict.pass,false);
  assert.ok(auditionPlan(id,bad,'b-full').events.filter(e=>e.stem==='bed')
   .every(e=>e.pan===find(getStudy(id).seats,d.seats.line).pan));
 }
});

test('no early stop, forged item, wrong scope, case, or fresh-draft receipt admission',()=>{
 const d=filled('guide'),x=filled('transfer'),p=hear('guide',d),other=filled('guide');
 assert.equal(recordAudition(auditionPlan('guide',d),false),null);
 assert.equal(recordAudition({...auditionPlan('guide',d)},true),null);
 assert.equal(recordAudition(getStudy('guide').external[0],true),null);
 assert.deepEqual(grade('guide',other,p).auditions,{'a-full':false,'b-full':false,'b-without-bed':false});
 assert.equal(grade('transfer',x,p).heard,false);
 assert.equal(grade('guide',d,{'a-full':p['b-full'],'b-full':p['a-full'],'b-without-bed':{}}).heard,false);
 assert.equal(grade('guide',d,{...p,'b-full':structuredClone(p['b-full'])}).auditions['b-full'],false);
 assert.equal(auditionPlan('guide',d,'external'),null);
 assert.equal(auditionPlan('guide',{...d},'a-full'),null);
 assert.equal(grade('guide',{...d},p),null);
 assert.equal(grade('guide',x,p),null);
});

test('partial or rejected edits never create a completed worksheet or an audible witness from blank',()=>{
 const d=emptyDraft('guide'),g=grade('guide',d,hear('guide',d));
 assert.equal(d.witness,null);assert.equal(g.complete,false);assert.equal(g.witnessPass,false);assert.equal(g.pass,false);
 assert.equal(g.heard,true); // full audio alone is real, not a completed worksheet
 assert.equal(update('guide',d,{kind:'source',slot:'rScore',value:'not-a-card'}),d);
 assert.equal(update('guide',d,{kind:'claim',slot:'scope',value:'malformed'}),d);
 assert.equal(update('guide',d,{kind:'seat',slot:'bed',value:'__proto__'}),d);
 assert.equal(update('guide',d,{kind:'__proto__',slot:'bed',value:'left'}),d);
 assert.equal(update('guide',d,{kind:'witness',value:'e-geidai-sho'}),d);
 assert.equal(update('transfer',d,{kind:'witness',value:'w2'}),null);
 for(const scope of MODES)assert.ok(auditionPlan('guide',d,scope).events.every(e=>e.pan===0));
});
