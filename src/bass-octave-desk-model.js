export const SAMPLE_RATE = 48_000;
export const PART_SHIFTS = Object.freeze([-12, 0, 12]);
export const PREVIEW_MODES = Object.freeze(['reference', 'draft', 'both']);

const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

export const SEATS = freeze({
  cello: {id:'cello', label:'大提琴（候补）', family:'strings', offset:0, floor:36,
    setup:'本案采用常规定弦（最低实音 C2）；低音谱号按实音读。'},
  'bass-e': {id:'bass-e', label:'低音提琴 · E1 配置', family:'strings', offset:-12, floor:28,
    setup:'本席是标准定弦的四弦琴，无延伸件；最低实音 E1。'},
  'bass-c': {id:'bass-c', label:'低音提琴 · C1 延伸配置', family:'strings', offset:-12, floor:24,
    setup:'本席已装可用的 E 弦延伸件；最低实音 C1。'},
  contra: {id:'contra', label:'倍低音管 · B♭0 配置', family:'woodwinds', offset:-12, floor:22,
    setup:'本席的钟口配置最低实音 B♭0；它仍属于木管组。'},
});

function makeCase({id, title, brief, seatIds, castFamilies, frameCount, score}) {
  return freeze({id, title, brief, seatIds, castFamilies, frameCount,
    notes:score.map(([referenceMidi, startFrame, endFrame]) =>
      ({referenceMidi, targetMidi:referenceMidi-12, startFrame, endFrame}))});
}

export const CASES = freeze({
  guide: makeCase({id:'guide', title:'潮库回声 · 引导',
    brief:'大提琴原句不变。给每个原音加一条严格低八度的声部，保留原起音、时值、休止。允许弦乐或木管，只能选本场三张席卡之一。',
    seatIds:['cello','bass-e','contra'], castFamilies:['strings','woodwinds'], frameCount:72_000,
    score:[[36,4_800,16_800],[38,24_000,39_000],[40,45_600,64_800]],
  }),
  transfer: makeCase({id:'transfer', title:'弦组独撑 · 迁移',
    brief:'换一段大提琴原句，仍要逐音低八度、保留原起音、时值、休止。本场只准弦乐席交班；木管席只可用来作对照。',
    seatIds:['bass-e','bass-c','contra'], castFamilies:['strings'], frameCount:86_400,
    score:[[43,0,14_400],[39,19_200,28_800],[36,34_800,51_600],[41,60_000,81_600]],
  }),
});

export function stageCase(id) {
  return typeof id === 'string' && Object.hasOwn(CASES,id) ? CASES[id] : null;
}

export function makeDraft() {
  return {seat:null,partShift:null};
}

const PITCH_NAMES = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const isMidi = (n) => Number.isInteger(n) && n >= 0 && n <= 127;

export function pitchName(midi) {
  return isMidi(midi) ? PITCH_NAMES[midi%12]+(Math.floor(midi/12)-1) : '未填';
}

const INVALID = freeze({complete:false,pass:false,pitchOK:false,rangeOK:false,castOK:false,notes:[]});

function supportedDraft(stage, draft) {
  if (!stage || !draft || typeof draft !== 'object'
      || ![Object.prototype,null].includes(Object.getPrototypeOf(draft))
      || Reflect.ownKeys(draft).length !== 2) return false;
  const seat = Object.getOwnPropertyDescriptor(draft,'seat');
  const shift = Object.getOwnPropertyDescriptor(draft,'partShift');
  return !!(seat && shift && Object.hasOwn(seat,'value') && Object.hasOwn(shift,'value')
    && stage.seatIds.includes(seat.value) && PART_SHIFTS.includes(shift.value));
}

export function evaluateDraft(id,draft) {
  const stage = stageCase(id);
  if (!supportedDraft(stage,draft)) return INVALID;
  const seat = SEATS[draft.seat];
  const notes = stage.notes.map((note) => {
    const writtenMidi = note.referenceMidi + draft.partShift;
    const soundingMidi = writtenMidi + seat.offset;
    // Separate the pitch produced by the notation convention from the
    // physical lower limit. An out-of-range projected pitch is not emitted.
    return {...note,writtenMidi,soundingMidi,
      pitchOK:soundingMidi===note.targetMidi, inRange:soundingMidi>=seat.floor};
  });
  const pitchOK = notes.every((note) => note.pitchOK);
  const rangeOK = notes.every((note) => note.inRange);
  const castOK = stage.castFamilies.includes(seat.family);
  return freeze({complete:true,pass:pitchOK&&rangeOK&&castOK,pitchOK,rangeOK,castOK,notes});
}

export function makePreviewPlan(id,draft,mode) {
  const stage = stageCase(id);
  if (!stage || !PREVIEW_MODES.includes(mode)) return null;
  const events = [];
  if (mode !== 'draft') {
    for (const {referenceMidi:midi,startFrame,endFrame} of stage.notes)
      events.push({lane:'reference',midi,startFrame,endFrame});
  }
  if (mode !== 'reference') {
    const result = evaluateDraft(id,draft);
    if (!result.complete) return null;
    for (const {soundingMidi:midi,startFrame,endFrame,inRange} of result.notes) {
      // Playable but unauthorized assignments remain audible as comparisons.
      // Unplayable notes have genuine scheduled holes rather than substitutions.
      if (inRange) events.push({lane:'draft',midi,startFrame,endFrame});
    }
  }
  return freeze({mode,sampleRate:SAMPLE_RATE,frameCount:stage.frameCount,events});
}

export function renderPreviewPcm(plan) {
  if (!plan || plan.sampleRate !== SAMPLE_RATE || !PREVIEW_MODES.includes(plan.mode)
      || ![72_000,86_400].includes(plan.frameCount) || !Array.isArray(plan.events)
      || plan.events.length>8) return null;
  const mixed = new Float64Array(plan.frameCount);
  for (const event of plan.events) {
    if (!event || !isMidi(event.midi) || !Number.isInteger(event.startFrame)
        || !Number.isInteger(event.endFrame) || event.startFrame < 0
        || event.endFrame <= event.startFrame || event.endFrame > plan.frameCount) return null;
    const {midi,startFrame,endFrame} = event;
    const length = endFrame - startFrame;
    const w = (2*Math.PI*440*2**((midi-69)/12))/SAMPLE_RATE;
    for (let j=0;j<length;j++) {
      const t = w*j;
      const envelope = Math.min(1,j/480,(length-1-j)/960);
      mixed[startFrame+j] += .22*envelope*(.52*Math.sin(t)+.28*Math.sin(2*t)
        +.14*Math.sin(3*t)+.06*Math.sin(4*t));
    }
  }
  // Synthetic common tone: no instrument identity is encoded in the signal.
  return Float32Array.from(mixed);
}
