// Original simulated facsimiles and synthesized recordings. No historical claims or external audio.
const immutable = (item) => {
  if (item && typeof item === 'object' && !Object.isFrozen(item)) {
    for (const value of Object.values(item)) immutable(value);
    Object.freeze(item);
  }
  return item;
};

const chart = (id, title, score, offset = 0, cutoff = null) => ({ id, title, score, offset, cutoff });
const packet = ({ id, title, notes, target, controls, figuresA, figuresB, timelineA, timelineB, offset, cutoff, order }) => ({
  id, title, notes, target, controls, order,
  sources: {
    'score-a': chart(id + '-纸甲', '谱本甲 · 原创仿真', figuresA),
    'score-b': chart(id + '-纸乙', '谱本乙 · 原创仿真', figuresB),
    'audio-a': chart(id + '-声甲', '录次甲 · 原创合成', timelineA, 0, 3830),
    'audio-b': chart(id + '-声乙', '录次乙 · 原创合成', timelineB, offset, cutoff),
  },
});

export const DOSSIERS = immutable({
  guide: packet({
    id: '青铜卷', title: '青铜卷 · 学习对证',
    notes: [[1,1,0],[1,3,475],[2,2,1020],[2,4,1450],[3,1,2140],[3,3,2980]],
    target: 2, controls: [4,5],
    figuresA: [60,62,65,null,67,60], figuresB: [60,62,66,null,67,60],
    timelineA: [60,62,65,null,67,60], timelineB: [60,62,66,null,67,60],
    offset: 0, cutoff: 3740, order: ['score-a','audio-a','score-b','audio-b'],
  }),
  transfer: packet({
    id: '云母卷', title: '云母卷 · 独立复核',
    notes: [[4,1,0],[4,2,390],[4,4,845],[5,1,1380],[5,3,2530],[6,2,3230]],
    target: 1, controls: [4,5],
    figuresA: [67,69,71,null,72,74], figuresB: [67,69,71,null,72,74],
    timelineA: [67,69,71,null,72,74], timelineB: [67,69,71,null,72,74],
    offset: 2, cutoff: 2380, order: ['audio-b','score-a','audio-a','score-b'],
  }),
});

export const ROLES = immutable([
  { key:'doc-target-a', label:'目标 · 谱甲', source:'score-a', pair:'doc-target' },
  { key:'doc-target-b', label:'目标 · 谱乙', source:'score-b', pair:'doc-target' },
  { key:'doc-control-a', label:'反证 · 谱甲', source:'score-a', pair:'doc-control' },
  { key:'doc-control-b', label:'反证 · 谱乙', source:'score-b', pair:'doc-control' },
  { key:'sound-target-a', label:'目标 · 录甲', source:'audio-a', pair:'sound-target' },
  { key:'sound-target-b', label:'目标 · 录乙', source:'audio-b', pair:'sound-target' },
  { key:'sound-control-a', label:'反证 · 录甲', source:'audio-a', pair:'sound-control' },
  { key:'sound-control-b', label:'反证 · 录乙 / 截口', source:'audio-b', pair:'sound-control' },
]);
export const pitchName = (midi) => midi === null ? '—' : ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi % 12] + (Math.floor(midi / 12) - 1);
export const coordinate = (item, index) => item.notes[index] ? item.notes[index][0] + '.' + item.notes[index][1] : '—';
export const isAudio = (source) => /^audio-[ab]$/.test(source);

export function materialCell(item, source, index) {
  if (!item || !Object.hasOwn(item.sources, source) || !Number.isInteger(index) || !item.notes[index]) return null;
  const [bar, beat, at] = item.notes[index], material = item.sources[source], audio = isAudio(source);
  const cropped = audio && at >= material.cutoff;
  const midi = cropped || material.score[index] === null ? null : material.score[index] + material.offset;
  return {
    artifact:material.id, source, index, bar, beat,
    kind: cropped ? 'crop' : midi === null ? 'rest' : 'note',
    midi, time:audio ? cropped ? material.cutoff : at : null, positionTime:audio ? at : null,
  };
}

const sameRange = (item, pair, a, b) => {
  if (!a || !b || a.index !== b.index) return false;
  return pair.endsWith('target') ? a.index === item.target : item.controls.includes(a.index);
};
export function expectedConclusions(item) {
  const find = (source, index) => materialCell(item, source, index);
  const notationDifference = find('score-a',item.target).midi !== find('score-b',item.target).midi;
  const shift = find('audio-b',item.target).midi - find('audio-a',item.target).midi;
  const controls = item.controls.map(index => {
    const b = find('audio-b',index), a = find('audio-a',index);
    return b.kind === 'crop' || a.kind === 'crop' ? 'unknown'
      : b.kind !== 'note' || a.kind !== 'note' ? 'unknown'
      : b.midi - a.midi === shift ? 'local-only' : 'refuted';
  });
  // All independent alternatives in each packet produce the same warranted conclusion.
  return { document:notationDifference?'changed':'same', shift, recording:controls.every(x=>x===controls[0])?controls[0]:'unknown', boundary:'limited' };
}

export function review(item, ledger = {}, conclusion = {}) {
  const checks = {};
  for (const role of ROLES) {
    const pin = ledger[role.key], expected = pin ? materialCell(item, pin.source, pin.index) : null;
    checks[role.key] = {
      artifact: Boolean(expected && pin.artifact === expected.artifact && pin.source === role.source),
      reading: Boolean(expected && pin.kind === expected.kind),
      pitch: Boolean(expected && pin.midi === expected.midi),
      time: Boolean(expected && pin.time === expected.time),
      coordinate: false,
    };
  }
  for (let i=0;i<ROLES.length;i+=2) {
    const [a,b]=ROLES.slice(i,i+2), matched=sameRange(item,a.pair,ledger[a.key],ledger[b.key]);
    checks[a.key].coordinate=checks[b.key].coordinate=matched;
  }
  const expected = expectedConclusions(item);
  const conclusions=Object.fromEntries(Object.entries(expected).map(([key,value])=>[key,conclusion[key]===value]));
  return { checks, conclusions, passed:Object.values(conclusions).every(Boolean) &&
    Object.values(checks).every(row=>Object.values(row).every(Boolean)) };
}

export function renderRecording(item, source, rate=24000) {
  if (!isAudio(source) || !Number.isInteger(rate) || rate<8000 || rate>96000) throw new Error('Invalid local recording request');
  const material=item.sources[source], frames=Math.round(material.cutoff*rate/1000), pcm=new Float32Array(frames);
  for (const [i, note] of item.notes.entries()) {
    const row=materialCell(item,source,i);
    if (row.kind!=='note') continue;
    const from=Math.round(note[2]*rate/1000), hz=440*2**((row.midi-69)/12), hold=Math.min(.29,(frames-from)/rate);
    for (let k=0;k<Math.round(hold*rate)&&from+k<frames;k++) {
      const t=k/rate, edge=Math.max(0,Math.min(1,t/.014,(hold-t)/.06));
      pcm[from+k]=edge*(Math.sin(2*Math.PI*hz*t)*.25+Math.sin(4*Math.PI*hz*t)*.052);
    }
  }
  return { pcm, rate, duration:frames/rate };
}
export function waveform(item, source) {
  const {pcm}=renderRecording(item,source,8000), peaks=[];
  for(let i=0;i<90;i++){
    let peak=0;
    for(let j=Math.floor(i*pcm.length/90);j<Math.floor((i+1)*pcm.length/90);j++)peak=Math.max(peak,Math.abs(pcm[j]));
    peaks.push(peak);
  }
  return peaks;
}
