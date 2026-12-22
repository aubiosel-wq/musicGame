// Optional guitar exercise: a fixed-end ideal string and an authored listening
// signal. The signal is not a recording, a real string simulation, or a test of
// how a person actually touches, plucks, damps, tunes or frets a guitar.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
};

export const HARMONIC_NODES_SOURCES = freeze([
  {
    label:'OpenStax · 固定弦的驻波',
    url:'https://openstax.org/books/university-physics-volume-1/pages/16-6-standing-waves-and-resonance',
    note:'§16.6 以两端固定的理想弦说明驻波节点、模态和各阶频率 nf₀。',
  },
  {
    label:'UNSW · 弦与自然泛音',
    url:'https://www.phys.unsw.edu.au/jw/strings.html',
    note:'对照半弦、三分之一和四分之一的轻触。真实弦的激发、阻尼和频谱不由本关复刻。',
  },
  {
    label:'Yamaha · 吉他的六弦与标准定弦',
    url:'https://www.yamaha.com/en/musical_instrument_guide/acoustic_guitar/mechanism/mechanism002.html',
    note:'从细到粗为 1 至 6 弦；本关的空弦编号和实音按标准定弦。',
  },
]);

export const HARMONIC_NODES_STATIONS = freeze([
  {id:'string',label:'空弦',prompt:'选择工单指定的空弦，不改弦长或定弦。'},
  {id:'node',label:'节点',prompt:'从上弦枕量到琴桥，选择使目标阶成为最低允许模态的轻触位置。'},
  {id:'pitch',label:'实音',prompt:'写下工单目标泛音的近似音名与实音八度，不是吉他的移八度谱面。'},
]);
const stationIds = HARMONIC_NODES_STATIONS.map(({id})=>id);
const tuningHz = midi => 440 * 2 ** ((midi - 69) / 12);
const strings = [
  ['e2',6,'E2',40], ['a2',5,'A2',45], ['d3',4,'D3',50],
  ['g3',3,'G3',55], ['b3',2,'B3',59], ['e4',1,'E4',64],
];
export const STANDARD_GUITAR_STRINGS = freeze(strings.map(([id,number,name,midi])=>({
  id,number,name,midi,frequencyHz:tuningHz(midi),short:name,label:number+' 弦 · '+name,
  detail:'标准定弦的 '+number+' 弦，空弦实音 '+name+'。',
})));

const interior = (p,q) => Number.isSafeInteger(p) && Number.isSafeInteger(q) &&
  q >= 2 && q <= 64 && p > 0 && p < q;

// For x/L=p/q, y_n(x,t) carries sin(nπp/q). Requiring that point
// to remain a node means n*p is divisible by q, not that every n which
// passes this test is audible or equally strong on a real guitar.
export function supportsHarmonicAt(mode, numerator, denominator) {
  return Number.isSafeInteger(mode) && mode >= 1 && mode <= 4096 &&
    interior(numerator,denominator) && (mode*numerator)%denominator===0;
}

export function lowestHarmonicAt(numerator,denominator) {
  if (!interior(numerator,denominator)) return null;
  for (let mode=1; mode<=denominator; mode++) {
    if (supportsHarmonicAt(mode,numerator,denominator)) return mode;
  }
  return null;
}

const nodes = freeze([
  ['one-quarter',1,4], ['one-third',1,3], ['one-half',1,2],
  ['two-thirds',2,3], ['three-quarters',3,4],
].map(([id,numerator,denominator])=>{
  const short = numerator+'/'+denominator;
  return {id,numerator,denominator,position:numerator/denominator,
    mode:lowestHarmonicAt(numerator,denominator),short,label:'弦长 '+short+' 处',
    detail:'从上弦枕往琴桥，沿全弦长度量 '+short+'；仅轻触，不把空弦按成短弦。'};
}));

const midiSpelling = midi => ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi % 12]+
  (Math.floor(midi/12)-1);
const pitchOptions = midis => midis.map(midi=>{
  const name=midiSpelling(midi);
  return {id:name.toLowerCase(),name,midi,short:name,label:name+' · 实音',
    detail:'近似十二平均律音名；数字是实音八度，不把泛音频率取整。'};
});
const caseStrings = STANDARD_GUITAR_STRINGS.filter(item=>item.number>=2&&item.number<=5);
const AUTHOR = freeze({
  guide:{
    id:'guide',label:'引导 · 三阶的两处触点',stringId:'g3',mode:3,
    brief:'在第 3 弦（空弦实音 G3）上找两个不重合的轻触点，使第三阶成为最低允许模态。每次只写一个点；写完后可换到镜像点再试。最后用近似音名标出该阶的实音八度。',
    prompts:{
      string:'工单要求的空弦是哪根？琴弦全长不变。',
      node:'在哪个点轻触时，第三阶是最低允许模态？可用两处中的任一处，不必同时触两点。',
      pitch:'G3 的三倍频最接近哪一实音？注意不是等音名的另一八度。',
    },
    options:{string:caseStrings,node:nodes,pitch:pitchOptions([62,74,67,79])},
  },
  transfer:{
    id:'transfer',label:'迁移 · 四阶不是半弦',stringId:'a2',mode:4,
    brief:'把工单换到第 5 弦（空弦实音 A2），找一处让第四阶成为最低允许模态的轻触点。半弦也允许第四阶，却还允许更低的第二阶，因此不能把它当作本次指定的触点。',
    prompts:{
      string:'选择本工单指定的第 5 弦，不把前一案的弦号带过来。',
      node:'哪一处能让第四阶成为最低允许模态？两处镜像点都可用；半弦不能让第二阶消失。',
      pitch:'A2 的四倍频相当于升两个八度，实音是什么？',
    },
    options:{string:caseStrings,node:nodes,pitch:pitchOptions([57,69,64,81])},
  },
});

