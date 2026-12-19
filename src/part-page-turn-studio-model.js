// Original educational parts. References inform layout practice, not local numeric thresholds:
// https://college.berklee.edu/courses/cm-231
// https://mola-inc.s3.eu-west-1.amazonaws.com/files/mola3/MOLA-Guidelines-for-Music-Preparation.pdf#page=7
// One simulated visible, single-face sheet at a time (not pagination/binding rules).
const EPS = 1e-9;
const TURNS = 2;
const LABELS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const pitchName = (midi) => LABELS[midi % 12] + (Math.floor(midi / 12) - 1);
const validNumber = (value, low, high) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high;
const inInteger = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
const atMost = (a, b) => a <= b + EPS;
const before = (a, b) => a < b - EPS;

const GUIDE = {
  id: 'guide', title: '排练前的三张谱页', meter: '4/4', keyLabel: 'C 大调',
  instrument: '长笛（合成示范）', ticksPerMeasure: 8, ticksPerBeat: 2,
  tempo: [[0, 96], [64, 120]], turnSeconds: .625, settleSeconds: .3125, pageCapacity: 8,
  loads: [2,2,1,1,2,2,1,1,2,2,1,1],
  notes: [
    [0,2,60], [2,4,64], [4,8,67], [8,10,69], [10,12,67], [12,16,64],
    [16,18,65], [18,21,62], [26,28,67], [28,30,71], [34,36,72], [36,38,67],
    [42,44,69], [44,46,65], [46,48,67], [48,50,69], [50,52,71], [52,54,69],
    [54,58,65,[56]], [58,61,64], [67,70,62], [75,77,67], [77,80,71],
    [80,84,72], [84,88,67], [88,96,60]
  ],
  cues: [[25,55,'A'], [34,55,'B'], [42,50,'C'], [66,55,'D'], [74,55,'E']]
};
const TRANSFER = {
  id: 'transfer', title: '换速后的独立上台谱', meter: '3/4', keyLabel: 'D 小调',
  instrument: '长笛（合成示范）', ticksPerMeasure: 6, ticksPerBeat: 2,
  tempo: [[0, 144], [30, 84], [54, 132]], turnSeconds: .61, settleSeconds: .28, pageCapacity: 8,
  loads: [1,2,2,1,2,2,1,2,1,2,1,2],
  notes: [
    [0,2,62], [2,4,65], [4,6,69], [6,8,70], [8,10,69], [10,12,67],
    [12,14,65], [14,16,64], [16,18,62], [18,20,69], [20,22,73], [26,28,74],
    [32,35,69], [35,38,74,[36]], [38,40,76], [40,42,77], [42,44,69], [44,46,65],
    [51,52,64], [57,59,69], [59,60,73], [60,63,74], [63,66,69], [66,72,62]
  ],
  cues: [[26,57,'A'], [32,69,'B'], [50,57,'C'], [56,57,'D']]
};
const STUDIES = Object.freeze({guide: compile(GUIDE), transfer: compile(TRANSFER)});
const findStudy = (id) => id === 'guide' || id === 'transfer' ? STUDIES[id] : null;

function timeAt(study, tick) {
  let elapsed = 0;
  for (let i = 0; i < study.tempoSegments.length; ++i) {
    const {tick: onset, bpm} = study.tempoSegments[i];
    if (tick <= onset) break;
    const segmentEnd = study.tempoSegments[i + 1]?.tick ?? study.totalTicks;
    elapsed += (Math.min(segmentEnd, tick) - onset) * 60 / (bpm * study.ticksPerBeat);
  }
  return elapsed;
}

