// Bounded exchange of one accepted local exercise; no user data, network or DAW project.
import {renderOverdubSamples} from './overdub-handoff-audio.js';
import {renderSendPatchSamples,sendPatchPlan,sendPatchReceipt} from './send-patch-model.js';

const assignments=Object.freeze(['half-dry','wet-return','half-master']);
const alignmentModes=Object.freeze(['session-zero','trim-leading']);
const gainModes=Object.freeze(['preserve','normalize']);
const modalities=Object.freeze(['native-audio','event-reading']);
const entries=Object.freeze([
  Object.freeze({role:'bed',file:'01-bed.wav'}),
  Object.freeze({role:'half-dry',file:'02-half-dry.wav'}),
  Object.freeze({role:'wet-return',file:'03-wet-return.wav'}),
  Object.freeze({role:'half-master',file:'04-half-master.wav'}),
]);
const quantizationScale=32768;
const encoder=new TextEncoder();

function equalOn(actual,expected,keys) {
  return Boolean(actual && keys.every(key=>actual[key]===expected[key]));
}

// Only the UI can establish liveness. Here verify both canonical artifacts and
// rebuild every frame from upstream authored data, not supplied receipt arrays.
function inspect(proof) {
  const overdub=proof?.overdub, patch=proof?.patch;
  if(!overdub||!patch||!modalities.includes(overdub.method)||
    (patch.upstreamMethod!=null && patch.upstreamMethod!==overdub.method)) return null;
  const valid=sendPatchReceipt(overdub,patch.route,patch.modality);
  if(!valid||!equalOn(patch,valid,Object.keys(valid).filter(k=>k!=='unity'&&k!=='half'))||
    !equalOn(patch.unity,valid.unity,Object.keys(valid.unity))||
    !equalOn(patch.half,valid.half,Object.keys(valid.half)))return null;
  const master=sendPatchPlan(overdub,valid.route,.5,'master');
  const wet=sendPatchPlan(overdub,valid.route,.5,'return');
  if(!master||!wet)return null;
  const {caseId,revision,placement,permission,bundle,rate,frames,route,delayFrames,sendLevel,dryCoefficient,wetCoefficient}=master;
  const start=events=>Math.min(...events.map(e=>e.at));
  const end=events=>Math.max(...events.map(e=>e.at+e.length));
  const bedStart=start(master.bedPlan.events),bedEnd=end(master.bedPlan.events);
  const dryStart=start(master.takePlan.events),dryEnd=end(master.takePlan.events);
  const wetStart=dryStart+delayFrames,wetEnd=dryEnd+delayFrames;
  const meta=Object.freeze({caseId,revision,placement,permission,bundle,rate,frames,route,
    method:valid.modality,upstreamMethod:overdub.method,delayFrames,sendLevel,dryCoefficient,wetCoefficient,
    originFrame:0,endFrameExclusive:frames,bedStart,bedEnd,dryStart,dryEnd,wetStart,wetEnd});
  return {meta,master,wet};
}

export const emptyMixExchangeDraft=()=>({dry:null,wet:null,alignment:null,gain:null});
export function inspectMixExchange(proof) {return inspect(proof)?.meta??null;}

function grade(session,draft) {
  const choices={dry:assignments.includes(draft?.dry),wet:assignments.includes(draft?.wet),
    alignment:alignmentModes.includes(draft?.alignment),gain:gainModes.includes(draft?.gain)};
  const checks={dry:!!session&&draft?.dry==='half-dry',wet:!!session&&draft?.wet==='wet-return',
    alignment:!!session&&draft?.alignment==='session-zero',gain:!!session&&draft?.gain==='preserve'};
  const feedback={
    dry:!choices.dry?'请选择要放进干轨槽的信号。':checks.dry?'半位叠录直达轨，不带回声。':
      '干轨只收半位叠录直达；混合成品和回声不替代它。',
    wet:!choices.wet?'请选择要放进湿轨槽的信号。':checks.wet?'单次回声返回轨，不带底轨或直达声。':
      '湿轨只收批准接线的纯回声；不要交直达声或成品混合。',
    alignment:!choices.alignment?'请选择文件原点。':checks.alignment?'四份文件同从 0 帧开始，保留首尾空白。':
      '若分别裁至首音，再按文件头对齐，叠录和回声就会提前。',
    gain:!choices.gain?'请选择电平交接规则。':checks.gain?'保持每轨的批准电平，不做峰值归一化。':
      '单独峰值归一化会改变声部比例，四轨不再保持交班时的混合。',
  };
  if(!session) for(const field of Object.keys(feedback)) feedback[field]='需要当前案例有效的推子派送单。';
  return {complete:!!session&&Object.values(choices).every(Boolean),passed:Object.values(checks).every(Boolean),checks,feedback};
}
export function gradeMixExchange(proof,draft) {return grade(inspect(proof),draft);}

