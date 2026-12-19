// Two original pitch-class rows. For operations and numbering convention, see
// Open Music Theory, https://openmusictheory.github.io/twelveToneOperations.html
// and https://openmusictheory.github.io/twelveTone.html . This is educational
// pitch-class writing; physical register is a separate listening choice.
const PITCH_CLASSES = 12;
const names = ['C','C♯ / D♭','D','D♯ / E♭','E','F','F♯ / G♭','G','G♯ / A♭','A','A♯ / B♭','B'];
const pitchClasses = names.map((label,pitchClass)=>({pitchClass,label}));
const registers = [
  {id:'home',label:'基准八度',offset:0},
  {id:'octave-up',label:'高一个八度',offset:12},
];

function freezeTree(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

function makeStudy(id,title,operation,operationRule,prime,anchorPc,homeMidi,stepMs,gateMs) {
  return {
    id,title,operation,operationRule,prime,
    anchor:{pitchClass:anchorPc,index:operation==='I'?0:PITCH_CLASSES-1,label:names[anchorPc]},
    pitchClasses,registers,slotCount:PITCH_CLASSES,homeMidi,stepMs,gateMs,durationMs:PITCH_CLASSES*stepMs,
  };
}

const STUDIES = freezeTree({
  guide:makeStudy('guide','同首音：把这一列的音程反过来','I',
    '写倒影 I：首格沿用原列首音。保持原列的格序，把每对相邻音之间的音高类间距换到相反方向；按十二类循环计数。写入的是音高类，不是演奏八度。',
    [0,2,7,3,10,1,6,8,4,11,5,9],0,60,360,250),
  transfer:makeStudy('transfer','换原列：用 E 固定逆行倒影的末格','RI',
    '写逆行倒影 RI：先以 E 为首音建立新倒影，再把这列倒影的格序完全倒读，因此末格是 E。仅倒读原列不是逆行倒影。写入的是音高类，不是演奏八度。',
    [9,4,11,2,7,0,10,5,1,8,3,6],4,48,285,195),
});

export function getStudy(id) {
  return typeof id==='string' && Object.hasOwn(STUDIES,id) ? STUDIES[id] : null;
}

export function emptyDraft(id) {
  return getStudy(id) ? freezeTree({cells:Array(PITCH_CLASSES).fill(null)}) : null;
}

const pc = (value) => Number.isInteger(value) && value>=0 && value<PITCH_CLASSES;
const acceptedCell = (value) => value===null || pc(value);
const validDraft = (value) => value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===1 && Object.hasOwn(value,'cells') && Array.isArray(value.cells) &&
  value.cells.length===PITCH_CLASSES && Object.keys(value.cells).length===PITCH_CLASSES &&
  [...value.cells].every(acceptedCell);

export function update(id,draft,action) {
  if(!getStudy(id) || !validDraft(draft) || !action || !pc(action.index) ||
    !acceptedCell(action.value) || draft.cells[action.index]===action.value) return draft;
  const cells=[...draft.cells];
  cells[action.index]=action.value===0?0:action.value;
  return freezeTree({cells});
}

const mod12 = (value) => ((value%PITCH_CLASSES)+PITCH_CLASSES)%PITCH_CLASSES;
const steps = (cells) => cells.slice(1).map((value,i)=>mod12(value-cells[i]));

export function grade(id,draft) {
  const study=getStudy(id);
  if(!study || !validDraft(draft)) return null;
  const { cells }=draft;
  const complete=cells.every(pc);
  const aggregate=complete&&new Set(cells).size===PITCH_CLASSES;
  // The form comparison is independent of where the player anchors it:
  // invert adjacent pitch-class intervals, then for RI reverse the direction
  // and order of those inverted intervals. Pitch-class order is essential.
  const inversion=steps(study.prime).map((interval)=>mod12(-interval));
  const expected=study.operation==='RI' ? inversion.reverse().map((interval)=>mod12(-interval)) : inversion;
  const actual=complete?steps(cells):[];
  const form=complete&&actual.every((interval,i)=>interval===expected[i]);
  const anchor=cells[study.anchor.index]===study.anchor.pitchClass;
  return freezeTree({complete,aggregate,form,anchor,passed:complete&&aggregate&&form&&anchor});
}

export function auditionPlan(id,draft=null,scope='draft',register='home') {
  const study=getStudy(id);
  if(!study || !['prime','draft'].includes(scope)) return null;
  const octave=registers.find(({id})=>id===register);
  if(!octave || (scope==='draft'&&!validDraft(draft))) return null;
  const {stepMs,gateMs,durationMs,homeMidi}=study;
  const cells=scope==='prime'?study.prime:draft.cells;
  const events=cells.flatMap((pitchClass,index)=>{
    if(pitchClass===null)return [];
    const midi=homeMidi+octave.offset+pitchClass;
    const atMs=index*stepMs;
    return [{id:scope+'-'+index,index,pitchClass,midi,hz:440*2**((midi-69)/12),atMs,
      durationMs:gateMs,endMs:atMs+gateMs,gain:.17,pan:0}];
  });
  return freezeTree({id,scope,register,stepMs,gateMs,durationMs,events});
}
