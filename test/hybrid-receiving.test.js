import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {overdubReceipt} from '../src/overdub-handoff-model.js';
import {createHybridDeliveryArchive} from '../src/hybrid-delivery-model.js';
import {
  prepareHybridReceiving,copyHybridReceivingPacket,inspectHybridReceivingPacket,
  emptyHybridReceivingDraft,gradeHybridReceiving,
} from '../src/hybrid-receiving-model.js';

const cases={
  guide:{frames:72000,tempo:500000,move:960,step:50,trim:12096,last:56399,tail:56400,
    notes:[48,55,53,57,55,59,48,55,48,60],order:['exact','midi','audio'],
    pcm:'73c56d8dfb75c876ec14d2cab55b3f093c53208cc2e79c5faf2cc8f16c6d4b0b'},
  transfer:{frames:84000,tempo:600000,move:-720,step:60,trim:14280,last:67319,tail:67320,
    notes:[52,59,48,55,50,57,52,59,52,64],order:['audio','exact','midi'],
    pcm:'2887a4cd8cd4572950ef8990d8940fc23e4278de56dae90aee48bb4c69b8d69a'},
};
const ids=['A','B','C'],names=['01-bed.mid','02-r2-take.wav','manifest.json'];
const keys=ids.flatMap(id=>[id+'-midi',id+'-audio']);
const methods=['event-reading','native-audio'],divisions=['480','960-scaled'];
const accepted={midiEnd:'session-end',audioOrigin:'session-zero'};
const clock=(id,division='480')=>({tempo:cases[id].tempo,division,take:'preserve'});
const proof=(id,method='event-reading')=>({
  ...overdubReceipt(id,{revision:'r2',placement:cases[id].move,bundle:'both',permission:'handoff'}),method,
});
const order=(a,b)=>a.startFrame-b.startFrame||a.midi-b.midi||a.endFrame-b.endFrame;
const sha=b=>createHash('sha256').update(b).digest('hex');

function crc(b){
  let n=-1;
  for(const v of b){
    n^=v;
    for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  }
  return (n^-1)>>>0;
}
function readZip(raw){
  const b=Buffer.from(raw),end=b.length-22,dir=b.readUInt32LE(end+16),out={};
  assert.equal(b.readUInt32LE(end),0x06054b50);
  assert.equal(b.readUInt16LE(end+10),3);
  assert.equal(dir+b.readUInt32LE(end+12),end);
  let nextLocal=0,entry=dir;
  for(const expected of names){
    assert.equal(b.readUInt32LE(entry),0x02014b50);
    const local=b.readUInt32LE(entry+42),nameLength=b.readUInt16LE(entry+28);
    const size=b.readUInt32LE(entry+20),checksum=b.readUInt32LE(entry+16);
    assert.equal(local,nextLocal);
    assert.equal(b.readUInt32LE(local),0x04034b50);
    assert.equal(b.readUInt16LE(entry+10),0);
    assert.equal(b.readUInt16LE(local+8),0);
    assert.equal(b.readUInt32LE(local+14),checksum);
    assert.equal(b.readUInt32LE(local+18),size);
    assert.equal(b.readUInt32LE(local+22),size);
    assert.equal(b.readUInt16LE(local+26),nameLength);
    assert.equal(b.readUInt16LE(local+28),0);
    assert.equal(b.toString('ascii',entry+46,entry+46+nameLength),expected);
    assert.equal(b.toString('ascii',local+30,local+30+nameLength),expected);
    const payload=local+30+nameLength,data=b.subarray(payload,payload+size);
    assert.equal(crc(data),checksum);
    out[expected]={data,local,entry,payload,checksum};
    nextLocal=payload+size;entry+=46+nameLength;
  }
  assert.deepEqual([nextLocal,entry],[dir,end]);
  return out;
}
function midiExpectation(c,multiplier){
  return c.notes.map((midi,k)=>{
    const startFrame=Math.floor(k/2)*240*c.step*multiplier;
    return {midi,startFrame,endFrame:startFrame+(k<8?192:240)*c.step*multiplier};
  }).sort(order);
}
function readPcm(b){
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.readUInt32LE(4),b.length-8);
  assert.equal(b.toString('ascii',8,16),'WAVEfmt ');
  assert.deepEqual([b.readUInt16LE(20),b.readUInt16LE(22),b.readUInt32LE(24),b.readUInt16LE(34)],[1,1,48000,16]);
  assert.equal(b.readUInt32LE(40),b.length-44);
  let firstNonzero=null,lastNonzero=null;
  for(let i=44;i<b.length;i+=2)if(b.readInt16LE(i)){
    const frame=(i-44)/2;
    if(firstNonzero===null)firstNonzero=frame;
    lastNonzero=frame;
  }
  return {rate:48000,frames:(b.length-44)/2,firstNonzero,lastNonzero};
}
const goodDraft=id=>Object.fromEntries(cases[id].order.flatMap((kind,i)=>[
  [ids[i]+'-midi',kind==='midi'?'mismatch':'match'],
  [ids[i]+'-audio',kind==='audio'?'mismatch':'match'],
]));

