import test from 'node:test';
import assert from 'node:assert/strict';
import {overdubReceipt} from '../src/overdub-handoff-model.js';
import {sendPatchReceipt} from '../src/send-patch-model.js';
import {createMixExchangeArchive,emptyMixExchangeDraft,gradeMixExchange,inspectMixExchange} from '../src/mix-exchange-model.js';

const names=['01-bed.wav','02-half-dry.wav','03-wet-return.wav','04-half-master.wav','manifest.json'];
const roles=['bed','half-dry','wet-return','half-master'];
const correct=Object.freeze({dry:'half-dry',wet:'wet-return',alignment:'session-zero',gain:'preserve'});
const cases={
  guide:{frames:72000,shift:960,route:'post',wet:.125,windows:[[0,60000],[12096,56400],[19296,63600],[0,63600]],
    bed:[[0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],
      [36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60]],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]]},
  transfer:{frames:84000,shift:-720,route:'pre',wet:.25,windows:[[0,72000],[14280,67320],[21480,74520],[0,74520]],
    bed:[[0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],
      [43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64]],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]]},
};
const pFor=(id,first='event-reading',second='native-audio')=>{
  const c=cases[id];
  const overdub={...overdubReceipt(id,{revision:'r2',bundle:'both',placement:c.shift,permission:'handoff'}),method:first};
  return {overdub,patch:{...sendPatchReceipt(overdub,c.route,second),upstreamMethod:first}};
};
const zipFor=async p=>Buffer.from(await createMixExchangeArchive(p,correct).blob.arrayBuffer());
function independentCrc(bytes) {
  let v=-1;
  for(const b of bytes){
    v^=b;
    for(let i=0;i<8;i++)v=(v>>>1)^(-(v&1)&0xedb88320);
  }
  return (~v)>>>0;
}
function unzip(blob) {
  const e=blob.length-22, u16=i=>blob.readUInt16LE(i),u32=i=>blob.readUInt32LE(i);
  assert.equal(u32(e),0x06054b50);
  assert.deepEqual([u16(e+4),u16(e+6),u16(e+8),u16(e+10),u16(e+20)],[0,0,5,5,0]);
  const begin=u32(e+16),payloadEnd=begin,parts={};
  assert.equal(begin+u32(e+12),e);
  let c=begin,position=0;
  for(const expected of names) {
    assert.equal(u32(c),0x02014b50);
    const flag=u16(c+8),method=u16(c+10),size=u32(c+20),nameLength=u16(c+28),offset=u32(c+42);
    assert.equal(u32(c+24),size);
    assert.deepEqual([flag,method,u16(c+12),u16(c+14),u16(c+30),u16(c+32),u16(c+34),offset],[2048,0,0,33,0,0,0,position]);
    const file=blob.subarray(c+46,c+46+nameLength).toString('utf8');
    assert.equal(file,expected);
    assert.equal(u32(offset),0x04034b50);
    const localNameLength=u16(offset+26),extra=u16(offset+28);
    assert.deepEqual([u16(offset+6),u16(offset+8),u16(offset+10),u16(offset+12),u32(offset+18),u32(offset+22),localNameLength,extra],
      [flag,method,0,33,size,size,nameLength,0]);
    assert.equal(blob.subarray(offset+30,offset+30+localNameLength).toString('utf8'),file);
    const start=offset+30+localNameLength;
    parts[file]=blob.subarray(start,start+size);
    const crc=independentCrc(parts[file]);
    assert.equal(crc,u32(c+16));
    assert.equal(crc,u32(offset+14));
    c+=46+nameLength;position=start+size;
  }
  assert.equal(position,payloadEnd);
  assert.equal(c,e);
  return parts;
}
function readWav(wav,frames) {
  const u16=i=>wav.readUInt16LE(i),u32=i=>wav.readUInt32LE(i);
  assert.equal(wav.length,44+frames*2);
  assert.deepEqual([wav.toString('ascii',0,4),wav.toString('ascii',8,16),wav.toString('ascii',36,40)],['RIFF','WAVEfmt ','data']);
  assert.deepEqual([u32(4),u32(16),u16(20),u16(22),u32(24),u32(28),u16(32),u16(34),u32(40)],
    [wav.length-8,16,1,1,48000,96000,2,16,frames*2]);
  return Int16Array.from({length:frames},(_,i)=>wav.readInt16LE(44+i*2));
}
function originalStem(events,frames,isTake) {
  const mix=new Float32Array(frames);
  for(const [frame,len,key] of events){
    const hz=440*2**((key-69)/12);
    for(let i=0;i<len;i++){
      const theta=(i/48000)*hz*(Math.PI*2), ramp=Math.min(i/96,1,(len-i)/240);
      const wave=isTake ? Math.sin(theta)+.28*Math.sin(2*theta)+.11*Math.sin(3*theta) : Math.sin(theta);
      mix[frame+i]+=ramp*(isTake?.14:.10)*wave;
    }
  }
  return mix;
}