function compile(spec) {
  const {id,title,keyLabel,meter,instrument,ticksPerMeasure,ticksPerBeat,turnSeconds,settleSeconds,pageCapacity} = spec;
  const totalTicks = spec.loads.length * ticksPerMeasure;
  const measures = spec.loads.map((load, i) => ({
    number: i + 1, startTick: i * ticksPerMeasure, endTick: (i + 1) * ticksPerMeasure, load
  }));
  const part = spec.notes.map(([startTick,endTick,midi,tieTicks = []], i) => ({
    id: 'n' + (i + 1), pitch: pitchName(midi), midi, startTick, endTick, attack: true, tieTicks
  }));
  const cues = spec.cues.map(([tick,midi,label], i) => ({
    id: 'c' + (i + 1), tick, label, midi, pitch: pitchName(midi), durationTicks: 1
  }));
  const study = {
    id,title,keyLabel,meter,instrument,totalTicks,ticksPerMeasure,ticksPerBeat,turnSeconds,settleSeconds,pageCapacity,
    measureCount: measures.length, turnCount: TURNS, simulatedSingleFace: true, part, measures, cues,
    tempoSegments: spec.tempo.map(([tick,bpm]) => ({tick,bpm})),
    boundaries: [], turnSlots: []
  };
  study.boundaries = measures.slice(0, -1).map(({number: afterMeasure,endTick: tick}) => {
    const prior = part.filter((note) => note.startTick < tick).at(-1);
    const next = part.find((note) => note.startTick >= tick);
    const nextCue = cues.find((cue) => cue.tick >= tick && (!next || cue.tick <= next.startTick));
    return {
      afterMeasure, tick, restStartTick: prior?.endTick ?? 0, restEndTick: next?.startTick ?? totalTicks,
      nextCueTick: nextCue?.tick ?? next?.startTick ?? totalTicks,
      nextCueId: nextCue?.id ?? next?.id ?? null,
      boundarySplitsTie: !!prior && prior.endTick > tick,
    };
  });
  study.turnSlots = Array.from({length:totalTicks}, (_,tick) => ({
    tick, seconds:timeAt(study,tick),
    measure:Math.floor(tick / ticksPerMeasure) + 1,
    beat:1 + Math.floor((tick % ticksPerMeasure) / ticksPerBeat),
    subdivision:tick % ticksPerBeat,
  }));
  return study;
}

export function getStudy(id) {
  const study = findStudy(id);
  if (!study) return null;
  // No answers, only the immutable source part, written cues and the local brief.
  return {
    ...study,
    part:study.part.map((note) => ({...note,tieTicks:[...note.tieTicks]})),
    measures:study.measures.map((item) => ({...item})),
    cues:study.cues.map((item) => ({...item})),
    tempoSegments:study.tempoSegments.map((item) => ({...item})),
    boundaries:study.boundaries.map((item) => ({...item})),
    turnSlots:study.turnSlots.map((item) => ({...item}))
  };
}

export function secondsAtTick(id, tick) {
  const study = findStudy(id);
  return study && validNumber(tick,0,study.totalTicks) ? timeAt(study,tick) : null;
}

export function emptyDraft(id) {
  if (!findStudy(id)) return null;
  return {study:id,turns:Array.from({length:TURNS}, () => ({afterMeasure:null,tick:null}))};
}

function readDraft(study, draft) {
  const result = emptyDraft(study.id);
  if (draft?.study !== study.id || !Array.isArray(draft.turns) || draft.turns.length !== TURNS) return result;
  result.turns = result.turns.map((_, i) => {
    const turn = draft.turns[i];
    return {
      afterMeasure:inInteger(turn?.afterMeasure,1,study.measureCount - 1) ? turn.afterMeasure : null,
      tick:inInteger(turn?.tick,0,study.totalTicks - 1) ? turn.tick : null
    };
  });
  return result;
}

export function update(id, draft, action) {
  const study = findStudy(id);
  if (!study) return null;
  const result = readDraft(study,draft);
  const {kind,index,value} = action ?? {};
  if (!inInteger(index,0,TURNS - 1)) return result;
  if (kind === 'break' && (value === null || inInteger(value,1,study.measureCount - 1))) result.turns[index].afterMeasure = value;
  if (kind === 'turn' && (value === null || inInteger(value,0,study.totalTicks - 1))) result.turns[index].tick = value;
  return result;
}

