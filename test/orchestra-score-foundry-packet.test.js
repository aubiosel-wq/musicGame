import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyDraft,update,scorePlan,auditionPlan} from '../src/orchestra-score-foundry-model.js';
import {buildOrchestraScorePacket} from '../src/orchestra-score-foundry-export.js';
import {createOrchestraPacketZip} from '../src/orchestra-score-foundry-packet.js';
const arrange=({bad=false,self=false}={})=>{
 let s=emptyDraft();
 for(const [index,values] of [['P01','strings','held'],['P19','woodwinds','pulse'],['P05','brass','held'],['P19','woodwinds','held']].entries())
  ['lead','support','motion'].forEach((field,j)=>{s=update(s,{type:'segment',index,field,value:values[j]});});
 for(const [id,value] of Object.entries({'horn-a':bad?57:64,'horn-b':67,'trumpet-a':bad?67:69,'trumpet-b':66,'bass-final':bad?36:48}))
  s=update(s,{type:'written',id,value});
 return update(s,{type:'cue',sourcePartId:self?'P12':'P05',startTick:92,writtenMidi:69});
};
const get=(files,part)=>files.find(f=>f.name.endsWith('-'+part+'.musicxml')).content;
function readLocalZip(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder(),files=[];
 let k=0;
 while(view.getUint32(k,true)===0x04034b50){
  const data=view.getUint32(k+18,true),name=view.getUint16(k+26,true),extra=view.getUint16(k+28,true);
  assert.equal(view.getUint16(k+8,true),0);
  const nameAt=k+30,bodyAt=nameAt+name+extra;
  files.push({name:dec.decode(bytes.slice(nameAt,nameAt+name)),content:dec.decode(bytes.slice(bodyAt,bodyAt+data))});k=bodyAt+data;
 }
 assert.equal(view.getUint32(k,true),0x02014b50);
 assert.equal(view.getUint32(bytes.length-22,true),0x06054b50);
 assert.equal(view.getUint16(bytes.length-12,true),25);
 return files;
}
test('one packet has identical numbered written-score measures, rehearsals and tempos in conductor and all 23 parts',()=>{
 const packet=buildOrchestraScorePacket(scorePlan(arrange())),conductor=packet[0].content;
 assert.equal(packet.length,25);
 const manifest=JSON.parse(packet.at(-1).content);
 assert.equal(manifest.humanReadThrough,'not-performed');
 assert.equal(manifest.parts.length,23);assert.equal(manifest.softwareDraft,true);
 for(const p of manifest.parts){
  const part=get(packet,p.partId),id=p.partId;
  assert.equal((part.match(/<measure number=/g)||[]).length,16);
  assert.equal((part.match(/<rehearsal>/g)||[]).length,4);
  assert.match(part,/<sound tempo="104"\/>/);assert.match(part,/<sound tempo="116"\/>/);
  const body=part.match(/<part id="P[0-9]+">[\s\S]*?<\/part>/)?.[0];
  assert.ok(body?.startsWith('<part id="'+id+'">'));
  assert.ok(conductor.includes(body));
 }
 assert.match(get(packet,'P09'),/<transpose><diatonic>-4<\/diatonic><chromatic>-7/);
 assert.match(get(packet,'P12'),/<transpose><diatonic>-1<\/diatonic><chromatic>-2/);
 assert.match(get(packet,'P23'),/<octave-change>-1<\/octave-change>/);
 assert.match(get(packet,'P18'),/<unpitched>/);assert.doesNotMatch(get(packet,'P18'),/<midi-channel>/);
});
test('written foils and wrong donor remain actual packet data; a cue is a separate silent voice',()=>{
 const wrong=arrange({bad:true,self:true}),plan=scorePlan(wrong),packet=buildOrchestraScorePacket(plan);
 assert.match(get(packet,'P12'),/<backup><duration>8<\/duration><\/backup>[\s\S]*?<cue\/>/);
 assert.match(get(packet,'P12'),/Tpt\. 2 提示，不奏/);
 assert.equal(plan.parts[11].cues[0].sourcePartId,'P12');
 const notes=auditionPlan(wrong,'all').events;
 assert.ok(notes.every(e=>e.kind!=='cue'&&e.silent!==true));
 assert.deepEqual(['horn-a','trumpet-a','bass-final'].map(id=>notes.find(x=>x.id===id).concertMidi),[50,65,24]);
});
test('deterministic stored ZIP embeds the exact XML and refuses a missing or substituted numbered part',async()=>{
 const p=buildOrchestraScorePacket(scorePlan(arrange())),copy=x=>new Uint8Array(x);
 const a=copy(await createOrchestraPacketZip(p).arrayBuffer()),b=copy(await createOrchestraPacketZip(p).arrayBuffer());
 assert.deepEqual(a,b);
 assert.deepEqual(readLocalZip(a),p.map(({name,content})=>({name,content})));
 assert.throws(()=>createOrchestraPacketZip(p.slice(0,-1)));
 const wrong=p.slice();wrong[18]={...wrong[18],name:'18-P00.musicxml'};
 assert.throws(()=>createOrchestraPacketZip(wrong));
});