test('M457 exact prepared set represents the accepted M456 packet byte-for-byte, and all summaries derive from parsed bytes',async()=>{
  for(const id of Object.keys(cases))for(const division of divisions)for(const method of methods){
    const source=proof(id,method),draft=clock(id,division),c=cases[id],actualPpq=division==='480'?480:960;
    const prepared=await prepareHybridReceiving(source,draft,accepted);
    assert.ok(prepared);
    const {session,packets}=prepared;
    const {manifestByteLength,...reference}=session;
    assert.deepEqual(packets.map(p=>p.id),ids);
    assert.deepEqual(reference,{
      caseId:id,ppq:actualPpq,tempo:c.tempo,rate:48000,frames:c.frames,
      firstTakeFrame:c.trim,takeEndFrame:c.tail,notes:midiExpectation(c,1),
      firstNonzero:c.trim+1,lastNonzero:c.last,
    });
    const origin=Buffer.from(await createHybridDeliveryArchive(source,draft,accepted).blob.arrayBuffer());
    assert.deepEqual(Buffer.from(copyHybridReceivingPacket(prepared,ids[c.order.indexOf('exact')])),origin);
    const sourceZip=readZip(origin);
    assert.equal(manifestByteLength,sourceZip['manifest.json'].data.length);
    for(let i=0;i<packets.length;i++){
      const readout=packets[i],kind=c.order[i],bytes=copyHybridReceivingPacket(prepared,readout.id);
      const unpacked=readZip(bytes);
      assert.deepEqual(inspectHybridReceivingPacket(bytes),{
        midi:readout.midi,audio:readout.audio,manifestByteLength:readout.manifestByteLength,archiveByteLength:readout.archiveByteLength,
      });
      assert.equal(readout.archiveByteLength,bytes.length);
      assert.equal(readout.manifestByteLength,sourceZip['manifest.json'].data.length);
      assert.deepEqual(unpacked['manifest.json'].data,sourceZip['manifest.json'].data);
      assert.deepEqual(readout.audio,readPcm(unpacked['02-r2-take.wav'].data));
      const mult=kind!=='midi'?1:actualPpq===480?.5:2;
      assert.deepEqual(readout.midi,{
        ppq:kind==='midi'?(actualPpq===480?960:480):actualPpq,tempo:c.tempo,
        eotFrame:mult*c.frames,notes:midiExpectation(c,mult),
      });
      assert.deepEqual(readout.audio,{
        rate:48000,frames:kind==='audio'?c.frames-c.trim:c.frames,
        firstNonzero:kind==='audio'?1:c.trim+1,lastNonzero:kind==='audio'?c.last-c.trim:c.last,
      });
      if(kind!=='audio')assert.equal(sha(unpacked['02-r2-take.wav'].data.subarray(44)),c.pcm);
    }
  }
});

