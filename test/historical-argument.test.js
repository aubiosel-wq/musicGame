import assert from 'node:assert/strict';
import test from 'node:test';
import { DOSSIERS, ROLES, materialCell, expectedConclusions, review, renderRecording, waveform } from '../src/historical-argument-model.js';
import { projectCells } from '../src/historical-argument-scene.js';

const template=(item,control)=>Object.fromEntries(ROLES.map(role=>{
 const index=role.pair.endsWith('target')?item.target:control;
 const {artifact,source,kind,midi,time}=materialCell(item,role.source,index);
 return [role.key,{artifact,source,kind,midi,time,index}];
}));
const guide={document:'changed',shift:1,recording:'refuted',boundary:'limited'};
const transfer={document:'same',shift:2,recording:'unknown',boundary:'limited'};

test('independent score and recording hypotheses have opposite transfer evidence and accept two actual matched controls',()=>{
 assert.deepEqual(expectedConclusions(DOSSIERS.guide),guide);
 assert.deepEqual(expectedConclusions(DOSSIERS.transfer),transfer);
 for(const [item,answers] of [[DOSSIERS.guide,guide],[DOSSIERS.transfer,transfer]]){
  for(const control of item.controls){
   assert.equal(review(item,template(item,control),answers).passed,true);
  }
  const left=template(item,item.controls[0]),right=template(item,item.controls[1]);
  left['doc-control-b']=right['doc-control-b'];
  const unaligned=review(item,left,answers);
  assert.equal(unaligned.passed,false);
  assert.equal(unaligned.checks['doc-control-b'].coordinate,false);
  assert.equal(unaligned.checks['doc-control-b'].artifact,true);
 }
 assert.equal(review(DOSSIERS.transfer,template(DOSSIERS.guide,4),transfer).passed,false);
});

test('correct words do not make an argument without exact source, locator, onset or end and pitch',()=>{
 const item=DOSSIERS.transfer;
 const answer=template(item,item.controls[1]);
 for(const [role,key,value,flag] of [
  ['doc-target-b','artifact','冠冕卷-纸乙','artifact'],
  ['doc-target-a','index',0,'coordinate'],
  ['sound-target-a','time',391,'time'],
  ['sound-target-b','midi',70,'pitch'],
  ['sound-control-b','kind','rest','reading'],
  ['sound-control-b','time',3230,'time'],
  ['sound-control-b','midi',72,'pitch'],
 ]){
  const bad=structuredClone(answer);bad[role][key]=value;
  const scored=review(item,bad,transfer);
  assert.equal(scored.passed,false);
  assert.equal(scored.checks[role][flag],false);
  assert.ok(Object.values(scored.conclusions).every(Boolean));
 }
 const unsupported=review(item,answer,{...transfer,recording:'local-only'});
 assert.equal(unsupported.conclusions.recording,false);
 assert.equal(unsupported.passed,false);
 assert.equal(review(item,answer,{...transfer,boundary:'cause'}).passed,false);
});

const energy=(buffer,start,end)=>buffer.slice(start,end).reduce((sum,value)=>sum+value*value,0);
function frequencyStrength(pcm,rate,start,seconds,midi){
 const hz=440*2**((midi-69)/12),from=Math.round(start*rate),n=Math.round(seconds*rate);
 let x=0,y=0;
 for(let i=0;i<n;i++){
  const phase=2*Math.PI*hz*i/rate;
  x+=pcm[from+i]*Math.cos(phase);y+=pcm[from+i]*Math.sin(phase);
 }
 return Math.hypot(x,y);
}
test('new artifact has actual rendered pitch and finite cutoff; silence before cutoff is not missing coverage',()=>{
 const {transfer:item}=DOSSIERS;
 const a=renderRecording(item,'audio-a'),b=renderRecording(item,'audio-b');
 assert.equal(a.duration,3.83);
 assert.equal(b.duration,2.38);
 assert.equal(b.pcm.length,57120);
 assert.notEqual(a.pcm.length,b.pcm.length);
 assert.equal(materialCell(item,'audio-b',3).kind,'rest');
 assert.equal(energy(b.pcm,1.39*b.rate,1.55*b.rate),0);
 assert.equal(materialCell(item,'audio-b',4).kind,'crop');
 assert.equal(materialCell(item,'audio-b',4).positionTime,2530);
 assert.equal(materialCell(item,'audio-b',4).time,2380);
 assert.ok(energy(a.pcm,2.55*a.rate,2.7*a.rate)>.01);
 assert.ok(frequencyStrength(a.pcm,a.rate,.425,.15,69)>frequencyStrength(a.pcm,a.rate,.425,.15,71)*5);
 assert.ok(frequencyStrength(b.pcm,b.rate,.425,.15,71)>frequencyStrength(b.pcm,b.rate,.425,.15,69)*5);
 assert.ok(waveform(item,'audio-b').some(x=>x>.15));
});

test('3D locator geometry preserves all source slots at short and wide viewports',()=>{
 for(const [width,height] of [[320,210],[390,240],[1040,440]])for(const item of Object.values(DOSSIERS)){
  const tiles=projectCells(width,height,item);
  assert.equal(tiles.length,item.order.length*item.notes.length);
  assert.equal(new Set(tiles.map(x=>x.source+':'+x.index)).size,tiles.length);
  assert.ok(tiles.every(x=>x.x>0&&x.x<width&&x.y>0&&x.y<height));
 }
});
