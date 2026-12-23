// The same accepted Overdub R2 exercise on musical ticks and absolute samples.
// This is a bounded constant-tempo lesson, not a MIDI-file parser or DAW clock.
import {OVERDUB_CASES, OVERDUB_RATE, overdubReceipt} from './overdub-handoff-model.js';

const authoredTempo = new Map([['guide',500000],['transfer',600000]]);
const methods = ['native-audio','event-reading'];
const divisions = new Map([
  ['480',{ppq:480,scale:1}],
  ['960-scaled',{ppq:960,scale:2}],
  ['960-header-only',{ppq:960,scale:1}],
]);
const toFrames = (ticks, ppq, tempo) => ticks * tempo * OVERDUB_RATE / (ppq * 1000000);

const sessions = new Map(OVERDUB_CASES.filter(c=>authoredTempo.has(c.id)).map(c=>{
  const receipt = overdubReceipt(c.id,{
    revision:'r2',bundle:'both',placement:c.requiredMarker-c.takeMarker,permission:'handoff',
  });
  const tempo = authoredTempo.get(c.id);
  const step = toFrames(1,480,tempo);
  const baseTicks = Object.freeze(receipt.bed.map(({track,midi,at,length})=>{
    const tick=at/step, ticks=length/step;
    if (!Number.isSafeInteger(tick) || !Number.isSafeInteger(ticks)) {
      throw new TypeError('Dual-clock source is not on the authored tick lattice.');
    }
    return Object.freeze({track,midi,tick,length:ticks});
  }));
  return [c.id,Object.freeze({receipt,tempo,baseTicks})];
}));

function equalEvents(actual, canonical) {
  return Array.isArray(actual) && actual.length===canonical.length && canonical.every((e,i)=>{
    const a=actual[i];
    return a && a.track===e.track && a.midi===e.midi && a.at===e.at && a.length===e.length;
  });
}

// Only the host decides whether a proof is live. Here it is checked against
// canonical immutable source data, and supplied events are not used to render.
function sourceFor(proof) {
  if (!proof || typeof proof!=='object' || Array.isArray(proof) || !methods.includes(proof.method)) return null;
  const source=sessions.get(proof.caseId);
  if (!source) return null;
  const e=source.receipt;
  if (!['revision','bundle','placement','permission','rate','frames'].every(key=>proof[key]===e[key]) ||
      !equalEvents(proof.bed,e.bed) || !equalEvents(proof.take,e.take)) return null;
  return source;
}

export const emptyDualClockDraft = () => ({tempo:null,division:null,take:null});

function knownChoices(draft) {
  return {
    tempo:draft?.tempo===500000 || draft?.tempo===600000,
    division:divisions.has(draft?.division),
    take:draft?.take==='preserve' || draft?.take==='snap',
  };
}

export function inspectDualClock(proof,draft) {
  const source=sourceFor(proof);
  if (!source || !Object.values(knownChoices(draft)).every(Boolean)) return null;
  const {caseId,rate,frames}=source.receipt;
  const {tempo,division}=draft;
  const {ppq,scale}=divisions.get(division);
  const bedTicks=Object.freeze(source.baseTicks.map(e=>Object.freeze({...e,tick:e.tick*scale,length:e.length*scale})));
  const bed=Object.freeze(bedTicks.map(({track,midi,tick,length})=>Object.freeze({
    track,midi,at:toFrames(tick,ppq,tempo),length:toFrames(length,ppq,tempo),
  })));
  const eighth=toFrames(ppq/2,ppq,tempo);
  const take=draft.take==='preserve' ? source.receipt.take : Object.freeze(source.receipt.take.map(e=>
    Object.freeze({...e,at:Math.round(e.at/eighth)*eighth})));
  const events=Object.freeze([...bed,...take]);
  // Reject a future off-lattice/out-of-enclosure edit instead of rounding or
  // trimming notes. An event ending exactly on the enclosure is valid.
  if (!events.every(({at,length})=>Number.isSafeInteger(at) && at>=0 &&
    Number.isSafeInteger(length) && length>0 && at<=frames-length)) return null;
  return Object.freeze({caseId,rate,frames,division,ppq,tempo,bedTicks,bed,take,events});
}

export function gradeDualClock(proof,draft) {
  const source=sourceFor(proof), valid=knownChoices(draft);
  const checks={
    tempo:!!source && valid.tempo && draft.tempo===source.tempo,
    division:!!source && valid.division && draft.division!=='960-header-only',
    take:!!source && valid.take && draft.take==='preserve',
  };
  let feedback;
  if (!source) {
    const why='需要当前案例有效的 R2 双轨交班单。';
    feedback={tempo:why,division:why,take:why};
  } else {
    feedback={
      tempo:!valid.tempo ? '先写入每四分音符的微秒数。' : checks.tempo
        ? '程序底轨按原速度换算到采样帧。'
        : '换了每拍时长，程序底轨的入点和长度都会变；已对齐的叠录不随速度伸缩。',
      division:!valid.division ? '先写入每四分音符的刻度及事件换算方案。' : !checks.division
        ? '只把 480 改成 960 但不加倍事件入点和时值，实际拍位减半。'
        : draft.division==='480' ? '原有的每拍刻度、入点和时值保持不变。'
          : '每拍刻度、入点和时值一并加倍，原有拍位和拍长不变。',
      take:!valid.take ? '先选择叠录的采样帧处理方式。' : checks.take
        ? '已经整体对齐；绝对入点、音符长度与原有抢拍拖拍都保留。'
        : '逐个吸附到八分音符格会改写已对齐的入点；本案要保留原采样帧。',
    };
  }
  return {complete:!!source && Object.values(valid).every(Boolean),passed:Object.values(checks).every(Boolean),checks,feedback};
}

export function dualClockPlan(proof,draft) {
  const state=inspectDualClock(proof,draft);
  return state && Object.freeze({caseId:state.caseId,mode:'mix',frames:state.frames,events:state.events});
}