function monoWav(samples,rate) {
  const wav=new Uint8Array(44+2*samples.length),d=new DataView(wav.buffer);
  const tag=(at,value)=>wav.set(encoder.encode(value),at);
  tag(0,'RIFF');d.setUint32(4,wav.length-8,true);tag(8,'WAVE');tag(12,'fmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
  tag(36,'data');d.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){
    const q=Math.round(samples[i]*quantizationScale);
    if(!Number.isFinite(q)||q < -32768 || q > 32767)throw new RangeError('Unclipped signed PCM16 required.');
    d.setInt16(44+2*i,q,true);
  }
  return wav;
}

// Bounded stored ZIP with the five fixed flat paths (ZIP APPNOTE §§4.3.7,
// 4.3.12, 4.3.16). No input archive, path normalization, compression or I/O.
const crcTable=Uint32Array.from({length:256},(_,k)=>{
  for(let n=0;n<8;n++) k=(k&1)?(k>>>1)^0xedb88320:k>>>1;
  return k>>>0;
});
function crc32(bytes){
  let s=0xffffffff;
  for(const i of bytes)s=(s>>>8)^crcTable[(s^i)&255];
  return (s^0xffffffff)>>>0;
}
function record(length,signature){
  const bytes=new Uint8Array(length),d=new DataView(bytes.buffer);
  d.setUint32(0,signature,true);
  return {bytes,u16:(p,v)=>d.setUint16(p,v,true),u32:(p,v)=>d.setUint32(p,v,true)};
}
function archive(wavs,manifest) {
  const files=[...entries.map(({file},i)=>[file,wavs[i]]),['manifest.json',encoder.encode(JSON.stringify(manifest,null,2)+'\n')]];
  const local=[],central=[];
  let offset=0,centralSize=0;
  for(const [file,data] of files){
    const name=encoder.encode(file),crc=crc32(data),length=data.length;
    const h=record(30,0x04034b50);
    h.u16(4,20);h.u16(6,0x0800);h.u16(12,0x21);h.u32(14,crc);h.u32(18,length);h.u32(22,length);h.u16(26,name.length);
    local.push(h.bytes,name,data);
    const c=record(46,0x02014b50);
    c.u16(4,20);c.u16(6,20);c.u16(8,0x0800);c.u16(14,0x21);
    c.u32(16,crc);c.u32(20,length);c.u32(24,length);c.u16(28,name.length);c.u32(42,offset);
    central.push(c.bytes,name);
    offset+=30+name.length+length;centralSize+=46+name.length;
  }
  const end=record(22,0x06054b50);
  end.u16(8,files.length);end.u16(10,files.length);end.u32(12,centralSize);end.u32(16,offset);
  return new Blob([...local,...central,end.bytes],{type:'application/zip'});
}

export function createMixExchangeArchive(proof,draft){
  const session=inspect(proof);
  if(!grade(session,draft).passed)return null;
  const {master,wet,meta}=session;
  const {caseId,revision,placement,permission,bundle,route,method,upstreamMethod,rate,frames,
    originFrame,endFrameExclusive,bedStart,bedEnd,dryStart,dryEnd,wetStart,wetEnd,dryCoefficient,sendLevel,wetCoefficient,delayFrames}=meta;
  const bed=renderOverdubSamples(master.bedPlan);
  const dry=renderOverdubSamples(master.takePlan);
  for(let n=0;n<dry.length;n++)dry[n]*=dryCoefficient;
  const layers=[bed,dry,renderSendPatchSamples(wet),renderSendPatchSamples(master)];
  const wavs=layers.map(x=>monoWav(x,rate));
  const ranges=[[bedStart,bedEnd],[dryStart,dryEnd],[wetStart,wetEnd],[Math.min(bedStart,dryStart,wetStart),Math.max(bedEnd,dryEnd,wetEnd)]];
  const files=Object.freeze(entries.map((e,i)=>Object.freeze({...e,byteLength:wavs[i].length,
    originFrame,endFrameExclusive,frames,authoredSignalInterval:Object.freeze(ranges[i])})));
  const manifest=Object.freeze({schema:'overtone.mix-exchange.v1',caseId,revision,placement,permission,bundle,route,method,upstreamMethod,
    rate,channels:1,bitsPerSample:16,encoding:'pcm-s16le',originFrame,endFrameExclusive,frames,
    dryCoefficient,sendLevel,wetCoefficient,delayFrames,reconstructionMaxLsb:2,files});
  return Object.freeze({blob:archive(wavs,manifest),filename:`overtone-mix-exchange-${caseId}-${revision}.zip`,manifest});
}
