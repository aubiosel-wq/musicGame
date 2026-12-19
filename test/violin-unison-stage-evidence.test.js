import test from 'node:test';
import assert from 'node:assert/strict';
import {auditionPlan,emptyDraft,grade,update} from '../src/violin-unison-handoff-model.js';
import {deriveViolinUnisonStageEvidence as show,UNISON_ATTACK_PULSE_MS} from '../src/violin-unison-stage-evidence.js';

const players=['p1','p2','p3','p4'];
const guide=auditionPlan('guide','fixed'),transfer=auditionPlan('transfer','fixed'),seam=2080,otherSeam=1380;
const signed=rows=>rows.map(row=>[row.player,row.state,row.eventId]);
const list=rows=>rows.map(row=>row.state);
const idle=()=>players.map(p=>[p,'idle',null]);
function planGuide(carrier='p2',fresh={p1:8,p2:8,p3:8,p4:8}){
 let draft=emptyDraft('guide');
 for(const [i,p] of players.entries()){
  const mark=(kind,value)=>{draft=update('guide',draft,{kind,player:p,value});};
  mark('split',i<2?'low':'high');
  if(p===carrier)mark('entry','carry');
  else{mark('entry','fresh');mark('onset',fresh[p]);}
 }
 draft=update('guide',draft,{kind:'cue',value:6});
 return {draft,events:auditionPlan('guide','draft',draft).events};
}

test('closed start/open end match real playing intervals; no entering or held state is leaked early',()=>{
 assert.equal(UNISON_ATTACK_PULSE_MS,105);
 assert.deepEqual(signed(show(guide.events,-0.001,seam)),idle());
 assert.deepEqual(list(show(guide.events,0,seam)),['attack','attack','attack','attack']);
 assert.deepEqual(list(show(guide.events,104.999,seam)),['attack','attack','attack','attack']);
 assert.deepEqual(list(show(guide.events,105,seam)),['sustain','sustain','sustain','sustain']);
 assert.deepEqual(list(show(guide.events,3*260,seam)),['sustain','sustain','idle','idle']);
 assert.deepEqual(list(show(guide.events,4*260,seam)),['idle','idle','attack','attack']);
 const before=show(guide.events,seam-.001,seam);
 assert.deepEqual(signed(before),[
  ['p1','sustain','pre-low-2-p1'],['p2','sustain','pre-low-2-p2'],['p3','idle',null],['p4','idle',null],
 ]);
 assert.ok(before.every(r=>!r.heldAcross));
});

test('guide shows only original continuous p2 plus three genuinely new seam starts and a timed pulse',()=>{
 const at=show(guide.events,seam,seam);
 assert.deepEqual(signed(at),[
  ['p1','attack','unis-p1'],['p2','held','pre-low-2-p2'],['p3','attack','unis-p3'],['p4','attack','unis-p4'],
 ]);
 assert.deepEqual(at.map(r=>[r.active,r.attack,r.heldAcross]),[
  [true,true,false],[true,false,true],[true,true,false],[true,true,false],
 ]);
 assert.deepEqual(list(show(guide.events,seam+105,seam)),['sustain','held','sustain','sustain']);
 assert.deepEqual(list(show(guide.events,3120-.001,seam)),['sustain','held','sustain','sustain']);
 assert.deepEqual(signed(show(guide.events,3120,seam)),players.map(p=>[p,'attack','tail-1-'+p]));
 assert.deepEqual(signed(show(guide.events,3640,seam)),idle());
});

test('independent transfer follows changed fixed p3 carrier and 1380-ms seam instead of applying guide keys',()=>{
 assert.deepEqual(list(show(transfer.events,otherSeam-.01,otherSeam)),['idle','idle','sustain','sustain']);
 assert.deepEqual(signed(show(transfer.events,otherSeam,otherSeam)),[
  ['p1','attack','unis-p1'],['p2','attack','unis-p2'],['p3','held','pre-high-2-p3'],['p4','attack','unis-p4'],
 ]);
 assert.deepEqual(list(show(transfer.events,2300,otherSeam)),['attack','attack','attack','attack']);
 assert.deepEqual(signed(show(transfer.events,2760,otherSeam)),idle());
});

