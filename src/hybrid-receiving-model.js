// Read only the three small, app-created archives in the receiving exercise.
// This is not a general file importer, a DAW decoder, or a learner-file API.
import {createHybridDeliveryArchive} from './hybrid-delivery-model.js';
import {inspectDualClock} from './dual-clock-model.js';
import {renderOverdubSamples} from './overdub-handoff-audio.js';

const IDS=Object.freeze(['A','B','C']);
const AXES=Object.freeze(['midi','audio']);
const KEYS=Object.freeze(IDS.flatMap(id=>AXES.map(axis=>id+'-'+axis)));
const NAMES=Object.freeze(['01-bed.mid','02-r2-take.wav','manifest.json']);
const MAX_ARCHIVE=192*1024,MAX_FRAMES=84000,RATE=48000,FLAG_UTF8=0x800;
const text=new TextDecoder('utf-8',{fatal:true});
const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const same=(a,b)=>a.length===b.length&&a.every((v,k)=>v===b[k]);
const tag=(b,offset,s)=>b.subarray(offset,offset+s.length).length===s.length&&
  Array.from(s).every((c,i)=>b[offset+i]===c.charCodeAt(0));
const requireValue=ok=>{if(!ok)throw new TypeError('Unexpected internal receiving bytes');};
const crcTable=Uint32Array.from({length:256},(_,index)=>{
  for(let bit=0;bit<8;bit++)index=(index&1)?0xedb88320^(index>>>1):index>>>1;
  return index>>>0;
});
function crc32(bytes) {
  let state=0xffffffff;
  for(const b of bytes) state=crcTable[(state^b)&255]^(state>>>8);
  return (state^0xffffffff)>>>0;
}

function readArchive(bytes) {
  requireValue(bytes instanceof Uint8Array&&bytes.length>=22&&bytes.length<=MAX_ARCHIVE);
  const d=view(bytes),end=bytes.length-22;
  const u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
  requireValue(u32(end)===0x06054b50&&u16(end+4)===0&&u16(end+6)===0&&
    u16(end+8)===NAMES.length&&u16(end+10)===NAMES.length&&u16(end+20)===0);
  const cd=u32(end+16);
  requireValue(cd<=end&&u32(end+12)===end-cd);
  const files=[];
  let local=0,dir=cd;
  for(const name of NAMES){
    requireValue(dir+46+name.length<=end&&local+30+name.length<=cd);
    requireValue(u32(dir)===0x02014b50&&u32(local)===0x04034b50);
    const size=u32(dir+20),checksum=u32(dir+16);
    requireValue(u16(dir+6)===20&&u16(dir+8)===FLAG_UTF8&&u16(dir+10)===0&&
      u16(dir+28)===name.length&&u16(dir+30)===0&&u16(dir+32)===0&&u16(dir+34)===0&&
      u32(dir+24)===size&&u32(dir+42)===local&&tag(bytes,dir+46,name));
    requireValue(u16(local+4)===20&&u16(local+6)===FLAG_UTF8&&u16(local+8)===0&&
      u16(local+10)===u16(dir+12)&&u16(local+12)===u16(dir+14)&&
      u32(local+14)===checksum&&u32(local+18)===size&&u32(local+22)===size&&
      u16(local+26)===name.length&&u16(local+28)===0&&tag(bytes,local+30,name));
    const from=local+30+name.length;
    requireValue(size>0&&size<=cd-from);
    const payload=bytes.subarray(from,from+size);
    requireValue(crc32(payload)===checksum);
    files.push(payload);
    local=from+size;dir+=46+name.length;
  }
  requireValue(dir===end&&local===cd);
  return files;
}