function analyzeTiming(study, input) {
  const turns = input.map(({afterMeasure,tick},index) => {
    const boundary = study.boundaries.find((candidate) => candidate.afterMeasure === afterMeasure);
    const boundarySelected = !!boundary;
    const chosenTime = tick !== null;
    const orderInTime = index === 0 || (chosenTime && input[index - 1].tick !== null && input[index - 1].tick < tick);
    const turnStartSeconds = chosenTime ? timeAt(study,tick) : null;
    const turnEndSeconds = chosenTime ? turnStartSeconds + study.turnSeconds : null;
    const readySeconds = chosenTime ? turnEndSeconds + study.settleSeconds : null;
    const nextCueSeconds = boundarySelected ? timeAt(study,boundary.nextCueTick) : null;
    const restStartSeconds = boundarySelected ? timeAt(study,boundary.restStartTick) : null;
    const restEndSeconds = boundarySelected ? timeAt(study,boundary.restEndTick) : null;
    const startsAfterRelease = boundarySelected && chosenTime && atMost(restStartSeconds,turnStartSeconds);
    const finishesBeforeNextNote = boundarySelected && chosenTime && atMost(turnEndSeconds,restEndSeconds);
    const withinRest = startsAfterRelease && finishesBeforeNextNote;
    const turnClearOfSound = chosenTime && !study.part.some((note) =>
      before(turnStartSeconds,timeAt(study,note.endTick)) && before(timeAt(study,note.startTick),turnEndSeconds));
    const endsBeforeCue = boundarySelected && chosenTime && atMost(readySeconds,nextCueSeconds);
    const boundarySplitsTie = boundary?.boundarySplitsTie ?? false;
    const clockPass = boundarySelected && chosenTime && !boundarySplitsTie && withinRest && turnClearOfSound && endsBeforeCue;
    return {
      index,afterMeasure,tick,boundarySelected,chosenTime,ordered:orderInTime,
      startsAfterRelease,finishesBeforeNextNote,withinRest,turnClearOfSound,endsBeforeCue,boundarySplitsTie,
      lastReleaseTick:boundary?.restStartTick ?? null, nextNoteTick:boundary?.restEndTick ?? null,
      nextCueTick:boundary?.nextCueTick ?? null, nextCueId:boundary?.nextCueId ?? null,
      restStartSeconds,restEndSeconds,nextCueSeconds,turnStartSeconds,turnEndSeconds,readySeconds,clockPass
    };
  });
  return turns.map((turn,i) => {
    const overlapsOtherTurn = turn.chosenTime && turns.some((other,j) => j !== i && other.chosenTime &&
      before(turn.turnStartSeconds,other.turnEndSeconds) && before(other.turnStartSeconds,turn.turnEndSeconds));
    return {...turn,overlapsOtherTurn,pass:turn.clockPass && turn.ordered && !overlapsOtherTurn};
  });
}

export function grade(id, draft) {
  const study = findStudy(id);
  if (!study) return null;
  const input = readDraft(study,draft).turns;
  const breaks = input.map(({afterMeasure}) => afterMeasure);
  const breakOrderPass = breaks.every((value,i) => value !== null && (i === 0 || breaks[i - 1] < value));
  const boundaries = [0,...breaks,study.measureCount];
  const pages = breakOrderPass ? boundaries.slice(1).map((end,i) => {
    const load = study.measures.slice(boundaries[i],end).reduce((sum,m) => sum + m.load,0);
    return {firstMeasure:boundaries[i] + 1,lastMeasure:end,load,pass:load <= study.pageCapacity};
  }) : [];
  const pageLayoutPass = breakOrderPass && pages.every((page) => page.pass);
  const turns = analyzeTiming(study,input);
  const turnTimingPass = turns.every((turn) => turn.pass);
  const complete = input.every(({afterMeasure,tick}) => afterMeasure !== null && tick !== null);
  return {id,complete,pass:complete && pageLayoutPass && turnTimingPass,
    breakOrderPass,pageLayoutPass,turnTimingPass,pageCapacity:study.pageCapacity,pages,turns};
}

export function auditionPlan(id, _draft) {
  const study = findStudy(id);
  if (!study) return null;
  const event = (row, voice, startTick, endTick) => ({
    id:row.id,voice,midi:row.midi,pitch:row.pitch,startTick,endTick,
    atMs:1000 * timeAt(study,startTick),
    durationMs:1000 * (timeAt(study,endTick) - timeAt(study,startTick))
  });
  const events = [
    ...study.part.map((row) => event(row,'part',row.startTick,row.endTick)),
    ...study.cues.map((row) => event(row,'cue',row.tick,row.tick + row.durationTicks))
  ].sort((a,b) => a.startTick - b.startTick || (a.voice === b.voice ? 0 : a.voice === 'part' ? -1 : 1));
  return {id,durationMs:1000 * timeAt(study,study.totalTicks),events};
}

export function rehearsalPlan(id, draft) {
  const audio = auditionPlan(id);
  const result = grade(id,draft);
  if (!audio) return null;
  const ms = (value) => value === null ? null : value * 1000;
  const turns = result.turns.map((turn) => ({
    index:turn.index,afterMeasure:turn.afterMeasure,tick:turn.tick,startMs:ms(turn.turnStartSeconds),
    endMs:ms(turn.turnEndSeconds),readyMs:ms(turn.readySeconds),
    usable:result.breakOrderPass && turn.pass,
  }));
  return {...audio,turns};
}