test('wrong-player carry is shown truthfully despite identical aggregate pitches/times; all-restarts show four',()=>{
 const correct=planGuide(),wrong=planGuide('p1'),allFresh=planGuide(null);
 assert.equal(grade('guide',correct.draft).pass,true);
 assert.equal(grade('guide',wrong.draft).pass,false);
 const aggregate=events=>events.map(e=>[e.atMs,e.durationMs,e.midi].join('/')).sort();
 assert.deepEqual(aggregate(correct.events),aggregate(wrong.events));
 assert.deepEqual(list(show(wrong.events,seam,seam)),['held','attack','attack','attack']);
 assert.deepEqual(list(show(allFresh.events,seam,seam)),['attack','attack','attack','attack']);
});

test('early, late and omitted attacks light only their real authored audio, never the expected seam',()=>{
 const d=planGuide('p2',{p1:7,p3:9,p4:null});
 assert.equal(grade('guide',d.draft).pass,false);
 assert.deepEqual(list(show(d.events,1820,seam)),['attack','sustain','idle','idle']);
 assert.deepEqual(signed(show(d.events,seam,seam)),[
  ['p1','sustain','unis-p1'],['p2','held','pre-low-2-p2'],['p3','idle',null],['p4','idle',null],
 ]);
 assert.deepEqual(list(show(d.events,2340-.001,seam)),['sustain','held','idle','idle']);
 assert.deepEqual(list(show(d.events,2340,seam)),['sustain','held','attack','idle']);
 assert.deepEqual(list(show(d.events,3120,seam)),['attack','attack','attack','attack']);
});

test('solo and desk data do not fabricate lamps for other seats; muted or no elapsed timestamp is idle',()=>{
 const solo=guide.events.filter(e=>e.player==='p2'),desk=guide.events.filter(e=>e.desk===2);
 assert.deepEqual(list(show(solo,seam,seam)),['idle','held','idle','idle']);
 assert.deepEqual(list(show(desk,seam,seam)),['idle','idle','attack','attack']);
 for(const clock of [null,undefined,NaN,Infinity,-1,'2080'])assert.deepEqual(signed(show(guide.events,clock,seam)),idle());
 assert.deepEqual(signed(show([],seam,seam)),idle());
 assert.deepEqual(signed(show(null,seam,seam)),idle());
});

test('cue or malformed events, ambiguous same-chair crossings and impossible flags cannot assert a hold',()=>{
 const source=guide.events.find(e=>e.id==='pre-low-2-p2'),actual=guide.events.find(e=>e.id==='unis-p1');
 const bad=[
  {...source,phase:'cue',id:'cosmetic-cue'},{...source,voice:'cue'},{...source,durationMs:-1},
  {...source,atMs:NaN},{...source,durationMs:Infinity},{...source,desk:2},
  {...source,player:'p9'},{...source,midi:89},{...source,tiedAcross:undefined},
 ];
 assert.deepEqual(signed(show(bad,seam,seam)),idle());
 assert.deepEqual(list(show([actual,source,{...source,id:'overlap'}],seam,seam)),['attack','idle','idle','idle']);
 assert.deepEqual(list(show([{...source,tiedAcross:false}],seam,seam)),['idle','sustain','idle','idle']);
 assert.deepEqual(list(show([source],seam,source.atMs)),['idle','sustain','idle','idle']);
 assert.deepEqual(list(show([source],seam,source.atMs+source.durationMs)),['idle','sustain','idle','idle']);
 assert.deepEqual(list(show([source],seam,NaN)),['idle','sustain','idle','idle']);
});

test('repeated/sparse display sampling neither mutates the audio plan nor advances/retains stale chair evidence',()=>{
 const before=structuredClone(guide);
 const timeline=[0,1,1820,2000,seam,2175,3000,4338,null,2370];
 for(const t of timeline)show(guide.events,t,seam);
 assert.deepEqual(guide,before);
 const current=show(guide.events,seam,seam);current[1].eventId='forged';
 assert.equal(show(guide.events,seam,seam)[1].eventId,'pre-low-2-p2');
 assert.deepEqual(signed(show(guide.events,null,seam)),idle());
});
