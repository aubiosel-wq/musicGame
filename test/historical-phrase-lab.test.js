import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,MODES,SOURCES,gradeEvidence,identify,compile,noteMidi,noteName,scoreLocation,writtenPhrase} from '../src/historical-phrase-lab-model.js';
const {guide,transfer}=CASES;
const row=(i,observed,source='couperin')=>({i,observed,source});
test('both original notated phrases contain two examples of connected four-note runs and independent exception locations',()=>{
 assert.notEqual(guide.tonic,transfer.tonic);assert.notEqual(guide.bpm,transfer.bpm);
 assert.deepEqual(guide.score.map((_,i)=>identify(guide,i)),['conjunct','conjunct','leap','dotted','hold','conjunct','conjunct','rest']);
 assert.deepEqual(transfer.score.map((_,i)=>identify(transfer,i)),['leap','isolated','dotted','conjunct','conjunct','repeated','conjunct','conjunct','rest','isolated']);
 assert.equal(scoreLocation(3),'第 2 小节第 2 拍');
 assert.match(writtenPhrase(transfer,2),/附点八分.*十六分/);
 assert.match(writtenPhrase(transfer,8),/休止/);
});
test('diatonic step counts differently from semitone distance and equal eighths can ascend or descend',()=>{
 assert.equal(noteMidi(65,3)-noteMidi(65,2),1);
 assert.equal(noteMidi(65,2)-noteMidi(65,1),2);
 assert.equal(noteName(noteMidi(65,3)),'B♭4');
 assert.equal(identify(transfer,3),'conjunct');
 assert.equal(identify(guide,0),'conjunct');
});
test('the reconstruction modifies both first length/second onset but not identities, bass, or beat boundaries',()=>{
 for(const mode of ['mild','clear']){
  const a=compile(guide,{},1),b=compile(guide,{1:mode},1);
  const upper=t=>t.events.filter(x=>x.layer==='upper'),other=t=>t.events.filter(x=>x.layer==='bass');
  assert.deepEqual(other(a),other(b));
  assert.deepEqual(upper(a).map(e=>e.midi),upper(b).map(e=>e.midi));
  assert.equal(upper(a)[1].beat,.5);assert.equal(upper(b)[1].beat,MODES[mode].part);
  assert.equal(upper(b)[1].beat+upper(b)[1].length,1);
 }
});
test('already-dotted, held and rest values are immutable even for untrusted annotations',()=>{
 for(const s of [guide,transfer])for(const [i,c]of s.score.entries())if(c.type!=='equal'){
  const a=compile(s,{},i),b=compile(s,{[i]:'clear'},i);
  assert.deepEqual(a,b);
 }
 const dot=compile(transfer,{},2).events.filter(e=>e.layer==='upper');
 assert.equal(dot[1].beat,.75);
 assert.equal(compile(transfer,{},9).beats,1);assert.equal(compile(guide,{},200).beats,0);
});
test('multiple accurate score positions and equal or optional styling elsewhere are not judged',()=>{
 const options=[[guide,0,2,'leap','mild'],[guide,5,7,'rest','clear'],[transfer,3,1,'isolated','clear'],[transfer,7,5,'repeated','mild']];
 for(const [s,i,j,k,ratio]of options){
  const notes={support:row(i,'conjunct'),scope:row(j,k)};
  assert.equal(gradeEvidence(s,{[i]:ratio},notes).pass,true);
  assert.equal(gradeEvidence(s,{[j]:'clear',[i]:ratio},notes).pass,true);
 }
});
test('a rendition, secondary reading, wrong pitch relation, mis-scoped citation, or unchanged A/B cannot prove the claim',()=>{
 const cases=[
  [{support:row(3,'conjunct','realization'),scope:row(2,'dotted')},{3:'clear'},'source'],
  [{support:row(3,'conjunct','baumont'),scope:row(2,'dotted')},{3:'clear'},'source'],
  [{support:row(3,'leap'),scope:row(2,'dotted')},{3:'clear'},'observation'],
  [{support:row(0,'leap'),scope:row(2,'dotted')},{0:'clear'},'scope'],
  [{support:row(3,'conjunct'),scope:row(2,'dotted')},{},'contrast']
 ];
 for(const [cards,a,code]of cases){
  const r=gradeEvidence(transfer,a,cards);assert.equal(r.pass,false);assert.equal(r.checks.scope,true);assert.equal(r.issues[0].code,code);
 }
 assert.match(SOURCES.couperin.link,/1717.*\/45$/);assert.match(SOURCES.baumont.link,/conservatoiredeparis/);
});