// Rebuild just the two generated foils under the exact same three names and
// with fresh ZIP CRCs. A good checksum verifies bytes, not a musical fit.
function writeArchive(files) {
  const names=NAMES.map(ascii);
  const directorySize=names.reduce((n,v)=>n+46+v.length,0);
  const boundary=files.reduce((n,v,i)=>n+30+names[i].length+v.length,0);
  requireValue(boundary+directorySize+22<=MAX_ARCHIVE);
  const bytes=new Uint8Array(boundary+directorySize+22),d=view(bytes);
  const w16=(i,n)=>d.setUint16(i,n,true),w32=(i,n)=>d.setUint32(i,n,true);
  let local=0,dir=boundary;
  for(let i=0;i<NAMES.length;i++){
    const name=names[i],contents=files[i],length=contents.length,checksum=crc32(contents);
    w32(local,0x04034b50);w16(local+4,20);w16(local+6,FLAG_UTF8);w16(local+12,0x21);
    w32(local+14,checksum);w32(local+18,length);w32(local+22,length);w16(local+26,name.length);
    bytes.set(name,local+30);bytes.set(contents,local+30+name.length);
    w32(dir,0x02014b50);w16(dir+4,20);w16(dir+6,20);w16(dir+8,FLAG_UTF8);w16(dir+14,0x21);
    w32(dir+16,checksum);w32(dir+20,length);w32(dir+24,length);w16(dir+28,name.length);w32(dir+42,local);
    bytes.set(name,dir+46);
    local+=30+name.length+length;dir+=46+name.length;
  }
  w32(dir,0x06054b50);w16(dir+8,NAMES.length);w16(dir+10,NAMES.length);
  w32(dir+12,directorySize);w32(dir+16,boundary);
  return bytes;
}

const order=(a,b)=>a.startFrame-b.startFrame||a.midi-b.midi||a.endFrame-b.endFrame;
function readMidi(bytes) {
  requireValue(bytes.length>=30&&bytes.length<=512&&tag(bytes,0,'MThd')&&tag(bytes,14,'MTrk'));
  const d=view(bytes),ppq=d.getUint16(12);
  requireValue(d.getUint32(4)===6&&d.getUint16(8)===0&&d.getUint16(10)===1&&
    (ppq===480||ppq===960)&&d.getUint32(18)===bytes.length-22);
  let i=22,tick=0,tempo=null,eotFrame=null,events=0;
  const active=new Map(),notes=[];
  const next=()=>{requireValue(i<bytes.length);return bytes[i++];};
  function vlq(){
    let n=0;
    for(let k=0;k<4;k++){
      const v=next();
      requireValue(k!==0||v!==128);
      n=n*128+(v&127);
      if(v<128)return n;
    }
    throw new TypeError('Unbounded delta');
  }
  function frames(value){
    const n=value*tempo*RATE/(ppq*1000000);
    requireValue(Number.isSafeInteger(n)&&n>=0&&n<=2*MAX_FRAMES);
    return n;
  }
  while(i<bytes.length){
    tick+=vlq();requireValue(tick<=5760);
    const status=next();
    if(status===255){
      const kind=next(),length=vlq();
      if(kind===0x51){
        requireValue(tempo===null&&tick===0&&events===0&&length===3);
        tempo=next()*65536+next()*256+next();
        requireValue(tempo===500000||tempo===600000);
      }else{
        requireValue(kind===0x2f&&tempo!==null&&length===0&&i===bytes.length&&active.size===0&&events===20);
        eotFrame=frames(tick);
      }
    }else{
      requireValue(tempo!==null&&(status===0x90||status===0x80)&&++events<=20);
      const midi=next(),velocity=next(),at=frames(tick);
      requireValue(midi<=127);
      if(status===0x90){
        requireValue(velocity===64&&!active.has(midi));
        active.set(midi,at);
      }else{
        const startFrame=active.get(midi);
        requireValue(velocity===0&&startFrame!==undefined&&startFrame<at);
        notes.push(Object.freeze({midi,startFrame,endFrame:at}));
        active.delete(midi);
      }
    }
  }
  requireValue(eotFrame!==null&&notes.length===10);
  return Object.freeze({ppq,tempo,eotFrame,notes:Object.freeze(notes.sort(order))});
}

