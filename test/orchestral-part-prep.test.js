import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,emptyDraft,inspect,audition,INSTRUMENTS,staffLocation} from '../src/orchestral-part-prep-model.js';
import {partHz,partPrepAudio} from '../src/orchestral-part-prep-audio.js';
const fixture={
 guide:{includes:['18','19','20','21'],fold:['20','21'],wrongMeter:['18','19'],wrongMark:['19','20'],
  cue:['guide-oboe','guide-flute'],foil:['guide-bassoon-early','guide-oboe-late'],goodSwitch:[26,30],late:34,entry:37,own:[[0,1,64,'Bb'],[1,3,65,'Bb'],[4,6,69,'Bb'],[7,8,65,'Bb'],[37,38,50,'bassBb'],[38,39,52,'bassBb']],written:[64,66]},
 transfer:{includes:['32','33','34','35'],fold:['34','35'],wrongMeter:['32','33'],wrongMark:['33','34'],
  cue:['transfer-flute','transfer-bassoon'],foil:['transfer-oboe-early','transfer-flute-late'],goodSwitch:[17,21],late:25,entry:27,own:[[0,2,46,'bassBb'],[2,4,48,'bassBb'],[4,5,46,'bassBb'],[5,7,45,'bassBb'],[27,28,65,'A'],[28,30,67,'A']],written:[68,70]},
};
function create(c,i=0){
 const f=fixture[c.id],own=f.own.slice(-2),grouped=i===0?f.includes.map(n=>({first:n,last:n})):
  [...f.includes.slice(0,2).map(n=>({first:n,last:n})),{first:f.fold[0],last:f.fold[1]}];
 return {map:c.score.bars.map(n=>({id:n.id,start:n.start,length:n.end-n.start,meter:n.meter})),restGroups:grouped,cueIds:[f.cue[i]],
  switch:{start:f.goodSwitch[i],length:c.brief.switchLength,instrument:c.brief.incoming},entranceAt:f.entry,
  written:own.map(([at,end],n)=>({at,length:end-at,midi:f.written[n]}))};
}
const codes=(report,sec)=>report.sections[sec].map(e=>e.code);
for(const [id,c] of Object.entries(CASES)){
 const f=fixture[id];
 test(`${id} preserves exact signed score and accepts independently different cue/swap/rest realizations`,()=>{
  assert.deepEqual(c.score.own.map(n=>[n.start,n.end,n.sounding,n.instrument]),f.own);
  assert.deepEqual(c.score.bars.map(n=>[n.id,n.start,n.end,n.meter]),id==='guide'?
   [['pickup',0,1,'pickup'],['17',1,9,'4/4'],['18',9,17,'4/4'],['19',17,23,'3/4'],['20',23,29,'3/4'],['21',29,35,'3/4'],['22',35,39,'2/4']]:
   [['pickup',0,2,'pickup'],['31',2,7,'5/8=2+3'],['32',7,12,'5/8=2+3'],['33',12,16,'2/4'],['34',16,20,'2/4'],['35',20,24,'2/4'],['36',24,30,'3/4']]);
  assert.equal(inspect(c,emptyDraft()).pass,false);
  for(const i of [0,1]){
   const d=create(c,i);assert.equal(inspect(c,d).pass,true);
   const full=audition(c,d,'master'),solo=audition(c,d,'part'),cue=audition(c,d,'cue');
   assert.deepEqual(full.events.filter(n=>n.role==='own'),solo.events);
   assert.deepEqual(cue.events.map(n=>n.id),d.cueIds);assert.equal(cue.events[0].start,cue.offset+1);
   assert.ok(full.events.some(n=>n.role==='bed'&&n.start<d.switch.start+d.switch.length&&n.end>d.switch.start));
   assert.ok(solo.events.every(n=>n.end<=d.switch.start||n.start>=d.switch.start+d.switch.length));
   assert.ok(full.events.some(n=>n.id===cue.events[0].id&&n.midi===cue.events[0].midi));
  }
  assert.equal(audition(c,emptyDraft(),'cue'),null);
 });
 test(`${id} rejects a full-bar pickup or wrong map even when total and all other work match`,()=>{
  const d=create(c);d.map[0].length+=1;d.map[1].length-=1;
  d.map[1].start++;d.map[1].meter='2/4';
  const r=inspect(c,d);assert.equal(r.pass,false);assert.deepEqual(r.passed,['rest','cue','switch','entry']);
  assert.equal(d.map.reduce((n,b)=>n+b.length,0),c.end);
  for(const code of ['map-start','map-length','map-meter'])assert.ok(codes(r,'map').includes(code));
  d.map.push({...d.map[1]},{id:'out-of-score',length:1,start:0,meter:'4/4'});
  assert.ok(codes(inspect(c,d),'map').includes('map-duplicate'));
  assert.ok(codes(inspect(c,d),'map').includes('map-unknown'));
 });
 test(`${id} distinguishes legal compression from the same silent tick coverage across boundaries`,()=>{
  for(const [group,code] of [[f.wrongMeter,'rest-meter-cut'],[f.wrongMark,'rest-mark-cut']]){
   const d=create(c);d.restGroups=d.restGroups.filter(g=>!group.includes(g.first));d.restGroups.push({first:group[0],last:group[1]});
   const r=inspect(c,d);assert.equal(r.pass,false);assert.deepEqual(r.passed,['map','cue','switch','entry']);assert.deepEqual(codes(r,'rest'),[code]);
  }
  const d=create(c);d.restGroups.push({first:'pickup',last:f.includes[0]});
  assert.ok(codes(inspect(c,d),'rest').includes('rest-not-silent'));assert.ok(codes(inspect(c,d),'rest').includes('rest-repeat'));
 });
 test(`${id} can hear a wrong source without promoting it to a real entrance`,()=>{
  for(const id of f.foil){
   const d=create(c);d.cueIds=[id];const note=audition(c,d,'cue').events[0];
   assert.equal(note.id,id);assert.equal(inspect(c,d).pass,false);assert.deepEqual(codes(inspect(c,d),'cue'),['cue-window']);
   d.entranceAt=note.start;const r=inspect(c,d);
   assert.equal(r.sections.entry.length,Number(note.start!==f.entry)); // a late foil may align, but never becomes this part
   assert.ok(!r.pass);assert.ok(audition(c,d,'part').events.every(n=>!n.id&&n.role==='own'));
  }
  const d=create(c);d.cueIds=f.cue.slice();assert.equal(audition(c,d,'cue'),null);assert.ok(codes(inspect(c,d),'cue').includes('cue-count'));
 });
 test(`${id} independent entrance, duration, instrument and octave faults are not offset by a correct draft elsewhere`,()=>{
  const d=create(c);d.switch.start=f.late;
  assert.deepEqual(codes(inspect(c,d),'switch'),['switch-cue-overlap','switch-own-overlap']);
  assert.deepEqual(audition(c,d,'part').events.filter(n=>n.start>=f.entry).map(n=>n.start),[f.own.at(-1)[0]]); // a note exactly at the half-open switch end remains audible
  const wrong=create(c);wrong.switch.instrument='Bb';
  const e=inspect(c,wrong);assert.deepEqual(codes(e,'switch'),['switch-instrument']);assert.equal(e.pass,false);
  assert.equal(audition(c,wrong,'part').events.find(n=>n.start===f.entry).midi, id==='guide'?62:66);
  const bad=create(c);bad.entranceAt--;bad.written[0].midi-=12;bad.written[1].length++;bad.written[1].at--;
  assert.deepEqual(codes(inspect(c,bad),'entry'),['entry-first','note-written','note-start','note-length']);
  assert.equal(inspect(c,bad).passed.length,4);
 });
}
test('modern treble bass clarinet shift has the documented full octave; oral cue alone cannot acquire a draft credit',()=>{
 assert.deepEqual(Object.values(INSTRUMENTS).map(x=>x.offset),[2,14,3]);
 assert.equal(partHz(62)/partHz(50),2);assert.equal(staffLocation(CASES.transfer,27),'36 小节 · 段内 3 格');
 const draft=emptyDraft();draft.cueIds=['transfer-flute'];assert.ok(audition(CASES.transfer,draft,'cue').events.length);
 assert.equal(inspect(CASES.transfer,draft).pass,false);
});
test('play aborted while browser activation waits starts no nodes even when resume eventually rejects',async()=>{
 let reject;const promise=new Promise((_,r)=>{reject=r;});let nodes=0;
 const ctx={state:'suspended',resume:()=>promise,createGain:()=>{nodes++;}};
 const a=partPrepAudio(()=>ctx),plan=audition(CASES.guide,emptyDraft(),'master');
 const maybe=a.play(plan);a.stop();reject(new Error('Delayed resume refusal'));
 assert.equal(await maybe,false);assert.equal(nodes,0);
});
