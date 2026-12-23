// M456: deterministic local exercise files. The mounted UI owns liveness;
// this module validates content and rebuilds from authored course events.
import {gradeDualClock,inspectDualClock} from './dual-clock-model.js';
import {renderOverdubSamples} from './overdub-handoff-audio.js';
import {OVERDUB_RATE} from './overdub-handoff-model.js';

const MIDI_ENDS=['session-end','last-note'];
const AUDIO_ORIGINS=['session-zero','trim-leading'];
const METHODS=['event-reading','native-audio'];
const NAMES=['01-bed.mid','02-r2-take.wav','manifest.json'];
const ascii=s=>Array.from(s,c=>c.charCodeAt(0));
const bigEndian=(n,k)=>Array.from({length:k},(_,i)=>Math.floor(n/256**(k-i-1))%256);
const toFrames=(tick,tempo,ppq)=>tick*tempo*OVERDUB_RATE/(ppq*1000000);

export const emptyHybridDeliveryDraft=()=>({midiEnd:null,audioOrigin:null});

function validRecord(x) {
  return x && typeof x==='object' && !Array.isArray(x);
}
function snapshotEvents(rows) {
  if (!Array.isArray(rows) || rows.length>30) return null;
  return Array.from(rows,x=>{
    if (!validRecord(x)) return null;
    const {track,midi,at,length}=x;
    return {track,midi,at,length};
  });
}
function session(proof,clockDraft) {
  if (!validRecord(proof) || !validRecord(clockDraft)) return null;
  // Read each supplied field once. Neither snapshot events nor caller
  // metadata are used to synthesize the files without canonical validation.
  const {caseId,revision,bundle,permission,placement,method,rate,frames,bed,take}=proof;
  if (!METHODS.includes(method)) return null;
  const checked={caseId,revision,bundle,permission,placement,method,rate,frames,
    bed:snapshotEvents(bed),take:snapshotEvents(take)};
  const draft={tempo:clockDraft.tempo,division:clockDraft.division,take:clockDraft.take};
  if (!gradeDualClock(checked,draft).passed) return null;
  const canonical=inspectDualClock(checked,draft);
  if (!canonical || canonical.rate!==OVERDUB_RATE || ![480,960].includes(canonical.ppq)) return null;
  const {bedTicks,tempo,ppq}=canonical;
  const sessionEndTick=canonical.frames*1000000*ppq/(OVERDUB_RATE*tempo);
  const lastNoteTick=Math.max(...bedTicks.map(e=>e.tick+e.length));
  const firstTakeFrame=Math.min(...canonical.take.map(e=>e.at));
  const takeEndFrame=Math.max(...canonical.take.map(e=>e.at+e.length));
  if (!Number.isSafeInteger(sessionEndTick) || sessionEndTick<lastNoteTick ||
      firstTakeFrame<0 || takeEndFrame>canonical.frames) return null;
  return {canonical,sessionEndTick,lastNoteTick,firstTakeFrame,takeEndFrame,placement,method};
}
function deliveryChoices(draft) {
  return {midiEnd:draft?.midiEnd,audioOrigin:draft?.audioOrigin};
}

export function inspectHybridDelivery(proof,clockDraft,draft) {
  const s=session(proof,clockDraft);
  if (!s) return null;
  const {caseId,tempo,ppq,rate,frames}=s.canonical;
  const {midiEnd,audioOrigin}=deliveryChoices(draft);
  const midiEndTick=midiEnd==='session-end'?s.sessionEndTick:midiEnd==='last-note'?s.lastNoteTick:null;
  const audioOriginFrame=audioOrigin==='session-zero'?0:audioOrigin==='trim-leading'?s.firstTakeFrame:null;
  const midiEndFrame=midiEndTick===null?null:toFrames(midiEndTick,tempo,ppq);
  return Object.freeze({caseId,tempo,ppq,rate,frames,
    sessionEndTick:s.sessionEndTick,lastNoteTick:s.lastNoteTick,firstTakeFrame:s.firstTakeFrame,takeEndFrame:s.takeEndFrame,
    midiEndTick,midiEndFrame,audioOriginFrame,audioFrames:audioOriginFrame===null?null:frames-audioOriginFrame});
}
function grade(s,{midiEnd,audioOrigin}) {
  const knownEnd=MIDI_ENDS.includes(midiEnd),knownOrigin=AUDIO_ORIGINS.includes(audioOrigin);
  const checks={midiEnd:!!s&&midiEnd==='session-end',audioOrigin:!!s&&audioOrigin==='session-zero'};
  return {complete:!!s&&knownEnd&&knownOrigin,passed:checks.midiEnd&&checks.audioOrigin,checks,
    feedback:{
      midiEnd:!s?'需要当前有效的双时钟草稿。':!knownEnd?'先写入 MIDI 文件终点。':checks.midiEnd
        ?'终点保留到共同成品末帧。':'最后一音结束不等于文件结束；共同时间轴仍有尾部静默。',
      audioOrigin:!s?'需要当前有效的双时钟草稿。':!knownOrigin?'先写入叠录文件原点。':checks.audioOrigin
        ?'保持共同零点及完整采样窗。':'裁去前段会令文件重新从片段开始；放入共同零点时会提前响起。',
    }};
}
export function gradeHybridDelivery(proof,clockDraft,draft) {
  return grade(session(proof,clockDraft),deliveryChoices(draft));
}

