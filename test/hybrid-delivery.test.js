import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {overdubReceipt} from '../src/overdub-handoff-model.js';
import {
  emptyHybridDeliveryDraft,inspectHybridDelivery,gradeHybridDelivery,createHybridDeliveryArchive,
} from '../src/hybrid-delivery-model.js';

// Literal independent authored references. Take frame positions are after
// the previously approved overall R2 move, not the old file's local times.
const fixture={
  guide:{tempo:500000,frames:72000,move:960,framesPerTick:50,endTick:1440,
    midi:[48,55,53,57,55,59,48,55,48,60],
    take:[[12096,7300,72],[23880,7800,74],[36220,6200,76],[48000,8400,67]],
    midiCRC:[0x95fd55e6,0x64a1ade0],wavCRC:0x02baca03,first:12097,last:56399,
    wavHash:'d87ab5e2c4dcf59f71864f816b162e2183ed9f50f713944db3e58e635c9c985b'},
  transfer:{tempo:600000,frames:84000,move:-720,framesPerTick:60,endTick:1400,
    midi:[52,59,48,55,50,57,52,59,52,64],
    take:[[14280,8560,67],[29040,7120,66],[43116,8280,64],[57720,9600,71]],
    midiCRC:[0x6e9dc582,0xc1614d56],wavCRC:0xb9570d06,first:14281,last:67319,
    wavHash:'ae3840ac6f689a5112570e17aac48e02b4017206033dda421fda1967ed3666dd'},
};
const starts=[0,0,240,240,480,480,720,720,960,960];
const lengths=[192,192,192,192,192,192,192,192,240,240];
const methods=['event-reading','native-audio'];
const divisions=['480','960-scaled'];
const names=['01-bed.mid','02-r2-take.wav','manifest.json'];
const accepted=Object.freeze({midiEnd:'session-end',audioOrigin:'session-zero'});
const clock=(id,division='480')=>({tempo:fixture[id].tempo,division,take:'preserve'});
const proof=(id,method='event-reading')=>({
  ...overdubReceipt(id,{revision:'r2',bundle:'both',permission:'handoff',placement:fixture[id].move}),method,
});
const crc32=bytes=>{
  let crc=0xffffffff;
  for (const b of bytes) {
    crc^=b;
    for (let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
};

function parseZip(bytes) {
  const e=bytes.length-22,u16=i=>bytes.readUInt16LE(i),u32=i=>bytes.readUInt32LE(i);
  assert.equal(u32(e),0x06054b50);
  assert.deepEqual([u16(e+4),u16(e+6),u16(e+8),u16(e+10),u16(e+20)],[0,0,3,3,0]);
  const central=u32(e+16);
  assert.equal(central+u32(e+12),e);
  let c=central,stream=0;
  const parts=new Map();
  for (const expected of names) {
    assert.equal(u32(c),0x02014b50);
    assert.deepEqual([u16(c+4),u16(c+6),u16(c+8),u16(c+10),u16(c+12),u16(c+14),
      u16(c+30),u16(c+32),u16(c+34),u32(c+42)],
      [20,20,0x800,0,0,33,0,0,0,stream]);
    const nameSize=u16(c+28),size=u32(c+24),crc=u32(c+16);
    assert.equal(u32(c+20),size);
    const name=bytes.toString('utf8',c+46,c+46+nameSize);
    assert.equal(name,expected);
    assert.equal(u32(stream),0x04034b50);
    assert.deepEqual([u16(stream+4),u16(stream+6),u16(stream+8),u16(stream+10),u16(stream+12),
      u32(stream+14),u32(stream+18),u32(stream+22),u16(stream+26),u16(stream+28)],
      [20,0x800,0,0,33,crc,size,size,nameSize,0]);
    const offset=stream+30+nameSize;
    assert.equal(bytes.toString('utf8',stream+30,offset),name);
    assert.ok(offset+size<=central);
    const payload=bytes.subarray(offset,offset+size);
    assert.equal(crc32(payload),crc);
    parts.set(name,payload);
    c+=46+nameSize;stream=offset+size;
  }
  assert.equal(stream,central);
  assert.equal(c,e);
  return parts;
}

function readMidi(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'MThd');
  assert.deepEqual([bytes.readUInt32BE(4),bytes.readUInt16BE(8),bytes.readUInt16BE(10)],[6,0,1]);
  const ppq=bytes.readUInt16BE(12);
  assert.ok([480,960].includes(ppq));
  assert.equal(bytes.toString('ascii',14,18),'MTrk');
  const trackLength=bytes.readUInt32BE(18);
  assert.equal(trackLength,bytes.length-22);
  let cursor=22,tick=0,tempo=null,endTick=null;
  const open=new Map(),events=[],notes=[];
  const read=()=>{
    assert.ok(cursor<bytes.length,'unexpected track EOF');
    return bytes[cursor++];
  };
  const variable=()=>{
    const first=read();
    let value=first&127,last=first,count=1;
    assert.notEqual(first,128,'unnecessary leading VLQ group');
    while (last&128) {
      assert.ok(count++<4,'VLQ exceeds four bytes');
      last=read();value=value*128+(last&127);
    }
    return value;
  };
  while (cursor<bytes.length) {
    tick+=variable();
    const op=read();
    if (op===0xff) {
      const type=read(),size=variable();
      if (type===0x51) {
        assert.deepEqual([tempo,tick,size,events.length],[null,0,3,0]);
        tempo=(read()<<16)+(read()<<8)+read();
      } else {
        assert.equal(type,0x2f);
        assert.equal(size,0);
        assert.equal(open.size,0);
        assert.equal(cursor,bytes.length);
        endTick=tick;
      }
    } else {
      assert.ok(tempo!==null);
      const key=read(),velocity=read();
      assert.ok(key<128);
      if (op===0x90) {
        assert.equal(velocity,64);
        assert.ok(!open.has(key));
        open.set(key,tick);
      } else {
        assert.equal(op,0x80);
        assert.equal(velocity,0);
        assert.ok(open.has(key));
        notes.push([open.get(key),tick-open.get(key),key]);
        open.delete(key);
      }
      events.push([tick,op,key,velocity]);
    }
  }
  assert.ok(tempo!==null && endTick!==null);
  assert.equal(events.length,20);
  assert.equal(notes.length,10);
  assert.equal(open.size,0);
  return {trackLength,tempo,ppq,endTick,notes,events};
}

function readWave(wav,frames) {
  const u16=i=>wav.readUInt16LE(i),u32=i=>wav.readUInt32LE(i);
  assert.equal(wav.length,44+2*frames);
  assert.deepEqual([wav.toString('ascii',0,4),wav.toString('ascii',8,16),wav.toString('ascii',36,40)],
    ['RIFF','WAVEfmt ','data']);
  assert.deepEqual([u32(4),u32(16),u16(20),u16(22),u32(24),u32(28),u16(32),u16(34),u32(40)],
    [wav.length-8,16,1,1,48000,96000,2,16,frames*2]);
  return Int16Array.from({length:frames},(_,i)=>wav.readInt16LE(44+2*i));
}
function expectedPcm(c) {
  const pcm=new Float32Array(c.frames);
  for (const [at,len,key] of c.take) {
    const radians=Math.PI*440*2**((key-69)/12)/24000;
    for (let i=0;i<len;i++) {
      const sine=Math.sin(radians*i),cosine=Math.cos(radians*i);
      const gain=i<96?i/96:i>len-240?(len-i)/240:1;
      const overtone=.56*sine*cosine+.11*sine*(3-4*sine*sine);
      pcm[at+i]+=gain*.14*(sine+overtone);
    }
  }
  return Int16Array.from(pcm,x=>Math.round(x*32768));
}
const packBytes=async pack=>Buffer.from(await pack.blob.arrayBuffer());

test('M456 empty draft keeps both unknown boundaries independent of an actual zero frame',()=>{
  const a=emptyHybridDeliveryDraft(),b=emptyHybridDeliveryDraft();
  assert.notEqual(a,b);
  assert.deepEqual(a,{midiEnd:null,audioOrigin:null});
  a.audioOrigin='session-zero';
  const inspect=inspectHybridDelivery(proof('guide'),clock('guide'),a);
  assert.equal(inspect.audioOriginFrame,0);
  assert.equal(inspect.midiEndTick,null);
  assert.equal(inspect.midiEndFrame,null);
  assert.equal(inspectHybridDelivery(proof('guide'),clock('guide'),b).audioOriginFrame,null);
});

test('M456 judges each field independently and rejects all non-passing delivery combinations',()=>{
  let count=0,passed=0,complete=0;
  for (const [id,c] of Object.entries(fixture)) for (const method of methods) for (const division of divisions) {
    const p=proof(id,method),d=clock(id,division),scale=division==='480'?1:2;
    const takeStart=c.take[0][0],takeEnd=c.take.at(-1)[0]+c.take.at(-1)[1];
    for (const midiEnd of [null,'session-end','last-note','trim']) {
      for (const audioOrigin of [null,'session-zero','trim-leading',0]) {
        const delivery={midiEnd,audioOrigin};
        const checks={midiEnd:midiEnd==='session-end',audioOrigin:audioOrigin==='session-zero'};
        const knownEnd=['session-end','last-note'].includes(midiEnd),knownOrigin=['session-zero','trim-leading'].includes(audioOrigin);
        const pass=checks.midiEnd&&checks.audioOrigin,g=gradeHybridDelivery(p,d,delivery);
        assert.deepEqual(g.checks,checks);
        assert.equal(g.complete,knownEnd&&knownOrigin);
        assert.equal(g.passed,pass);
        assert.ok(Object.values(g.feedback).every(s=>typeof s==='string' && s.length>0));
        const v=inspectHybridDelivery(p,d,delivery);
        const origin=!knownOrigin?null:checks.audioOrigin?0:takeStart;
        const endTick=!knownEnd?null:(checks.midiEnd?c.endTick:1200)*scale;
        assert.deepEqual(v,{caseId:id,tempo:c.tempo,ppq:480*scale,rate:48000,frames:c.frames,
          sessionEndTick:c.endTick*scale,lastNoteTick:1200*scale,firstTakeFrame:takeStart,takeEndFrame:takeEnd,
          midiEndTick:endTick,midiEndFrame:knownEnd?endTick*c.framesPerTick/scale:null,
          audioOriginFrame:origin,audioFrames:knownOrigin?c.frames-origin:null});
        assert.ok(Object.isFrozen(v));
        if (!pass) assert.equal(createHybridDeliveryArchive(p,d,delivery),null);
        count++;passed+=Number(pass);complete+=Number(g.complete);
      }
    }
  }
  assert.deepEqual({count,passed,complete},{count:128,passed:8,complete:32});
});

test('M456 refuses noncanonical receipts and incorrect or incomplete upstream clock decisions',()=>{
  const reject=(p,d)=>{
    assert.equal(inspectHybridDelivery(p,d,accepted),null);
    const g=gradeHybridDelivery(p,d,accepted);
    assert.deepEqual([g.complete,g.passed,g.checks],[false,false,{midiEnd:false,audioOrigin:false}]);
    assert.equal(createHybridDeliveryArchive(p,d,accepted),null);
  };
  for (const [id,c] of Object.entries(fixture)) {
    const p=proof(id),d=clock(id);
    for (const q of [null,{},[],{...p,revision:'r1'},{...p,bundle:'bed-only'},{...p,method:'import'},
      {...p,permission:'audition-only'},{...p,placement:c.move+1},{...p,rate:44100},{...p,frames:c.frames-1},
      {...p,bed:p.bed.slice(1)},{...p,take:p.take.slice().reverse()},{...p,take:Array(4)},
      {...p,take:[{...p.take[0],midi:0},...p.take.slice(1)]},
      {...p,take:[{...p.take[0],at:p.take[0].at+1},...p.take.slice(1)]}]) reject(q,d);
    for (const x of [null,[],{}, {...d,tempo:'500000'},{...d,tempo:1100000-c.tempo},{...d,take:'snap'},
      {...d,division:'960-header-only'},{...d,division:480}]) reject(p,x);
  }
});

test('M456 validates single snapshots rather than rereading mutable receipt and clock fields during export',async()=>{
  const current=proof('guide'),counts={tempo:0,placement:0,method:0,takeEvent:0};
  const p={...current,
    get placement(){return ++counts.placement===1?960:9999;},
    get method(){return ++counts.method===1?'event-reading':'not-valid';},
    take:[{...current.take[0],
      get at(){return ++counts.takeEvent===1?12096:0;}},
      ...current.take.slice(1)],
  };
  const d={...clock('guide'),get tempo(){return ++counts.tempo===1?500000:600000;}};
  const actual=createHybridDeliveryArchive(p,d,accepted);
  assert.deepEqual(counts,{tempo:1,placement:1,method:1,takeEvent:1});
  assert.deepEqual(await packBytes(actual),await packBytes(createHybridDeliveryArchive(current,clock('guide'),accepted)));
});

for (const [id,c] of Object.entries(fixture)) {
  test('M456 '+id+': both resolutions and proof methods round-trip exact MIDI timing and every PCM16 sample',async()=>{
    const literalPcm=expectedPcm(c),compare=new Map();
    for (const method of methods) for (const [i,division] of divisions.entries()) {
      const scale=i+1,ppq=480*scale,p=proof(id,method),d=clock(id,division);
      const m=createHybridDeliveryArchive(p,d,accepted);
      assert.equal(m.filename,'overtone-hybrid-delivery-'+id+'-r2-'+ppq+'ppq.zip');
      assert.equal(m.blob.type,'application/zip');
      const bytes=await packBytes(m),files=parseZip(bytes);
      const midi=files.get(names[0]),wav=files.get(names[1]);
      assert.deepEqual([midi.length,crc32(midi),crc32(wav)],[119,c.midiCRC[i],c.wavCRC]);
      assert.equal(createHash('sha256').update(wav).digest('hex'),c.wavHash);
      const mParsed=readMidi(midi),wParsed=readWave(wav,c.frames);
      assert.deepEqual(wParsed,literalPcm);
      assert.equal(wParsed.findIndex(n=>n!==0),c.first);
      assert.equal(wParsed.findLastIndex(n=>n!==0),c.last);
      assert.equal(wParsed.reduce((max,n)=>Math.max(max,Math.abs(n)),0),5100);
      const midiNotes=c.midi.map((note,j)=>[starts[j]*scale,lengths[j]*scale,note]);
      const midiEvents=midiNotes.flatMap(([start,len,note])=>[[start,0x90,note,64],[start+len,0x80,note,0]])
        .sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
      const tickMax=Math.max(...mParsed.notes.map(([at,len])=>at+len));
      const tickFrames=mParsed.tempo*48000/(mParsed.ppq*1000000);
      assert.deepEqual(mParsed,{trackLength:97,tempo:c.tempo,ppq,endTick:c.endTick*scale,notes:midiNotes,events:midiEvents});
      assert.equal(mParsed.endTick*tickFrames,c.frames);
      assert.equal((mParsed.endTick-tickMax)*tickFrames,12000);
      const signalFrames=mParsed.notes.map(([at,len,midi])=>[at*tickFrames,len*tickFrames,midi]);
      assert.deepEqual(signalFrames,c.midi.map((midi,j)=>[starts[j]*c.framesPerTick,lengths[j]*c.framesPerTick,midi]));
      const firstTakeFrame=c.take[0][0],takeEndFrame=c.take.at(-1)[0]+c.take.at(-1)[1];
      const manifest=JSON.parse(files.get(names[2]).toString('utf8'));
      assert.deepEqual(manifest,m.manifest);
      assert.deepEqual(manifest,{schema:'overtone.hybrid-delivery.v1',caseId:id,revision:'r2',
        placement:c.move,permission:'handoff',bundle:'both',upstreamMethod:method,tempo:c.tempo,ppq,rate:48000,
        channels:1,bitsPerSample:16,encoding:'pcm-s16le',originFrame:0,frames:c.frames,endFrameExclusive:c.frames,
        midiEndTick:c.endTick*scale,lastNoteTick:1200*scale,noteCount:10,firstTakeFrame,takeEndFrame,
        takeEvents:c.take.map(([at,length,midi])=>({midi,at,length})),
        files:[{role:'editable-bed-midi',file:names[0],byteLength:midi.length},
          {role:'approved-r2-pcm',file:names[1],byteLength:wav.length}]});
      assert.ok(Object.isFrozen(m.manifest.takeEvents)&&m.manifest.takeEvents.every(Object.isFrozen));
      assert.ok(Object.isFrozen(m.manifest.files)&&m.manifest.files.every(Object.isFrozen));
      compare.set(method+division,{bytes,midi,wav,signalFrames});
    }
    const reference=compare.get('event-reading480');
    for (const [methodDiv,x] of compare) {
      assert.deepEqual(x.wav,reference.wav);
      assert.deepEqual(x.signalFrames,reference.signalFrames);
      if (methodDiv.endsWith('480')) assert.deepEqual(x.midi,reference.midi);
      else assert.notDeepEqual(x.midi,reference.midi);
    }
    assert.notDeepEqual(compare.get('native-audio480').bytes,reference.bytes);
    assert.deepEqual(await packBytes(createHybridDeliveryArchive(proof(id),clock(id),accepted)),reference.bytes);
  });
}

test('M456 independent readers reject malformed ZIP metadata or contents and incomplete MIDI or WAVE',async()=>{
  const bytes=await packBytes(createHybridDeliveryArchive(proof('guide'),clock('guide'),accepted));
  const files=parseZip(bytes);
  const altered=Buffer.from(bytes);
  altered[30+names[0].length+24]^=1;
  assert.throws(()=>parseZip(altered));
  const renamed=Buffer.from(bytes);
  renamed[30]^=1;
  assert.throws(()=>parseZip(renamed));
  const midi=files.get(names[0]),wav=files.get(names[1]);
  assert.throws(()=>readMidi(midi.subarray(0,-1)));
  const invalidVLQ=Buffer.from(midi);invalidVLQ[22]=128;
  assert.throws(()=>readMidi(invalidVLQ));
  const invalidRate=Buffer.from(wav);invalidRate.writeUInt32LE(44100,24);
  assert.throws(()=>readWave(invalidRate,fixture.guide.frames));
});