test('only exact current upstream material and accepted routing may supply the exchange',()=>{
  for(const id of Object.keys(cases)){
    const valid=pFor(id),c=cases[id],other=pFor(id==='guide'?'transfer':'guide');
    const rejected=[
      null,{}, {overdub:valid.overdub}, {patch:valid.patch}, {overdub:valid.overdub,patch:other.patch},
      {...valid,overdub:{...valid.overdub,permission:'audition-only'}}, {...valid,overdub:{...valid.overdub,method:null}},
      {...valid,overdub:{...valid.overdub,take:valid.overdub.take.slice(1)}}, {...valid,overdub:{...valid.overdub,placement:c.shift+1}},
      {...valid,patch:{...valid.patch,route:c.route==='post'?'pre':'post'}}, {...valid,patch:{...valid.patch,modality:'imported'}},
      {...valid,patch:{...valid.patch,rate:44100}}, {...valid,patch:{...valid.patch,upstreamMethod:'native-audio'}},
      {...valid,patch:{...valid.patch,half:{...valid.patch.half,wetCoefficient:c.wet*2}}},
      {...valid,patch:{...valid.patch,unity:{...valid.patch.unity,takeEndFrame:0}}},
    ];
    for(const wrong of rejected){
      assert.equal(inspectMixExchange(wrong),null);
      assert.equal(gradeMixExchange(wrong,correct).complete,false);
      assert.equal(createMixExchangeArchive(wrong,correct),null);
    }
    const m=inspectMixExchange(valid);
    assert.deepEqual([m.dryStart,m.dryEnd,m.wetStart,m.wetEnd,m.frames,m.placement,m.route],[
      ...c.windows[1],...c.windows[2],c.frames,c.shift,c.route]);
  }
});

test('one decision per case passes: signal roles, common origin and unnormalized gain are independent',()=>{
  const signals=[null,'half-dry','wet-return','half-master'], total=[];
  for(const id of Object.keys(cases)){
    const proof=pFor(id), passes=[];
    for(const dry of signals)for(const wet of signals)for(const alignment of [null,'session-zero','trim-leading'])
    for(const gain of [null,'preserve','normalize']){
      const draft={dry,wet,alignment,gain}, g=gradeMixExchange(proof,draft);
      assert.equal(g.complete,[dry,wet,alignment,gain].every(Boolean));
      assert.deepEqual(g.checks,{dry:dry===correct.dry,wet:wet===correct.wet,alignment:alignment===correct.alignment,gain:gain===correct.gain});
      if(g.passed)passes.push(draft);
      else assert.equal(createMixExchangeArchive(proof,draft),null);
      total.push(g);
    }
    assert.deepEqual(passes,[correct]);
    assert.deepEqual(emptyMixExchangeDraft(),{dry:null,wet:null,alignment:null,gain:null});
  }
  assert.equal(total.length,288);
});

