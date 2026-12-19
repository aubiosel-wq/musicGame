// Original, deliberately limited Karnatak rhythm exercises rather than repertoire,
// notation/solkaṭṭu recordings, or a model of technique. See Richard K. Wolf,
// Smithsonian Folkways UNES08311, p.6; David P. Nelson, "Karnatak Tāḷa", pp.90, 93.
// https://folkways-media.si.edu/docs/folkways/artwork/UNES08311.pdf#page=6
// https://music.arts.uci.edu/abauer/148_2018/readings/Nelson_Karnatak_Tala_India_Garland.pdf#page=3
// https://music.arts.uci.edu/abauer/148_2018/readings/Nelson_Karnatak_Tala_India_Garland.pdf#page=7

const COUNT = 8;
const CYCLES = 2;
const GESTURE_PULSE_MIDI = 48;
const GESTURE_PULSE_MS = 35;
const GROUP_ORDER = ['laghu','drutam-1','drutam-2'];
const GESTURE_KEY = ['clap','little','ring','middle','clap','wave','clap','wave'];
const GESTURE_OPTIONS = [
  {id:'middle',label:'点中指'},
  {id:'wave',label:'翻掌 / 挥手'},
  {id:'clap',label:'击掌 / 拍下'},
  {id:'ring',label:'点无名指'},
  {id:'little',label:'点小指'}
];
const GROUPINGS = [
  {id:'242',beats:[2,4,2],label:'2 + 4 + 2'},
  {id:'422',beats:[4,2,2],label:'4 + 2 + 2'},
  {id:'224',beats:[2,2,4],label:'2 + 2 + 4'}
];
const CASES = Object.freeze({
  guide:makeCase('guide','四细分·八数入句','caturaśra',4,140,[
    [5,7,67],[8,10,69],[12,15,71],[17,20,72],[23,25,69],[27,28,67],[29,37,64],
    [39,42,67],[44,46,69],[48,52,71],[54,56,67],[59,62,64]
  ]),
  transfer:makeCase('transfer','三细分·换一句接回','tiśra',3,160,[
    [2,4,65],[5,6,67],[7,9,69],[10,13,72],[14,16,69],[18,20,67],[22,27,60],
    [28,29,65],[30,32,69],[34,36,72],[38,41,67],[44,47,60]
  ]),
});
const findCase = (id) => id === 'guide' || id === 'transfer' ? CASES[id] : null;
const choice = (domain,v) => domain.some(({id}) => id === v);
const whole = (n, max) => Number.isInteger(n) && n >= 0 && n < max;

function makeCase(id,title,gati,subdivisions,tickMs,phrase) {
  const ticksPerCycle = COUNT * subdivisions;
  // Author fixes sound once; keys derive from its first attacks (never from meter accents).
  const entryTick = phrase[0][0];
  const returnTick = phrase.find(([start]) => start >= ticksPerCycle)[0] - ticksPerCycle;
  return {id,title,gati,subdivisions,tickMs,ticksPerCycle,phrase,entryTick,returnTick};
}

export function getStudy(id) {
  const study = findCase(id);
  if (!study) return null;
  const {title,gati,subdivisions,tickMs,ticksPerCycle} = study;
  const totalTicks = ticksPerCycle * CYCLES;
  return {
    id,title,gati,subdivisions,tickMs,beatSeconds:subdivisions * tickMs / 1000,
    beatsPerCycle:COUNT,ticksPerCycle,totalTicks,cycles:CYCLES,cycleSeconds:ticksPerCycle * tickMs / 1000,
    durationMs:totalTicks * tickMs,
    names:{tala:'Ādi tāḷa',cycleStart:'samam',entry:'eḍuppu',division:'gati'},
    countingConvention:'one-group-per-count',
    gestures:Array.from({length:COUNT},(_,index) => ({id:'station-'+(index+1),index,count:index+1,tick:index*subdivisions})),
    gesturesOptions:GESTURE_OPTIONS.map((x) => ({...x})),
    groupings:GROUPINGS.map((x) => ({...x,beats:[...x.beats]})),
    pulseOffsets:Array.from({length:ticksPerCycle},(_,tick) => ({
      tick,count:Math.floor(tick / subdivisions) + 1,subdivision:tick % subdivisions,atMs:tick*tickMs
    })),
    // Only phase roles and meter are public challenges; not the timings of source attacks.
    heardPhases:[
      {id:'entry',cycle:1,label:'第一轮第一处乐句起音'},
      {id:'return',cycle:2,label:'跨轮后第一次新起音'}
    ]
  };
}