const own = (value,key)=>Object.hasOwn(value,key);
const caseById = id => typeof id==='string'&&own(AUTHOR,id)?AUTHOR[id]:null;
export const HARMONIC_NODES_CASES = freeze(Object.fromEntries(
  Object.values(AUTHOR).map(({id,label,brief,prompts,options})=>[id,{id,label,brief,prompts,options}])
));

export function createHarmonicNodesDraft() {
  return freeze({string:null,node:null,pitch:null});
}

function choices(item,draft) {
  if (!item||!draft||typeof draft!=='object'||Array.isArray(draft)) return null;
  const keys=Reflect.ownKeys(draft);
  if(keys.length!==stationIds.length||keys.some(k=>!stationIds.includes(k))) return null;
  const result={};
  for(const id of stationIds){
    const field=Object.getOwnPropertyDescriptor(draft,id);
    if(!field||!own(field,'value'))return null;
    if(field.value===null){result[id]=null;continue;}
    const option=item.options[id].find(x=>x.id===field.value);
    if(!option)return null;
    result[id]=option;
  }
  return result;
}

export function writeHarmonicNodesDraft(caseId,draft,stationId,optionId) {
  const item=caseById(caseId),current=choices(item,draft);
  if(!current||!stationIds.includes(stationId)||
    (optionId!==null&&!item.options[stationId].some(x=>x.id===optionId))||
    (current[stationId]?.id??null)===optionId) return draft;
  return freeze(Object.fromEntries(stationIds.map(id=>[id,id===stationId?optionId:current[id]?.id??null])));
}

const nearestMidi = hz => Math.round(69+12*Math.log2(hz/440));
const centsFrom = (hz,midi) => 1200*Math.log2(hz/tuningHz(midi));
const incomplete = freeze({complete:false,passed:false,verdict:'incomplete',
  criteria:{string:false,node:false,pitch:false},feedback:{string:'',node:'',pitch:''}});

export function gradeHarmonicNodesDraft(caseId,draft) {
  const item=caseById(caseId), chosen=choices(item,draft);
  if(!chosen||stationIds.some(id=>chosen[id]===null))return incomplete;
  const open=item.options.string.find(x=>x.id===item.stringId);
  const targetHz=open.frequencyHz*item.mode;
  const targetMidi=nearestMidi(targetHz);
  const criteria={string:chosen.string.id===open.id,
    node:chosen.node.mode===item.mode,pitch:chosen.pitch.midi===targetMidi};
  const modeNote = chosen.node.id==='one-half'&&item.mode===4
    ? '半弦也允许第四阶，但第二阶也能在此成节点；本关按允许的最低阶算第二阶。'
    : '该点允许的最低阶是第 '+chosen.node.mode+' 阶，本工单要第 '+item.mode+' 阶。';
  const feedback={
    string:criteria.string?'写入了第 '+open.number+' 弦的空弦实音 '+open.name+'。':
      '本工单固定第 '+open.number+' 弦（'+open.name+'）；换弦会改空弦的基频。',
    node:criteria.node?'该点让第 '+item.mode+' 阶成为最低允许模态；另一侧的镜像点也可通过。':modeNote,
    pitch:criteria.pitch?'该阶实音为 '+targetHz.toFixed(2)+' Hz，最接近 '+midiSpelling(targetMidi)+'。':
      '按指定空弦的频率乘目标阶，再核对实音八度；正确标记是 '+midiSpelling(targetMidi)+'。',
  };
  const passed=stationIds.every(id=>criteria[id]);
  return freeze({complete:true,passed,criteria,feedback,verdict:passed?'accepted':'revise'});
}

const RATE=48000, FRAMES=57600, ONSET=2400, RELEASE=45600, END=50400;
const SHAPE=freeze([
  {multiple:1,peak:.16,attackFrame:2688,settleFrame:19200,settleGain:.10},
  {multiple:2,peak:.048,attackFrame:2592,settleFrame:12000,settleGain:.014},
  {multiple:3,peak:.024,attackFrame:2544,settleFrame:8400,settleGain:.0045},
]);

// Audio responds to the written physical configuration, never the player's
// prediction. Only the lowest compatible mode and two of its higher
// compatible modes are synthesized; their gains are illustrative, not measured.
export function harmonicNodesPlan(caseId,draft) {
  const chosen=choices(caseById(caseId),draft);
  if(!chosen?.string||!chosen.node)return null;
  const {string,node}=chosen;
  const mode=lowestHarmonicAt(node.numerator,node.denominator);
  const frequencyHz=string.frequencyHz*mode;
  const midi=nearestMidi(frequencyHz);
  return freeze({
    sampleRate:RATE,frameCount:FRAMES,onsetFrame:ONSET,releaseFrame:RELEASE,endFrame:END,
    stringId:string.id,openMidi:string.midi,openFrequencyHz:string.frequencyHz,
    nodeId:node.id,nodeRatio:[node.numerator,node.denominator],mode,
    frequencyHz,midi,name:midiSpelling(midi),centsFromEqualTemperament:centsFrom(frequencyHz,midi),
    partials:SHAPE.map(p=>({...p,hz:frequencyHz*p.multiple,releaseFrame:RELEASE,endFrame:END})),
    physicalTechniqueAssessed:false,
  });
}