test('M457 both foils keep valid stored CRCs but change only one actual content domain',async()=>{
  for(const id of Object.keys(cases))for(const division of divisions){
    const c=cases[id],prepared=await prepareHybridReceiving(proof(id),clock(id,division),accepted);
    const byKind=Object.fromEntries(c.order.map((label,k)=>[label,readZip(copyHybridReceivingPacket(prepared,ids[k]))]));
    const first=byKind.exact;
    const midiChange=byKind.midi['01-bed.mid'].data;
    assert.deepEqual(midiChange.subarray(0,12),first['01-bed.mid'].data.subarray(0,12));
    assert.deepEqual(midiChange.subarray(14),first['01-bed.mid'].data.subarray(14));
    assert.notEqual(midiChange.readUInt16BE(12),first['01-bed.mid'].data.readUInt16BE(12));
    assert.deepEqual(byKind.midi['02-r2-take.wav'].data,first['02-r2-take.wav'].data);
    assert.deepEqual(byKind.audio['01-bed.mid'].data,first['01-bed.mid'].data);
    assert.deepEqual(byKind.audio['02-r2-take.wav'].data.subarray(44),first['02-r2-take.wav'].data.subarray(44+2*c.trim));
    assert.notEqual(byKind.audio['02-r2-take.wav'].checksum,first['02-r2-take.wav'].checksum);
    assert.notEqual(byKind.midi['01-bed.mid'].checksum,first['01-bed.mid'].checksum);
  }
});

test('M457 six independent match/mismatch cells have one complete passing decision among every draft per case and form',async()=>{
  let tries=0,passing=0;
  for(const id of Object.keys(cases))for(const division of divisions)for(const method of methods){
    const prepared=await prepareHybridReceiving(proof(id,method),clock(id,division),accepted);
    const expected=goodDraft(id);
    let valid=0;
    for(let k=0;k<3**6;k++){
      let n=k;
      const draft=Object.fromEntries(keys.map(key=>{
        const v=[null,'match','mismatch'][n%3];n=Math.floor(n/3);return [key,v];
      }));
      const grade=gradeHybridReceiving(prepared,draft);
      const checks=Object.fromEntries(keys.map(key=>[key,draft[key]===expected[key]]));
      assert.deepEqual(grade.checks,checks);
      assert.equal(grade.complete,Object.values(draft).every(x=>x!==null));
      assert.equal(grade.passed,Object.values(checks).every(Boolean));
      if(grade.passed)valid++;
      tries++;
    }
    assert.equal(valid,1);
    passing+=valid;
  }
  assert.deepEqual([tries,passing],[5832,8]);
});

test('M457 weak-map backing cannot be forged using a result copy and packet bytes are detached',async()=>{
  const p=await prepareHybridReceiving(proof('guide'),clock('guide'),accepted),draft=goodDraft('guide');
  assert.equal(gradeHybridReceiving(p,draft).passed,true);
  for(const fake of [null,undefined,{},structuredClone(p),{...p}]){
    assert.equal(gradeHybridReceiving(fake,draft).passed,false);
    assert.equal(gradeHybridReceiving(fake,draft).complete,false);
    assert.equal(copyHybridReceivingPacket(fake,'A'),null);
  }
  assert.equal(copyHybridReceivingPacket(p,'missing'),null);
  assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.session)&&Object.isFrozen(p.session.notes)&&
    Object.isFrozen(p.packets)&&Object.isFrozen(p.packets[0].midi.notes[0])&&Object.isFrozen(p.packets[0].audio));
  const original=copyHybridReceivingPacket(p,'A'),mutated=copyHybridReceivingPacket(p,'A');
  mutated.fill(0);
  assert.deepEqual(copyHybridReceivingPacket(p,'A'),original);
  assert.equal(gradeHybridReceiving(p,draft).passed,true);
  assert.deepEqual(Object.keys(emptyHybridReceivingDraft()),keys);
  assert.equal(gradeHybridReceiving(p,emptyHybridReceivingDraft()).complete,false);
  assert.equal(gradeHybridReceiving(p,{...draft,'A-midi':'yes'}).passed,false);
});