function vlq(n) {
  if (!Number.isSafeInteger(n) || n<0 || n>0xfffffff) throw new RangeError('Invalid MIDI delta');
  const bytes=[n%128];
  for (n=Math.floor(n/128);n;n=Math.floor(n/128)) bytes.unshift((n%128)|128);
  return bytes;
}
function smf(s) {
  const {tempo,ppq,bedTicks}=s.canonical;
  const rows=[];
  for (const {midi,tick,length} of bedTicks) {
    if (!Number.isSafeInteger(tick) || tick<0 || !Number.isSafeInteger(length) || length<1 ||
        !Number.isInteger(midi) || midi<0 || midi>127 || tick+length>s.sessionEndTick)
      throw new TypeError('Invalid MIDI event');
    rows.push([tick,0x90,midi,64],[tick+length,0x80,midi,0]);
  }
  // For ties, emit note-offs before note-ons, then keys in ascending order.
  rows.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
  const track=[0,0xff,0x51,3,...bigEndian(tempo,3)],active=new Set();
  let prior=0;
  for (const [tick,status,midi,velocity] of rows) {
    if (status===0x90) {
      if (active.has(midi)) throw new TypeError('Overlapping MIDI key');
      active.add(midi);
    } else if (!active.delete(midi)) throw new TypeError('Unmatched MIDI note-off');
    track.push(...vlq(tick-prior),status,midi,velocity);
    prior=tick;
  }
  if (active.size) throw new TypeError('Unclosed MIDI key');
  track.push(...vlq(s.sessionEndTick-prior),0xff,0x2f,0);
  return Uint8Array.from([...ascii('MThd'),...bigEndian(6,4),0,0,0,1,...bigEndian(ppq,2),
    ...ascii('MTrk'),...bigEndian(track.length,4),...track]);
}

function wave(s) {
  const {rate,frames,take}=s.canonical;
  const pcm=renderOverdubSamples({frames,events:take});
  const wav=new Uint8Array(44+frames*2),d=new DataView(wav.buffer);
  const tag=(o,t)=>wav.set(ascii(t),o);
  tag(0,'RIFF');d.setUint32(4,wav.length-8,true);tag(8,'WAVE');tag(12,'fmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
  tag(36,'data');d.setUint32(40,frames*2,true);
  for (let i=0;i<frames;i++) {
    const q=Math.round(pcm[i]*32768);
    if (!Number.isInteger(q) || q< -32768 || q>32767) throw new RangeError('Unclipped signed PCM16 required');
    d.setInt16(44+i*2,q,true);
  }
  return wav;
}

const crcTable=Uint32Array.from({length:256},(_,k)=>{
  for (let n=0;n<8;n++) k=k&1?(k>>>1)^0xedb88320:k>>>1;
  return k>>>0;
});
function crc32(bytes) {
  let s=0xffffffff;
  for (const x of bytes) s=(s>>>8)^crcTable[(s^x)&255];
  return (s^0xffffffff)>>>0;
}
function record(len,magic) {
  const data=new Uint8Array(len),d=new DataView(data.buffer);
  d.setUint32(0,magic,true);
  return {data,u16:(o,n)=>d.setUint16(o,n,true),u32:(o,n)=>d.setUint32(o,n,true)};
}
// Fixed ZIP entries only: stored (uncompressed) contents, DOS date 1980-01-01,
// no ambient clock, path, or data-descriptor dependency.
function archive(payloads) {
  const local=[],central=[];
  let offset=0,centralBytes=0;
  for (let i=0;i<NAMES.length;i++) {
    const p=payloads[i],name=Uint8Array.from(ascii(NAMES[i])),crc=crc32(p);
    const h=record(30,0x04034b50);
    h.u16(4,20);h.u16(6,0x800);h.u16(12,0x21);h.u32(14,crc);
    h.u32(18,p.length);h.u32(22,p.length);h.u16(26,name.length);
    local.push(h.data,name,p);
    const c=record(46,0x02014b50);
    c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,0x21);c.u32(16,crc);
    c.u32(20,p.length);c.u32(24,p.length);c.u16(28,name.length);c.u32(42,offset);
    central.push(c.data,name);
    offset+=30+name.length+p.length;centralBytes+=46+name.length;
  }
  const e=record(22,0x06054b50);
  e.u16(8,NAMES.length);e.u16(10,NAMES.length);e.u32(12,centralBytes);e.u32(16,offset);
  return new Blob([...local,...central,e.data],{type:'application/zip'});
}

export function createHybridDeliveryArchive(proof,clockDraft,draft) {
  const s=session(proof,clockDraft);
  if (!grade(s,deliveryChoices(draft)).passed) return null;
  const {caseId,tempo,ppq,rate,frames,bedTicks,take}=s.canonical;
  const midi=smf(s),wav=wave(s);
  const takeEvents=Object.freeze(take.map(({midi,at,length})=>Object.freeze({midi,at,length})));
  const files=Object.freeze([
    Object.freeze({role:'editable-bed-midi',file:NAMES[0],byteLength:midi.length}),
    Object.freeze({role:'approved-r2-pcm',file:NAMES[1],byteLength:wav.length}),
  ]);
  const manifest=Object.freeze({schema:'overtone.hybrid-delivery.v1',caseId,revision:'r2',
    placement:s.placement,permission:'handoff',bundle:'both',upstreamMethod:s.method,
    tempo,ppq,rate,channels:1,bitsPerSample:16,encoding:'pcm-s16le',originFrame:0,frames,endFrameExclusive:frames,
    midiEndTick:s.sessionEndTick,lastNoteTick:s.lastNoteTick,noteCount:bedTicks.length,
    firstTakeFrame:s.firstTakeFrame,takeEndFrame:s.takeEndFrame,takeEvents,files});
  const json=new TextEncoder().encode(JSON.stringify(manifest,null,2)+'\n');
  const filename='overtone-hybrid-delivery-'+caseId+'-r2-'+ppq+'ppq.zip';
  return Object.freeze({blob:archive([midi,wav,json]),filename,manifest});
}