export function gestureLesson(id = 'guide') {
  if (id !== 'guide') return null;
  return {
    grouping:'422',
    groups:GROUP_ORDER.map((name,index) => ({id:name,counts:[4,2,2][index]})),
    stations:GESTURE_KEY.map((kind,index) => ({
      index,count:index+1,kind,label:GESTURE_OPTIONS.find(({id}) => id === kind).label,
      group:GROUP_ORDER[index<4?0:index<6?1:2],
    })),
  };
}

export function emptyDraft(id) {
  return findCase(id) ? {study:id,grouping:null,gestures:Array(COUNT).fill(null),entryTick:null,returnTick:null} : null;
}

function readDraft(study,draft) {
  const result = emptyDraft(study.id);
  if (draft?.study !== study.id) return result;
  if (choice(GROUPINGS,draft.grouping)) result.grouping = draft.grouping;
  if (Array.isArray(draft.gestures) && draft.gestures.length === COUNT) {
    result.gestures = draft.gestures.map((value) => choice(GESTURE_OPTIONS,value) ? value : null);
  }
  for (const k of ['entryTick','returnTick']) if (whole(draft[k],study.ticksPerCycle)) result[k] = draft[k];
  return result;
}

export function update(id,draft,action) {
  const study = findCase(id);
  if (!study) return null;
  const result = readDraft(study,draft);
  const {kind,index,value} = action ?? {};
  if (kind === 'grouping' && (value === null || choice(GROUPINGS,value))) result.grouping = value;
  if (kind === 'gesture' && whole(index,COUNT) && (value === null || choice(GESTURE_OPTIONS,value))) result.gestures[index] = value;
  if ((kind === 'entry' || kind === 'return') && (value === null || whole(value,study.ticksPerCycle))) {
    result[kind+'Tick'] = value;
  }
  return result;
}

export function grade(id,draft) {
  const study = findCase(id);
  if (!study) return null;
  const input = readDraft(study,draft);
  const gestures = Array.from({length:COUNT},(_,index) => {
    const value = input.gestures[index] ?? null;
    return {index,count:index+1,value,pass:value === GESTURE_KEY[index]};
  });
  const groupingPass = input.grouping === '422';
  const gesturePass = gestures.every((cell) => cell.pass);
  const entryPass = input.entryTick === study.entryTick;
  const returnPass = input.returnTick === study.returnTick;
  const complete = input.grouping !== null && input.entryTick !== null && input.returnTick !== null &&
    gestures.every((cell) => cell.value !== null);
  return {
    id,complete,pass:complete && groupingPass && gesturePass && entryPass && returnPass,
    groupingPass,gesturePass,entryPass,returnPass,gestures,
    entry:{offset:input.entryTick,absoluteTick:input.entryTick,pass:entryPass},
    return:{offset:input.returnTick,absoluteTick:input.returnTick === null ? null : study.ticksPerCycle+input.returnTick,pass:returnPass}
  };
}

export function auditionPlan(id, flavor = 'source', draft = null) {
  const study = findCase(id);
  if (!study || (flavor !== 'source' && flavor !== 'pulse' && flavor !== 'gesture')) return null;
  const totalTicks = study.ticksPerCycle * CYCLES;
  const {tickMs} = study;
  // All reference clicks are exactly equal, including samam and structural-gesture positions.
  // There is no accent, vibration, marked chirp, count-in, or gesture sample in the measured audio.
  const events = Array.from({length:totalTicks},(_,t) => ({
    id:'p'+(t+1),voice:'pulse',midi:GESTURE_PULSE_MIDI,startTick:t,endTick:null,atMs:t*tickMs,durationMs:GESTURE_PULSE_MS
  }));
  if (flavor === 'source') {
    for (const [i,[a,z,midi]] of study.phrase.entries()) {
      events.push({id:'n'+(i+1),voice:'phrase',midi,startTick:a,endTick:z,atMs:a*tickMs,durationMs:(z-a)*tickMs});
    }
  } else if (flavor === 'gesture') {
    const {gestures} = readDraft(study,draft);
    for (let lap=0;lap<CYCLES;lap++) {
      for (const [index,kind] of gestures.entries()) {
        if (kind !== 'clap') continue;
        const at = lap * study.ticksPerCycle + index * study.subdivisions;
        events.push({id:'clap-'+lap+'-'+index,voice:'draft-clap',midi:55,
          startTick:at,endTick:null,atMs:at*tickMs,durationMs:55});
      }
    }
  }
  events.sort((a,b) => a.atMs-b.atMs || (a.voice===b.voice ? 0 : a.voice==='pulse' ? -1 : 1));
  return {id,flavor,durationMs:totalTicks*tickMs,events};
}
