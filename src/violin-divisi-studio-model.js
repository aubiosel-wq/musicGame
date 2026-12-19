// Original two-dyad writing exercises; local model, not general violin
// fingering, bow pressure, human feasibility or ensemble acoustic evidence.
// https://www.andrewhugill.com/OrchestraManual/violin_chords.html
// https://andrewhugill.com/manuals/violin/construction.html
// https://www.garritan.com/principles-of-orchestration/general-review-lessons-1-2/lesson-1/
const PITCHES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pname=n=>PITCHES[n%12]+(Math.floor(n/12)-1);
const STRINGS=[['G',55],['D',62],['A',69],['E',76]].map(([id,openMidi],index)=>({
  id,index,openMidi,label:id+' 弦 · '+pname(openMidi)
}));
const PLAYERS=Array.from({length:4},(_,i)=>({
  id:'p'+(i+1),label:'提琴手 '+(i+1),desk:Math.floor(i/2)+1,index:i
}));
const RANGE={minOffset:0,maxOffset:5};
const TYPES=[
  {id:'double',label:'每人拉双音'},
  {id:'divisi',label:'分奏，各奏一条'},
  {id:'blocked',label:'此窗口不写双音'},
];
const ASSIGNMENTS=[
  {id:'low',label:'低声部'},
  {id:'high',label:'高声部'},
  {id:'both',label:'两声部'},
];
const TAKES=['a','b'];
const ROLES=['low','high'];
const member=(items,id)=>items.some(x=>x.id===id);
const indexOK=(i,length)=>Number.isInteger(i)&&i>=0&&i<length;