test('stored archive is deterministic, ordered and integrity-checked, with distinct practice evidence methods',async()=>{
  const p=pFor('guide'),m=createMixExchangeArchive(p,correct);
  assert.equal(m.filename,'overtone-mix-exchange-guide-r2.zip');
  assert.equal(m.blob.type,'application/zip');
  const first=await zipFor(p),second=await zipFor(p);
  assert.deepEqual(first,second);
  assert.notDeepEqual(await zipFor(pFor('transfer')),first);
  const files=unzip(first), manifest=JSON.parse(files['manifest.json']);
  assert.deepEqual(Object.keys(files),names);
  assert.deepEqual(manifest,m.manifest);
  assert.equal(manifest.method,'native-audio');
  assert.equal(manifest.upstreamMethod,'event-reading');
  const different=unzip(await zipFor(pFor('guide','native-audio','event-reading')));
  for(const file of names.slice(0,-1)) assert.deepEqual(different[file],files[file]);
  assert.equal(JSON.parse(different['manifest.json']).method,'event-reading');
  assert.equal(JSON.parse(different['manifest.json']).upstreamMethod,'native-audio');
  assert.ok(Object.isFrozen(m.manifest.files[1].authoredSignalInterval));
  first[30+names[0].length+55]^=1;
  assert.throws(()=>unzip(first));
});

for(const [id,c] of Object.entries(cases)){
  test(id+': all four WAVE tracks share frame zero, immutable approved routing and exact sample-level content',async()=>{
    const proof=pFor(id),files=unzip(await zipFor(proof)),manifest=JSON.parse(files['manifest.json']);
    assert.deepEqual(manifest,{
      schema:'overtone.mix-exchange.v1',caseId:id,revision:'r2',placement:c.shift,permission:'handoff',bundle:'both',
      route:c.route,method:'native-audio',upstreamMethod:'event-reading',rate:48000,channels:1,bitsPerSample:16,
      encoding:'pcm-s16le',originFrame:0,endFrameExclusive:c.frames,frames:c.frames,
      dryCoefficient:.5,sendLevel:.25,wetCoefficient:c.wet,delayFrames:7200,reconstructionMaxLsb:2,
      files:roles.map((role,i)=>({role,file:names[i],byteLength:44+c.frames*2,originFrame:0,endFrameExclusive:c.frames,frames:c.frames,authoredSignalInterval:c.windows[i]})),
    });
    const wavs=names.slice(0,4).map(n=>readWav(files[n],c.frames));
    const B=originalStem(c.bed,c.frames,false),T=originalStem(c.take,c.frames,true);
    let maxReconstruction=0,peak=0,different=0;
    for(let n=0;n<c.frames;n++) {
      const dry=.5*T[n],wet=c.wet*(T[n-7200]??0);
      const expected=[B[n],dry,wet,Math.fround(B[n]+dry+wet)];
      const reconstruction=wavs[0][n]+wavs[1][n]+wavs[2][n]-wavs[3][n];
      maxReconstruction=Math.max(maxReconstruction,Math.abs(reconstruction));
      peak=Math.max(peak,Math.abs(wavs[3][n]));
      if(reconstruction!==0) different++;
      for(let i=0;i<4;i++){
        assert.equal(wavs[i][n],Math.round(expected[i]*32768)||0);
        assert.ok(Math.abs(wavs[i][n]-expected[i]*32768)<=.5);
        if(n<c.windows[i][0]||n>=c.windows[i][1])assert.equal(wavs[i][n],0);
      }
    }
    assert.ok(0<maxReconstruction&&maxReconstruction<=2);
    assert.ok(different>1000&&peak<.4*32768);
    for(const [i,track] of wavs.entries()) assert.ok(track.some((v,n)=>v!==0&&n>=c.windows[i][0]&&n<c.windows[i][1]));
    assert.ok(wavs[2].slice(c.windows[1][1],c.windows[2][1]).some(v=>v!==0));
    assert.ok(wavs[3].slice(c.windows[3][1]).every(v=>v===0));
  });
}
