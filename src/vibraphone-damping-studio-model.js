// Original discrete examples of selective mallet damping vs a brief global
// pedal clear and immediate re-open. No acoustic mechanics/capture claim.
// Brian Scott Cheesman, University of Southern Mississippi DMA dissertation:
// https://aquila.usm.edu/dissertations/539/
// Brian Graiser, composer's "Press" teaching guide, Percussive Arts Society:
// https://pas.org/pas-blog/rsolo-press-for-solo-vibraphone/
const SPELLINGS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitchName=p=>SPELLINGS[p%12]+(Math.floor(p/12)-1);
const knownType=t=>t==='spot'||t==='pedal';
const integer=(v,low,high)=>Number.isInteger(v)&&v>=low&&v<=high;
const actionTypes=[{id:'spot',label:'槌尖单条止音'},{id:'pedal',label:'踏板短抬并复踩 · 整体止音'}];
const newRow=()=>({type:null,bar:null,tick:null});
const actionKeys=['type','bar','tick'];
const isRow=a=>a!==null&&typeof a==='object'&&!Array.isArray(a)&&
  Reflect.ownKeys(a).length===actionKeys.length&&actionKeys.every(k=>Object.hasOwn(a,k));

function makeStudy(id,title,tickMs,notesRaw){
  const notes=notesRaw.map(([midi,startTick,endTick],index)=>({
    id:'n'+(index+1),index,part:index<2?'anchor':'melody',bar:midi,midi,pitch:pitchName(midi),
    startTick,endTick,atMs:startTick*tickMs,durationMs:(endTick-startTick)*tickMs
  }));
  const maxTick=Math.max(...notes.map(n=>n.endTick)),tailTick=maxTick+2;
  return {id,title,tickMs,maxTick,tailTick,durationMs:tailTick*tickMs+200,
    actionCount:notes.length-1,actionSlots:notes.length+1,notes,
    bars:[...new Set(notes.map(n=>n.bar))].sort((a,b)=>a-b).map(midi=>({id:midi,midi,pitch:pitchName(midi)}))};
}