function makeStudy(id,title,durationMs,source){
  const slots=source.map(([pitches,atMs,noteDuration,publicA,expectedA],i)=>({
    id:'s'+(i+1),index:i,atMs,durationMs:noteDuration,brief:{a:publicA,b:'divisi'},
    expected:{a:expectedA,b:'divisi'},
    notes:pitches.map((midi,j)=>({id:'s'+(i+1)+'-'+ROLES[j],index:2*i+j,role:ROLES[j],midi,pitch:pname(midi)}))
  }));
  return {id,title,durationMs,slots};
}
const CASES={
  guide:makeStudy('guide','同一双行谱，四人怎么分',2150,[
    [[55,62],0,850,'double','double'],[[62,69],1100,850,'double','double']
  ]),
  transfer:makeStudy('transfer','先检查弦位，再选写法',2200,[
    [[62,66],0,900,'evaluate','blocked'],[[64,69],1150,850,'double','double']
  ]),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;

export function getStudy(id){
  const study=find(id);
  if(!study)return null;
  return {
    id,title:study.title,durationMs:study.durationMs,localPosition:{...RANGE},
    players:PLAYERS.map(p=>({...p})),strings:STRINGS.map(s=>({...s})),
    methods:TYPES.map(t=>({...t})),assignments:ASSIGNMENTS.map(a=>({...a})),
    slots:study.slots.map(({expected,...slot})=>({...slot,brief:{...slot.brief},notes:slot.notes.map(n=>({...n}))})),
    requiresAdjacentStringsForDouble:true,physicalTechniqueAssessed:false,
  };
}

export function localStringOptions(midi){
  if(!Number.isInteger(midi)||midi<0||midi>127)return [];
  return STRINGS.flatMap(s=>{
    const offset=midi-s.openMidi;
    return offset>=RANGE.minOffset&&offset<=RANGE.maxOffset?[{string:s.id,stringIndex:s.index,offset,midi}]:[];
  });
}

export function adjacentDoubleStop(lowMidi,highMidi){
  const low=localStringOptions(lowMidi),high=localStringOptions(highMidi);
  for(const l of low)for(const h of high)if(Math.abs(l.stringIndex-h.stringIndex)===1)return [l,h];
  return null;
}

const emptySlot=()=>({method:null,players:PLAYERS.map(()=>null)});
export function emptyDraft(id){
  const study=find(id);
  return study?{study:id,takes:TAKES.map(id=>({id,slots:study.slots.map(emptySlot)}))}:null;
}

function readDraft(study,draft){
  const out=emptyDraft(study.id);
  if(draft?.study!==study.id||!Array.isArray(draft.takes)||draft.takes.length!==TAKES.length)return out;
  out.takes=out.takes.map((take,ti)=>{
    const original=draft.takes[ti];
    if(original?.id!==take.id||!Array.isArray(original.slots)||original.slots.length!==study.slots.length)return take;
    return {...take,slots:take.slots.map((slot,i)=>{
      const raw=original.slots[i];
      if(!raw)return slot;
      return {
        method:member(TYPES,raw.method)?raw.method:null,
        players:Array.isArray(raw.players)&&raw.players.length===PLAYERS.length
          ? Array.from(raw.players,a=>member(ASSIGNMENTS,a)?a:null)
          : slot.players
      };
    })};
  });
  return out;
}

export function update(id,draft,action){
  const study=find(id);
  if(!study)return null;
  const out=readDraft(study,draft);
  const {kind,take,slot,player,value}=action??{};
  const ti=TAKES.indexOf(take);
  if(ti<0||!indexOK(slot,study.slots.length))return out;
  const row=out.takes[ti].slots[slot];
  if(kind==='method'&&(value===null||member(TYPES,value))){
    row.method=value;
    if(value==='blocked')row.players=PLAYERS.map(()=>null);
  }
  if(kind==='assign'){
    const pi=PLAYERS.findIndex(p=>p.id===player);
    if(pi>=0&&(value===null||row.method!=='blocked'&&member(ASSIGNMENTS,value)))row.players[pi]=value;
  }
  return out;
}

function playerProof(slot,player,assignment){
  if(!assignment)return {...player,assignment:null,physical:null,reason:'blank',roles:[],coordinates:[]};
  const low=slot.notes[0].midi,high=slot.notes[1].midi;
  const lo=localStringOptions(low),hi=localStringOptions(high);
  if(assignment==='both'){
    const pair=adjacentDoubleStop(low,high);
    const reason=pair?'ok':!lo.length||!hi.length?'outside-window':
      lo.some(l=>hi.some(h=>h.string===l.string))?'same-string':'not-adjacent';
    return {...player,assignment,physical:!!pair,reason,roles:[...ROLES],
      coordinates:pair?pair.map((p,j)=>({...p,role:ROLES[j]})):[]};
  }
  const [position]=assignment==='low'?lo:hi;
  return {...player,assignment,physical:!!position,reason:position?'ok':'outside-window',
    roles:[assignment],coordinates:position?[{...position,role:assignment}]:[]};
}

function slotProof(slot,written,take){
  const expectedMethod=slot.expected[take],coverageRequired=expectedMethod!=='blocked';
  const pairPossible=adjacentDoubleStop(slot.notes[0].midi,slot.notes[1].midi)!==null;
  const players=PLAYERS.map((player,i)=>playerProof(slot,player,written.players[i]));
  const allPlayersWritten=players.every(p=>p.assignment!==null),noClaims=players.every(p=>p.assignment===null);
  const authored=players.filter(p=>p.assignment!==null);
  const physicalPass=authored.every(p=>p.physical===true);
  const effective=written.method==='blocked'?[]:players.filter(p=>p.physical===true);
  const occupancyPass=effective.length===PLAYERS.length;
  const lowCount=effective.filter(p=>p.roles.includes('low')).length,highCount=effective.filter(p=>p.roles.includes('high')).length;
  const coveragePass=lowCount>0&&highCount>0;
  const balancePass=lowCount===2&&highCount===2;
  const doubleDutyPass=occupancyPass&&effective.every(p=>p.assignment==='both');
  const divisiDutyPass=occupancyPass&&balancePass&&effective.every(p=>p.assignment==='low'||p.assignment==='high');
  const blockedPass=written.method==='blocked'&&!pairPossible&&noClaims;
  const methodPass=written.method===expectedMethod;
  const assignmentPass=expectedMethod==='double'?doubleDutyPass:expectedMethod==='divisi'?divisiDutyPass:blockedPass;
  const complete=written.method!==null&&(written.method==='blocked'?noClaims:allPlayersWritten);
  return {
    index:slot.index,id:slot.id,method:written.method,expectedMethod,complete,methodPass,
    pairPossible,coverageRequired,coveragePass,occupancyRequired:coverageRequired,occupancyPass,
    physicalPass,balanceRequired:expectedMethod==='divisi',balancePass,doubleDutyPass,divisiDutyPass,blockedPass,
    assignmentPass,lowCount,highCount,players,
    pass:complete&&methodPass&&physicalPass&&assignmentPass&&(!coverageRequired||coveragePass&&occupancyPass)
  };
}

export function grade(id,draft){
  const study=find(id);
  if(!study)return null;
  const d=readDraft(study,draft);
  const takes=d.takes.map(take=>{
    const slots=study.slots.map((slot,i)=>slotProof(slot,take.slots[i],take.id));
    const complete=slots.every(s=>s.complete);
    return {id:take.id,slots,complete,pass:complete&&slots.every(s=>s.pass)};
  });
  const complete=takes.every(t=>t.complete);
  return {id,complete,pass:complete&&takes.every(t=>t.pass),takes};
}

function sourceEvent(slot,note){
  return {id:note.id,noteId:note.id,slot:slot.index,index:note.index,voice:'reference',
    role:note.role,player:null,desk:null,midi:note.midi,pitch:note.pitch,string:null,offset:null,
    atMs:slot.atMs,durationMs:slot.durationMs};
}

export function auditionPlan(id,mode='fixed',draft=null){
  const study=find(id);
  if(!study||mode!=='fixed'&&!TAKES.includes(mode))return null;
  if(mode==='fixed')return {id,mode,durationMs:study.durationMs,omitted:[],
    events:study.slots.flatMap(slot=>slot.notes.map(note=>sourceEvent(slot,note)))};
  const take=grade(id,draft).takes.find(t=>t.id===mode);
  const events=[],omitted=[];
  for(const detail of take.slots){
    const slot=study.slots[detail.index];
    if(detail.method==='blocked'){
      omitted.push({slot:slot.index,player:null,desk:null,roles:[...ROLES],reason:'declared-blocked'});
      continue;
    }
    for(const player of detail.players){
      if(player.assignment&&!player.physical){
        omitted.push({slot:slot.index,player:player.id,desk:player.desk,roles:[...player.roles],reason:player.reason});
        continue;
      }
      for(const pos of player.coordinates){
        const note=slot.notes.find(n=>n.role===pos.role);
        events.push({...sourceEvent(slot,note),id:note.id+'-'+player.id,voice:'violin',
          player:player.id,desk:player.desk,string:pos.string,offset:pos.offset});
      }
    }
  }
  return {id,mode,durationMs:study.durationMs,events,omitted};
}