function readWave(bytes) {
  requireValue(bytes.length>=46&&bytes.length<=44+MAX_FRAMES*2&&(bytes.length-44)%2===0&&
    tag(bytes,0,'RIFF')&&tag(bytes,8,'WAVE')&&tag(bytes,12,'fmt ')&&tag(bytes,36,'data'));
  const d=view(bytes),u16=i=>d.getUint16(i,true),u32=i=>d.getUint32(i,true);
  requireValue(u32(4)===bytes.length-8&&u32(16)===16&&u16(20)===1&&u16(22)===1&&
    u32(24)===RATE&&u32(28)===RATE*2&&u16(32)===2&&u16(34)===16&&u32(40)===bytes.length-44);
  const frames=(bytes.length-44)/2;
  let firstNonzero=null,lastNonzero=null;
  for(let frame=0;frame<frames;frame++){
    if(d.getInt16(44+frame*2,true)!==0){
      if(firstNonzero===null)firstNonzero=frame;
      lastNonzero=frame;
    }
  }
  return Object.freeze({rate:RATE,frames,firstNonzero,lastNonzero});
}

function decodePacket(bytes) {
  const files=readArchive(bytes);
  requireValue(files[2].length<=4096);
  const manifest=JSON.parse(text.decode(files[2]));
  requireValue(manifest?.schema==='overtone.hybrid-delivery.v1');
  return {files,manifest,readout:Object.freeze({
    midi:readMidi(files[0]),audio:readWave(files[1]),
    manifestByteLength:files[2].length,archiveByteLength:bytes.length,
  })};
}

// Structural readout only: an internally valid foil must parse successfully.
// Exposing this pure bounded decoder allows negative tests without I/O.
export function inspectHybridReceivingPacket(bytes) {
  try{return decodePacket(bytes).readout;}
  catch{return null;}
}

function canonicalWaveMatches(bytes,s){
  const generated=renderOverdubSamples({frames:s.frames,events:s.take});
  const d=view(bytes);
  return bytes.length===44+s.frames*2&&generated.length===s.frames&&
    generated.every((sample,i)=>d.getInt16(44+2*i,true)===Math.round(sample*32768));
}
const notesMatch=(a,b)=>a.length===b.length&&a.every((n,i)=>
  n.midi===b[i].midi&&n.startFrame===b[i].startFrame&&n.endFrame===b[i].endFrame);
const internal=new WeakMap();