const CASES={
  guide:makeStudy('guide','保住双低音，点止换音',240,[[60,0,8],[64,0,8],[67,2,4],[69,4,6]]),
  transfer:makeStudy('transfer','分辨单条止音和一并清响',210,[[55,0,9],[62,0,9],[70,1,3],[72,3,5],[74,6,8]]),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
const knows=(study,bar)=>study.bars.some(b=>b.id===bar);
const blank=row=>row.type===null&&row.bar===null&&row.tick===null;

export function getStudy(id){
  const study=find(id);
  if(!study)return null;
  return {...study,notes:study.notes.map(n=>({...n})),bars:study.bars.map(b=>({...b})),
    actionTypes:actionTypes.map(t=>({...t})),actionTicks:Array.from({length:study.tailTick+1},(_,tick)=>tick),
    simultaneousOrder:'spot-pedal-attack',simulatedPedal:true,acousticTechniqueAssessed:false};
}

export function emptyDraft(id){
  const study=find(id);
  return study?{study:id,actions:Array.from({length:study.actionSlots},newRow)}:null;
}

function readDraft(study,draft){
  const result=emptyDraft(study.id), invalid=new Set();
  if(draft?.study!==study.id||!Array.isArray(draft.actions)||draft.actions.length!==study.actionSlots)
    return {result,malformed:true,invalid};
  result.actions=Array.from(draft.actions,(a,index)=>{
    if(!isRow(a)){invalid.add(index);return newRow();}
    const type=a.type===null||knownType(a.type),bar=a.bar===null||knows(study,a.bar);
    const tick=a.tick===null||integer(a.tick,0,study.tailTick);
    if(!type||!bar||!tick)invalid.add(index);
    return {type:type?a.type:null,bar:bar?a.bar:null,tick:tick?a.tick:null};
  });
  return {result,malformed:invalid.size>0,invalid};
}

export function update(id,draft,action){
  const study=find(id);
  if(!study)return null;
  const read=readDraft(study,draft);
  const result=read.malformed?emptyDraft(id):read.result;
  const {kind,index,value}=action??{};
  if(!integer(index,0,study.actionSlots-1))return result;
  const row=result.actions[index];
  if(kind==='clear')result.actions[index]=newRow();
  if(kind==='type'&&(value===null||knownType(value))){
    row.type=value;
    if(value!=='spot')row.bar=null;
  }
  if(kind==='bar'&&(value===null||row.type==='spot'&&knows(study,value)))row.bar=value;
  if(kind==='tick'&&(value===null||integer(value,0,study.tailTick)))row.tick=value;
  return result;
}

function validAction(study,row){
  return knownType(row.type)&&integer(row.tick,0,study.tailTick)&&
   (row.type==='spot'?knows(study,row.bar):row.bar===null);
}

function realize(study,draft){
  const {result,malformed,invalid}=readDraft(study,draft);
  const actions=result.actions.map((row,index)=>{
    const isBlank=blank(row)&&!invalid.has(index);
    const valid=!invalid.has(index)&&validAction(study,row);
    return {...row,index,complete:valid,effect:isBlank?'blank':valid?'idle':'invalid',
      endedIds:[],endedBars:[],ringingBefore:[],ringingAfter:[],pass:false};
  });
  const active=new Map(), release=new Map();
  const anchors=study.notes.filter(n=>n.part==='anchor');
  for(let tick=0;tick<=study.tailTick;tick++){
    // Deterministic local rule: use prior ringing bars only. Spot actions at
    // this tick are resolved before pedals; the new attacks come afterward.
    const at=actions.filter(row=>row.complete&&row.tick===tick)
      .sort((a,b)=>(a.type==='pedal')-(b.type==='pedal')||a.index-b.index);
    for(const op of at){
      op.ringingBefore=[...active.values()].map(n=>n.bar);
      const addressed=op.type==='spot'?(active.has(op.bar)?[active.get(op.bar)]:[]):[...active.values()];
      for(const n of addressed){
        active.delete(n.bar);
        release.set(n.id,{tick,type:op.type,index:op.index});
        op.endedIds.push(n.id);
        op.endedBars.push(n.bar);
      }
      op.ringingAfter=[...active.values()].map(n=>n.bar);
      if(addressed.length){
        op.effect=op.type;
        if(op.type==='spot'){
          op.pass=addressed.length===1&&addressed[0].part==='melody'&&addressed[0].endTick===tick;
        }else{
          op.pass=addressed.length===anchors.length&&anchors.every(n=>n.endTick===tick&&op.endedIds.includes(n.id));
        }
      }
    }
    // The original fixtures hit each bar at most once: a turn cannot steal
    // a pitch or manufacture a second release for any source note.
    for(const note of study.notes)if(note.startTick===tick)active.set(note.bar,note);
  }
  const notes=study.notes.map(note=>{
    const r=release.get(note.id),actualEndTick=r?.tick??null;
    return {...note,actualEndTick,releaseType:r?.type??null,releaseActionIndex:r?.index??null,
      expectedReleaseType:note.part==='anchor'?'pedal':'spot',pass:actualEndTick===note.endTick};
  });
  return {notes,actions,malformed};
}

export function grade(id,draft){
  const study=find(id);
  if(!study)return null;
  const {notes,actions,malformed}=realize(study,draft);
  const used=actions.filter(a=>a.effect!=='blank');
  const complete=!malformed&&used.length>=study.actionCount&&used.every(a=>a.complete);
  const releasePass=notes.every(n=>n.pass);
  const spotPass=notes.filter(n=>n.part==='melody').every(n=>n.pass&&n.releaseType==='spot');
  const pedalPass=actions.some(a=>a.type==='pedal'&&a.pass);
  const actionsPass=!malformed&&used.length===study.actionCount&&used.every(a=>a.pass);
  const techniquePass=spotPass&&pedalPass&&actionsPass;
  return {id,complete,pass:complete&&releasePass&&techniquePass,
    releasePass,spotPass,pedalPass,actionsPass,techniquePass,notes,actions,malformed};
}

export function auditionPlan(id,mode='fixed',draft=null){
  const study=find(id);
  if(!study||(mode!=='fixed'&&mode!=='draft'))return null;
  if(mode==='fixed')return {id,mode,durationMs:study.durationMs,actions:[],
    events:study.notes.map(n=>({...n,voice:'reference',actualEndTick:n.endTick,releaseType:'reference'}))};
  const {notes,actions}=realize(study,draft);
  const events=notes.map(n=>{
    const endTick=n.actualEndTick??study.tailTick;
    return {...n,voice:'vibe',endTick,durationMs:(endTick-n.startTick)*study.tickMs};
  });
  return {id,mode,durationMs:study.durationMs,actions,events};
}
