// Straight B-flat tenor, open positions only. The nominal notes here follow
// Everett's University of Mississippi chart (partials 2–5, positions 1–7):
// https://olemiss.edu/lowbrass/lowbrassmethods/charts/tromboneovertone.pdf#page=1
// Yamaha explains seven positions and a continuous slide:
// https://www.yamaha.com/en/musical_instrument_guide/trombone/mechanism/mechanism004.html
// https://www.yamaha.com/en/musical_instrument_guide/trombone/mechanism/mechanism002.html
// Equal-tempered endpoints and linear cents-in-time are a teaching proxy, not
// grip, embouchure, exact resonances, slide distances or measured articulation.
const positions=[1,2,3,4,5,6,7];
const partials=[2,3,4,5];
const closedPosition={2:46,3:53,4:58,5:62};
const pitchNames=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const pitch = (midi)=>pitchNames[midi % 12]+(Math.floor(midi/12)-1);
const hz = (midi)=>440*2**((midi-69)/12);
const claims=[
  ...partials.map((id)=>({ id, label:'同一第 '+id+' 分音' })),
  { id:'partial-change', label:'跨分音；此模拟以两段呈现' },
];

function freezeTree(value) {
  if(value && typeof value==='object' && !Object.isFrozen(value)){
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

function study(id,title,style,brief,targets,startMs,leaveMs,arriveMs,endMs,durationMs) {
  return {
    id,title,style,brief,positions,partials,claims,
    targets:targets.map((midi,index)=>({index,midi,pitch:pitch(midi)})),
    timing:{startMs,leaveMs,arriveMs,endMs,durationMs},
  };
}

const STUDIES=freezeTree({
  guide:study('guide','半音滑行：F3 到 E3','worklight',
    '在无转阀降 B 调次中音长号的简化模型里，写出两个指定音的滑管位置和分音。连续滑行须留在同一个分音并实际移动滑管。目标试听只给出两端的音，不给管位。',
    [53,52],120,390,870,1210,1460),
  transfer:study('transfer','换目标音：F3 到 E♭3','backstage',
    '这次结束音和时钟都不同。不要只核对两端音高：检查写下的两个管位是否仍属于同一个分音。跨分音时本模拟播放分开的两端，而不假造连续滑音。',
    [53,51],160,510,1130,1570,1820),
});

export function getStudy(id) {
  return typeof id==='string' && Object.hasOwn(STUDIES,id) ? STUDIES[id] : null;
}

export function emptyDraft(id) {
  return getStudy(id) ? freezeTree({endpoints:[{position:null,partial:null},{position:null,partial:null}],claim:null}) : null;
}

const valid=(options,n)=>n===null || options.includes(n);
const validClaim=(n)=>n===null || claims.some(({id})=>id===n);
const isExact=(value,keys)=>Boolean(value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===keys.length && keys.every((key)=>Object.hasOwn(value,key)));
function validDraft(draft) {
  return isExact(draft,['endpoints','claim']) && validClaim(draft.claim) &&
    Array.isArray(draft.endpoints) && draft.endpoints.length===2 && Object.keys(draft.endpoints).length===2 &&
    [...draft.endpoints].every((row)=>isExact(row,['position','partial']) &&
      valid(positions,row.position) && valid(partials,row.partial));
}

export function update(id,draft,action) {
  if(!getStudy(id) || !validDraft(draft) || !action) return draft;
  const {type,index,value}=action;
  if(type==='claim') {
    return !validClaim(value) || draft.claim===value ? draft :
      freezeTree({endpoints:draft.endpoints.map((row)=>({...row})),claim:value});
  }
  if(!['position','partial'].includes(type) || (index!==0 && index!==1) ||
    !valid(type==='position'?positions:partials,value) || draft.endpoints[index][type]===value) return draft;
  return freezeTree({endpoints:draft.endpoints.map((row,i)=>i===index?{...row,[type]:value}:{...row}),claim:draft.claim});
}

function authorizedEndpoint(index,position,partial,midi) {
  return {index,position,partial,midi,pitch:midi===null?null:pitch(midi),hz:midi===null?null:hz(midi)};
}

function writtenEndpoints(draft) {
  return draft.endpoints.map(({position,partial},index)=>
    authorizedEndpoint(index,position,partial,position===null||partial===null?null:closedPosition[partial]-(position-1)));
}

const known=(row)=>row.midi!==null;

export function grade(id,draft) {
  const study=getStudy(id);
  if(!study || !validDraft(draft)) return null;
  const [from,to]=writtenEndpoints(draft);
  const bothWritten=known(from)&&known(to);
  const fromPitch=from.midi===study.targets[0].midi;
  const toPitch=to.midi===study.targets[1].midi;
  const endpoints=fromPitch&&toPitch;
  const samePartial=bothWritten&&from.partial===to.partial;
  const moves=bothWritten&&from.position!==to.position;
  const evidence=bothWritten&&draft.claim===(samePartial?from.partial:'partial-change');
  const complete=bothWritten&&draft.claim!==null;
  return freezeTree({complete,endpoints,fromPitch,toPitch,samePartial,moves,evidence,
    passed:complete&&endpoints&&samePartial&&moves&&evidence});
}

function frequencyPoint(atMs,midi,curve='set') {
  return {atMs,midi,hz:hz(midi),curve};
}

function voice(id,role,atMs,endMs,points) {
  return {id,role,atMs,endMs,durationMs:endMs-atMs,gain:.16,pan:0,points};
}

function phase(id,kind,atMs,endMs,from=null,to=null) {
  return {
    id,kind,atMs,endMs,
    fromIndex:from?.index ?? null,toIndex:to?.index ?? null,
    fromPosition:from?.position ?? null,toPosition:to?.position ?? null,
    fromPartial:from?.partial ?? null,toPartial:to?.partial ?? null,
  };
}

export function auditionPlan(id,draft=null,scope='draft') {
  const study=getStudy(id);
  if(!study || !['draft','reference'].includes(scope) || (scope==='draft'&&!validDraft(draft))) return null;
  const endpoints=scope==='reference' ? study.targets.map(({index,midi})=>authorizedEndpoint(index,null,null,midi)) :
    writtenEndpoints(draft);
  const [from,to]=endpoints;
  const {startMs,leaveMs,arriveMs,endMs,durationMs}=study.timing;
  let events,phases,kind;
  if(scope==='draft' && known(from) && known(to) && from.partial===to.partial) {
    if(from.position===to.position) {
      kind='steady';
      events=[voice('steady','steady',startMs,endMs,
        [frequencyPoint(startMs,from.midi),frequencyPoint(endMs,to.midi)])];
      phases=[phase('steady','hold',startMs,endMs,from,to)];
    } else {
      kind='glide';
      events=[voice('slide','slide',startMs,endMs,[
        frequencyPoint(startMs,from.midi),frequencyPoint(leaveMs,from.midi),
        frequencyPoint(arriveMs,to.midi,'exponential'),frequencyPoint(endMs,to.midi),
      ])];
      phases=[
        phase('from','hold',startMs,leaveMs,from,from),phase('slide','glide',leaveMs,arriveMs,from,to),
        phase('to','hold',arriveMs,endMs,to,to),
      ];
    }
  } else {
    kind=scope==='reference'?'reference':known(from)&&known(to)?'split':'partial';
    events=[
      ...(known(from)?[voice('from','from',startMs,leaveMs,
        [frequencyPoint(startMs,from.midi),frequencyPoint(leaveMs,from.midi)])]:[]),
      ...(known(to)?[voice('to','to',arriveMs,endMs,
        [frequencyPoint(arriveMs,to.midi),frequencyPoint(endMs,to.midi)])]:[]),
    ];
    phases=[
      known(from)?phase('from','hold',startMs,leaveMs,from,from):phase('from','silence',startMs,leaveMs),
      phase('gap','gap',leaveMs,arriveMs),
      known(to)?phase('to','hold',arriveMs,endMs,to,to):phase('to','silence',arriveMs,endMs),
    ];
  }
  return freezeTree({id,scope,durationMs,kind,endpoints,events,phases});
}
