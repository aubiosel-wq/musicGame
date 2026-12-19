// Locally authored phase-process exercise. Berklee CM-312 lists minimalism:
// https://college.berklee.edu/courses/cm-312
// Reich discusses the gradually displaced pulse against a steady repeating
// player: https://stevereich.com/composition/piano-phase/
// This finite checkpoint clock is a teaching simplification, not the piece,
// a transcription, an original instrument recording, or real performance.
const UNITS_PER_SUBDIVISION=4;
const MODULATION_CYCLES=4;
const CYCLE_COUNT=6;
const MAX_DURATION_MS=9000;
const finishes=[
  {id:'lock',label:'锁住偏移，回到原步长'},
  {id:'continue',label:'沿最近一次实际漂移继续'},
];
const voices={
  reference:{gain:.145,pan:-.32},
  moving:{gain:.145,pan:.32},
};

function freezeTree(value){
  if(value && typeof value==='object' && !Object.isFrozen(value)){
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

function buildStudy(id,title,brief,cell,stepMs,gateMs,originMs,tailMs,targetLeadUnits){
  const stepsPerCycle=cell.length;
  return {
    id,title,brief,cell,stepsPerCycle,stepMs,gateMs,originMs,tailMs,
    cycleCount:CYCLE_COUNT,modulationCycles:MODULATION_CYCLES,leadUnitMs:stepMs/UNITS_PER_SUBDIVISION,
    unitsPerSubdivision:UNITS_PER_SUBDIVISION,targetLeadUnits,
    phaseOptions:Array.from({length:2*targetLeadUnits+1},(_,i)=>i-targetLeadUnits),
    finishes,durationMs:originMs+CYCLE_COUNT*stepsPerCycle*stepMs+tailMs,maxDurationMs:MAX_DURATION_MS,
  };
}

const STUDIES=freezeTree({
  guide:buildStudy('guide','移相引导：最后提前一格',
    '两轨从同一处开始，重复同一原创音型。固定轨不变；给移动轨写下每轮边界相对固定轨的提前或滞后。安排至少连续两轮的等量提前，最终领先一格；到位之后回到固定轨的步长。可以先等，也可以提前到位，但不宜一次跳到终点。',
    [60,67,64,null,65,62],230,90,140,220,4),
  transfer:buildStudy('transfer','换音型与步长：最后提前两格',
    '两轨仍重复相同材料，但此次更换了音型和基准时钟。记下至少连续两轮的等量提前，最终领先两格，再用原步长保持这个偏移。这里用轮边界和轮内均匀排音简化渐进移相。',
    [62,null,67,64,69],255,105,180,260,8),
});

export function getStudy(id){
  return typeof id==='string'&&Object.hasOwn(STUDIES,id)?STUDIES[id]:null;
}

export function emptyDraft(id){
  return getStudy(id)?freezeTree({phases:Array(MODULATION_CYCLES).fill(null),finish:null}):null;
}

export function startingDraft(id){
  return getStudy(id)?freezeTree({phases:Array(MODULATION_CYCLES).fill(0),finish:'lock'}):null;
}

const validFinish=(value)=>value===null||finishes.some(({id})=>id===value);
const validPhase=(study,value)=>value===null||study.phaseOptions.includes(value);
function validDraft(study,draft){
  return draft&&typeof draft==='object'&&!Array.isArray(draft)&&Object.keys(draft).length===2&&
    Object.hasOwn(draft,'phases')&&Object.hasOwn(draft,'finish')&&validFinish(draft.finish)&&
    Array.isArray(draft.phases)&&draft.phases.length===MODULATION_CYCLES&&
    Object.keys(draft.phases).length===MODULATION_CYCLES&&[...draft.phases].every((value)=>validPhase(study,value));
}

export function update(id,draft,action){
  const study=getStudy(id);
  if(!study||!validDraft(study,draft)||!action)return draft;
  const {type,index,value}=action;
  if(type==='finish'){
    if(!validFinish(value)||draft.finish===value)return draft;
    return freezeTree({phases:[...draft.phases],finish:value});
  }
  if(type!=='phase'||!Number.isInteger(index)||index<0||index>=MODULATION_CYCLES||
    !validPhase(study,value)||draft.phases[index]===value)return draft;
  const phases=[...draft.phases];
  phases[index]=value===0?0:value;
  return freezeTree({phases,finish:draft.finish});
}

const differences=(unitLeads)=>unitLeads.slice(1).map((value,index)=>value-unitLeads[index]);

function caseBoundaries(study){
  const period=study.stepMs*study.stepsPerCycle;
  return Array.from({length:CYCLE_COUNT+1},(_,index)=>study.originMs+index*period);
}

function endingLeads(draft){
  const before=[0,...draft.phases];
  const current=before.at(-1);
  if(current===null||draft.finish===null)return {leadUnits:[...before,null,null],valid:true};
  if(draft.finish==='lock')return {leadUnits:[...before,current,current],valid:true};
  if(before.includes(null))return {leadUnits:[...before,null,null],valid:true};
  // A zero checkpoint does not create or erase a velocity. The explicit
  // continued-drift choice reuses the latest non-zero authored increment.
  const recent=differences(before).findLast((value)=>value!==0);
  if(recent===undefined)return {leadUnits:[...before,null,null],valid:false};
  return {leadUnits:[...before,current+recent,current+2*recent],valid:true};
}

function cycleRows(study,voice,boundaries,leadUnits){
  return Array.from({length:CYCLE_COUNT},(_,index)=>{
    const begin=leadUnits[index],finish=leadUnits[index+1];
    const startLeadMs=begin===null?null:begin*study.leadUnitMs;
    const endLeadMs=finish===null?null:finish*study.leadUnitMs;
    if(startLeadMs===null||endLeadMs===null)
      return {voice,index,startMs:null,endMs:null,stepMs:null,startLeadMs,endLeadMs};
    const startMs=boundaries[index]-startLeadMs,endMs=boundaries[index+1]-endLeadMs;
    return {voice,index,startMs,endMs,stepMs:(endMs-startMs)/study.stepsPerCycle,startLeadMs,endLeadMs};
  });
}

function draftTreatment(study,draft,boundaries){
  const {leadUnits,valid}=endingLeads(draft);
  const moving=cycleRows(study,'moving',boundaries,leadUnits);
  const durationMs=Math.max(study.durationMs,
    ...moving.filter(({endMs})=>endMs!==null).map(({endMs})=>endMs+study.tailMs));
  const timing=valid&&durationMs<=MAX_DURATION_MS&&moving.every(({startMs,stepMs})=>
    startMs===null||(startMs>=0&&stepMs>0));
  return {moving,durationMs,timing};
}

function oneUniformRun(delta){
  const from=delta.findIndex((n)=>n!==0);
  const to=delta.findLastIndex((n)=>n!==0);
  return from>=0&&to-from>=1&&delta.slice(from,to+1).every((n)=>n===delta[from]);
}

export function grade(id,draft){
  const study=getStudy(id);
  if(!study||!validDraft(study,draft)) return null;
  const filled=draft.phases.every((value)=>value!==null);
  const complete=filled&&draft.finish!==null;
  const delta=filled?differences([0,...draft.phases]):[];
  const direction=filled&&delta.some((n)=>n>0)&&delta.every((n)=>n>=0);
  const uniform=filled&&oneUniformRun(delta);
  const landing=draft.phases.at(-1)===study.targetLeadUnits;
  const lock=draft.finish==='lock'&&draft.phases.at(-1)!==null;
  const {timing}=draftTreatment(study,draft,caseBoundaries(study));
  return freezeTree({complete,direction,uniform,landing,lock,timing,passed:complete&&direction&&uniform&&landing&&lock&&timing});
}

function scheduledNotes(study,cycles){
  const output=[];
  for(const {voice,index:cycle,startMs,stepMs} of cycles){
    if(startMs===null||stepMs===null)continue;
    // Never overlap a single-track repeatedly triggered note at an extreme
    // authored tempo. Normal and locked cycles retain the exact authored gate.
    const durationMs=Math.min(stepMs*.72,study.gateMs);
    for(const [index,midi] of study.cell.entries()){
      if(midi===null)continue;
      const atMs=startMs+index*stepMs;
      output.push({id:voice+'-'+cycle+'-'+index,voice,cycle,index,midi,hz:440*2**((midi-69)/12),
        atMs,durationMs,endMs:atMs+durationMs,...voices[voice]});
    }
  }
  return output;
}

export function auditionPlan(id,draft=null,scope='both'){
  const study=getStudy(id);
  if(!study||!['reference','moving','both'].includes(scope)||(scope!=='reference'&&!validDraft(study,draft)))return null;
  const boundaries=caseBoundaries(study);
  const reference=cycleRows(study,'reference',boundaries,Array(CYCLE_COUNT+1).fill(0));
  let moving=[],durationMs=study.durationMs,checkpoints=[];
  if(scope!=='reference'){
    const treatment=draftTreatment(study,draft,boundaries);
    if(!treatment.timing)return null;
    ({moving,durationMs}=treatment);
    checkpoints=draft.phases.map((units,index)=>{
      const leadMs=units===null?null:units*study.leadUnitMs;
      const referenceBoundaryMs=boundaries[index+1];
      return {index,units,leadMs,referenceBoundaryMs,
        movingBoundaryMs:leadMs===null?null:referenceBoundaryMs-leadMs};
    });
  }
  const events=[
    ...(scope==='moving'?[]:scheduledNotes(study,reference)),...scheduledNotes(study,moving),
  ].sort((a,b)=>a.atMs-b.atMs||(a.voice===b.voice?a.cycle-b.cycle||a.index-b.index:a.voice==='reference'?-1:1));
  return freezeTree({id,scope,durationMs,checkpoints,cycles:{reference,moving},events});
}