test('M457 incomplete or incorrect approvals cannot construct receiving candidates',async()=>{
  const p=proof('guide'),d=clock('guide');
  const wrong=[
    [null,d,accepted],[{...p,revision:'r1'},d,accepted],[{...p,permission:'audition-only'},d,accepted],
    [{...p,method:'unrecognized'},d,accepted],[{...p,take:p.take.slice(1)},d,accepted],
    [p,{...d,tempo:600000},accepted],[p,{...d,division:'960-header-only'},accepted],
    [p,{...d,take:'snap'},accepted],[p,d,null],[p,d,{...accepted,midiEnd:'last-note'}],
    [p,d,{...accepted,audioOrigin:'trim-leading'}],
  ];
  for(const args of wrong)assert.equal(await prepareHybridReceiving(...args),null);
});

function rewriteCrc(b,file){
  const {local,entry,payload,data}=file,checksum=crc(b.subarray(payload,payload+data.length));
  b.writeUInt32LE(checksum,local+14);b.writeUInt32LE(checksum,entry+16);
}
test('M457 bounded parser rejects bad ZIP ranges, names, CRC and unbounded input',async()=>{
  const p=await prepareHybridReceiving(proof('guide'),clock('guide'),accepted);
  const original=Buffer.from(copyHybridReceivingPacket(p,'A'));
  const bits=readZip(original),m=bits['01-bed.mid'];
  const badCrc=Buffer.from(original);badCrc[m.payload+15]^=1;
  const differentName=Buffer.from(original);differentName[m.local+30]=88;differentName[m.entry+46]=88;
  const badOffset=Buffer.from(original);badOffset.writeUInt32LE(m.local+1,m.entry+42);
  const badLength=Buffer.from(original);badLength.writeUInt32LE(0xffffffff,m.local+18);
  const badMode=Buffer.from(original);badMode.writeUInt16LE(8,m.local+8);badMode.writeUInt16LE(8,m.entry+10);
  for(const bytes of [null,new ArrayBuffer(200),new Uint8Array(192*1024+1),original.subarray(0,-1),
    Buffer.concat([original,Buffer.from([0])]),badCrc,differentName,badOffset,badLength,badMode]){
    assert.equal(inspectHybridReceivingPacket(bytes),null);
  }
});

test('M457 rejects invalid inner MIDI, WAV and manifest even after fresh valid CRCs',async()=>{
  const p=await prepareHybridReceiving(proof('transfer'),clock('transfer','960-scaled'),accepted);
  const original=Buffer.from(copyHybridReceivingPacket(p,'B')),f=readZip(original);
  const midi=f['01-bed.mid'],wav=f['02-r2-take.wav'],manifest=f['manifest.json'];
  function changed(file,action){
    const b=Buffer.from(original);action(b,file.payload,file.data.length);rewriteCrc(b,file);
    readZip(b);
    assert.equal(inspectHybridReceivingPacket(b),null);
  }
  changed(midi,(b,p)=>b.writeUInt16BE(1,p+8)); // not Type 0
  changed(midi,(b,p)=>b.writeUInt16BE(240,p+12)); // unsupported division
  changed(midi,(b,p)=>{b[p+22]=128;b[p+23]=0;}); // noncanonical VLQ
  changed(midi,(b,p)=>{b[p+30]=128;b[p+32]=0;}); // first voice event is unmatched off
  changed(midi,(b,p)=>{b[p+35]=b[p+31];}); // overlapping key
  changed(midi,(b,p,n)=>{b[p+n-2]=1;}); // not EOT
  changed(wav,(b,p)=>b.writeUInt32LE(44100,p+24));
  changed(wav,(b,p)=>b.writeUInt32LE(18,p+40));
  changed(manifest,(b,p)=>{b[p]=0xff;}); // valid ZIP CRC, invalid manifest UTF-8
});
