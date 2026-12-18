import test from 'node:test';
import assert from 'node:assert/strict';
import {STUDIES,BEATS,REGIONS,atBeat,cumulative,compilePerformance,regionTimes,direction,scoreAnswers,evidenceCsv,tempoMidi} from '../src/interpretation-studio-model.js';
function parseMidi(bytes){
 const b=Buffer.from(bytes);
 assert.equal(b.toString('ascii',0,4),'MThd');assert.equal(b.readUInt16BE(8),0);
 assert.equal(b.readUInt16BE(10),1);assert.equal(b.readUInt16BE(12),480);
 assert.equal(b.toString('ascii',14,18),'MTrk');assert.equal(b.length,22+b.readUInt32BE(18));
 let i=22,t=0;const messages=[];
 const varlen=()=>{let v=0,x;do{x=b[i++];v=(v<<7)|(x&127);}while(x&128);return v;};
 while(i<b.length){
  t+=varlen();const op=b[i++];
  if(op===255){const meta=b[i++],n=varlen(),data=[...b.subarray(i,i+n)];i+=n;messages.push({t,meta,data});}
  else{const data=[b[i++],b[i++]];messages.push({t,op,data});}
 }
 return messages;
}
test('both trajectories are internally different but share total duration and the same first and final sounding-note timestamps',()=>{
 for(const s of Object.values(STUDIES)){
  const [a,b]=s.versions.map(v=>compilePerformance(s,v.name));
  assert.equal(a.durationMs,6300);assert.equal(b.durationMs,a.durationMs);
  assert.notDeepEqual(a.track,b.track);
  assert.equal(a.events[0].atMs,b.events[0].atMs);
  assert.equal(a.events.at(-1).atMs,b.events.at(-1).atMs);
  assert.equal(a.events.at(-1).atMs+a.events.at(-1).gateMs,b.events.at(-1).atMs+b.events.at(-1).gateMs);
  assert.ok(a.events.some((e,i)=>e.atMs!==b.events[i].atMs));
 }
});
test('fixed physical envelope, input notes and symbolic rhythm remain identical across A/B',()=>{
 for(const s of Object.values(STUDIES)){
  const same=n=>[n.id,n.beat,n.length,n.pitch,n.voice,n.channel,n.velocity,n.gateMs,n.attackMs,n.decayMs,n.peak,n.sustain];
  assert.deepEqual(compilePerformance(s,'A').events.map(same),compilePerformance(s,'B').events.map(same));
  for(const r of REGIONS){
   const a=compilePerformance(s,'A',r.i),b=compilePerformance(s,'B',r.i),ev=regionTimes(s,r.i);
   assert.equal(a.events[0].atMs,0);assert.equal(b.events[0].atMs,0);
   assert.deepEqual(a.events.map(same),b.events.map(same));
   assert.equal(b.durationMs-a.durationMs,ev.delta);
  }
 }
});
test('transfer opening and large one-beat local impressions are uninformative or point in the opposite direction',()=>{
 const s=STUDIES.transfer,[a,b]=s.versions;
 assert.notEqual(s.key,STUDIES.guide.key);assert.notDeepEqual(s.notes,STUDIES.guide.notes);
 assert.equal(a.ms[0],b.ms[0]);assert.equal(atBeat(cumulative(a.ms),1),atBeat(cumulative(b.ms),1));
 assert.equal(regionTimes(s,0).delta,0);
 assert.equal(b.ms[3]-a.ms[3],-25);assert.equal(regionTimes(s,1).delta,250);
 assert.equal(b.ms[6]-a.ms[6],80);assert.equal(regionTimes(s,2).delta,-100);
});
test('objective duration labels include the neutral result where individual beats move in different directions',()=>{
 const g=['compress','expand','compress','same'],t=['same','expand','compress','compress'];
 assert.equal(direction(-25),'same');assert.equal(direction(26),'expand');
 assert.ok(scoreAnswers(STUDIES.guide,g,'same').pass);
 assert.ok(scoreAnswers(STUDIES.transfer,t,'same').pass);
 assert.equal(scoreAnswers(STUDIES.transfer,g,'same').count,2);
 assert.equal(scoreAnswers(STUDIES.transfer,t,'expand').whole,false);
});
test('audit CSV reproduces actual onsets and original written positions',()=>{
 const s=STUDIES.guide,rows=evidenceCsv(s).trim().split('\n').map(r=>r.split(','));
 assert.equal(rows.length,1+BEATS+s.notes.length);
 assert.match(rows[0].join(','),/fixed_web_gate_ms/);
 assert.deepEqual(rows[1],['beat','1','','','','','0','0','510','450','','','','']);
 const lower=rows.find(r=>r[0]==='note'&&r[1]==='1.5');
 assert.equal(lower[3],'0.5');assert.equal(lower[5],'158');assert.equal(lower[6],'255');assert.equal(lower[7],'225');assert.deepEqual(lower.slice(10),['9','73','0.16','0.37']);
});
test('both downloadable MIDI scores preserve every non-tempo event and its exact PPQ timing',()=>{
 for(const s of Object.values(STUDIES)){
  const [a,b]=s.versions.map(v=>parseMidi(tempoMidi(s,v.name)));
  const remove=m=>m.filter(e=>e.meta!==0x51);
  const tempo=m=>m.filter(e=>e.meta===0x51);
  assert.deepEqual(remove(a),remove(b));assert.notDeepEqual(tempo(a),tempo(b));
  const notes=a.filter(e=>e.op&&((e.op&0xf0)===0x90));
  assert.equal(notes.length,s.notes.length);
  assert.equal(a.at(-1).t,BEATS*480);assert.equal(a.at(-1).meta,0x2f);
  for(const [i,events]of [tempo(a),tempo(b)].entries())assert.deepEqual(events.map(({t,data})=>[t,(data[0]<<16)+(data[1]<<8)+data[2]]),s.versions[i].ms.map((n,j)=>[j*480,n*1000]));
 }
});