export async function prepareHybridReceiving(proof,clockDraft,deliveryDraft){
  try{
    // The exporter validates payload/authorization-like facts; the host still
    // owns current trusted lease semantics. Capture the canonical clock before
    // the async byte copy so later caller edits cannot change the reference.
    const archive=createHybridDeliveryArchive(proof,clockDraft,deliveryDraft);
    if(!archive||archive.blob.size>MAX_ARCHIVE)return null;
    const canonical=inspectDualClock(proof,clockDraft);
    if(!canonical||!['guide','transfer'].includes(canonical.caseId))return null;
    const {caseId,ppq,tempo,rate,frames,bed,take}=canonical;
    const expectedNotes=Object.freeze(bed.map(({midi,at,length})=>Object.freeze({
      midi,startFrame:at,endFrame:at+length,
    })).sort(order));
    const firstTakeFrame=Math.min(...take.map(e=>e.at)),takeEndFrame=Math.max(...take.map(e=>e.at+e.length));
    const baseBytes=new Uint8Array(await archive.blob.arrayBuffer());
    const base=decodePacket(baseBytes),m=base.manifest,[midi,wave,manifest]=base.files;
    requireValue(JSON.stringify(m)===JSON.stringify(archive.manifest)&&
      m.caseId===caseId&&m.ppq===ppq&&m.tempo===tempo&&m.rate===rate&&m.frames===frames&&
      m.originFrame===0&&m.endFrameExclusive===frames&&m.firstTakeFrame===firstTakeFrame&&m.takeEndFrame===takeEndFrame&&
      m.noteCount===expectedNotes.length&&m.midiEndTick*tempo*rate===frames*ppq*1000000&&
      JSON.stringify(m.takeEvents)===JSON.stringify(take.map(({midi,at,length})=>({midi,at,length})))&&
      m.files?.length===2&&m.files[0]?.file===NAMES[0]&&m.files[0]?.byteLength===midi.length&&
      m.files[1]?.file===NAMES[1]&&m.files[1]?.byteLength===wave.length);
    requireValue(base.readout.midi.ppq===ppq&&base.readout.midi.tempo===tempo&&
      base.readout.midi.eotFrame===frames&&notesMatch(base.readout.midi.notes,expectedNotes)&&
      base.readout.audio.frames===frames&&canonicalWaveMatches(wave,canonical));
    const session=Object.freeze({caseId,ppq,tempo,rate,frames,firstTakeFrame,takeEndFrame,notes:expectedNotes,
      firstNonzero:base.readout.audio.firstNonzero,lastNonzero:base.readout.audio.lastNonzero,manifestByteLength:manifest.length});

    const switched=midi.slice();
    view(switched).setUint16(12,ppq===480?960:480);
    const trimmed=new Uint8Array(44+2*(frames-firstTakeFrame));
    trimmed.set(wave.subarray(0,44));trimmed.set(wave.subarray(44+2*firstTakeFrame),44);
    const w=view(trimmed);
    w.setUint32(4,trimmed.length-8,true);w.setUint32(40,trimmed.length-44,true);
    const midiFoil=writeArchive([switched,wave,manifest]),audioFoil=writeArchive([midi,trimmed,manifest]);
    const ordered=caseId==='guide'?[baseBytes,midiFoil,audioFoil]:[audioFoil,baseBytes,midiFoil];
    const checks={};
    const packets=Object.freeze(ordered.map((bytes,i)=>{
      const {files,readout}=decodePacket(bytes),id=IDS[i];
      requireValue(same(files[2],manifest));
      checks[id+'-midi']=readout.midi.eotFrame===frames&&readout.midi.tempo===tempo&&
        notesMatch(readout.midi.notes,expectedNotes);
      checks[id+'-audio']=readout.audio.rate===rate&&readout.audio.frames===frames&&same(files[1].subarray(44),wave.subarray(44));
      return Object.freeze({id,...readout});
    }));
    // These are exercise witnesses, not their answer key. Reject authored
    // drift if a foil ceases to differ in just one domain.
    const counts={both:0,midi:0,audio:0,neither:0};
    for(const id of IDS){
      const midiMatch=checks[id+'-midi'],audioMatch=checks[id+'-audio'];
      if(midiMatch&&audioMatch)counts.both++;
      else if(midiMatch)counts.midi++;
      else if(audioMatch)counts.audio++;
      else counts.neither++;
    }
    requireValue(counts.both===1&&counts.midi===1&&counts.audio===1&&counts.neither===0);
    const prepared=Object.freeze({session,packets});
    internal.set(prepared,{ordered,checks:Object.freeze(checks)});
    return prepared;
  }catch{return null;}
}

export const emptyHybridReceivingDraft=()=>Object.fromEntries(KEYS.map(k=>[k,null]));

export function gradeHybridReceiving(prepared,draft) {
  const data=internal.get(prepared);
  const checks={},feedback={};
  let complete=!!data;
  for(const key of KEYS){
    const value=draft?.[key],known=value==='match'||value==='mismatch';
    if(!known)complete=false;
    checks[key]=!!data&&known&&(value==='match')===data.checks[key];
    const midi=key.endsWith('-midi');
    feedback[key]=!data?'需要当前有效的交班收件包。':!known?'先写入对照判断。':
      data.checks[key]?(midi?'解析后的音符位置与 MIDI 终点都符合参考。':'采样窗与 PCM 内容均符合参考。'):
      (midi?'解析后的音符位置或 MIDI 终点与共同时间窗不符。':'实际 PCM 采样窗或内容与共同原点参考不符。');
  }
  return {complete,passed:complete&&Object.values(checks).every(Boolean),checks,feedback};
}

export function copyHybridReceivingPacket(prepared,id) {
  const i=IDS.indexOf(id),data=internal.get(prepared);
  return data&&i>=0?data.ordered[i].slice():null;
}
