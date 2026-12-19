// Bounded original grand-piano damper proxy. Yamaha distinguishes right
// damper versus center sostenuto on a grand (not an upright practice pedal):
// https://faq.yamaha.com/au/s/article/000001467
// https://hub.yamaha.com/pianos/p-acoustic/how-does-a-piano-work/
// This exact-grid event order is a software choice, not pedal technique.
const labels = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch = (midi) => labels[midi % 12] + (Math.floor(midi / 12) - 1);
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const integers = (first,last) => Array.from({ length: last-first+1 }, (_,i)=>first+i);
const pedals = [
  { id:'dry',label:'不踩踏板' },
  { id:'center',label:'中踏板 · 选择延音' },
  { id:'right',label:'右踏板 · 全部制音器抬起' },
];
const exactKeys = (value, keys) => Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every((key)=>Object.hasOwn(value,key)));

function freezeTree(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const note = (role, index, midi, startTick, keyOffTick) =>
  ({ id: role+'-'+index, role, midi, pitch:pitch(midi), startTick, keyOffTick });

function makeStudy(id,title,meter,tickMs,tickCount,barTicks, low, upper, supportThroughTick,leaveByTick,brief) {
  return {
    id,title,meter,tickMs,tickCount,barTicks,durationMs:tickMs*tickCount,
    downTicks:integers(0,tickCount-2),liftTicks:integers(1,tickCount),pedals,
    notes:[...low.map((values,i)=>note('low',i+1,...values)),...upper.map((values,i)=>note('upper',i+1,...values))]
      .sort((a,b)=>a.startTick-b.startTick),
    goal:{supportThroughTick,leaveByTick},brief,
    eventOrder:'key-release → pedal-lift/press → key-attack',
  };
}

const STUDIES=freezeTree({
  guide:makeStudy('guide','单低音留住，高音仍短','4/4',180,16,8,
    [[48,0,5]],[[67,6,7],[69,8,9],[64,10,11],[72,13,15]],11,12,
    '保留低音至第 11 格边界，在第 12 格边界前或该处结束；高音仍按谱上的离键时刻收住。压下踏板那一格，先处理已有按键的离键，再压踏板，最后处理新起音。'),
  transfer:makeStudy('transfer','换成复拍：只留下两枚低音','6/8',205,18,6,
    [[45,0,7],[52,3,8]],[[72,1,4],[69,8,9],[71,10,11],[67,12,13],[76,16,18]],14,15,
    '两枚低音都要保留至第 14 格边界，并最晚在第 15 格边界结束。第一枚高音较早已按下，也要按原谱离键收住；后续高音不得被延长。这里只模拟一次踏板动作。'),
});

export function getStudy(id) {
  return typeof id==='string' && Object.hasOwn(STUDIES,id) ? STUDIES[id] : null;
}

export function emptyDraft(id) {
  return getStudy(id) ? freezeTree({ pedal:null,down:null,lift:null }) : null;
}

const validPedal = (value) => value===null || pedals.some(({id})=>id===value);
const validTick = (options,value) => value===null || options.includes(value);
const types = ['pedal','down','lift'];

function validChoice(study,type,value) {
  if(type==='pedal') return validPedal(value);
  return validTick(type==='down'?study.downTicks:study.liftTicks,value);
}

function validDraft(study,draft) {
  return exactKeys(draft,types) && types.every((type)=>validChoice(study,type,draft[type]));
}

export function update(id,draft,action) {
  const study=getStudy(id);
  if(!study || !validDraft(study,draft) || !action || !types.includes(action.type) ||
    !validChoice(study,action.type,action.value) || draft[action.type]===action.value) return draft;
  return freezeTree({...draft,[action.type]:action.value});
}

function readiness(draft) {
  const complete=draft.pedal==='dry' ||
    (draft.pedal!==null && draft.down!==null && draft.lift!==null);
  return { complete,ordered:complete && (draft.pedal==='dry' || draft.down<draft.lift) };
}

function realize(study,draft,scope) {
  const {tickMs,tickCount,durationMs}=study;
  const pedal=scope==='dry'?'dry':draft.pedal;
  const downTick=pedal==='dry'?null:draft.down;
  const liftTick=pedal==='dry'?null:draft.lift;
  const events=study.notes.map((written)=>{
    const {role,midi,startTick,keyOffTick}=written;
    // On an equal tick, nominal key releases happen before engaging the
    // pedal; attacks follow it. Previously released notes do not revive.
    const heldAtDown=downTick!==null && startTick<downTick && downTick<keyOffTick;
    const captured=pedal==='center' && heldAtDown;
    const pedalExtended=(captured || pedal==='right') && downTick<keyOffTick && keyOffTick<liftTick;
    const soundEndTick=pedalExtended?liftTick:keyOffTick;
    return {
      ...written,hz:hz(midi),atMs:startTick*tickMs,keyOffMs:keyOffTick*tickMs,
      soundEndTick,endMs:soundEndTick*tickMs,durationMs:(soundEndTick-startTick)*tickMs,
      nominalDurationMs:(keyOffTick-startTick)*tickMs,
      gain:role==='low'?.20:.145,pan:role==='low'?-.20:.23,heldAtDown,captured,pedalExtended,
    };
  });
  return freezeTree({
    id:study.id,scope,pedal,downTick,liftTick,tickMs,tickCount,durationMs,
    capturedIds:events.filter(({captured})=>captured).map(({id})=>id),events,
  });
}

export function auditionPlan(id,draft=null,scope='draft') {
  const study=getStudy(id);
  if(!study || !['draft','dry'].includes(scope)) return null;
  if(scope==='dry') return realize(study,null,scope);
  if(!validDraft(study,draft) || !readiness(draft).ordered) return null;
  return realize(study,draft,scope);
}

export function grade(id,draft) {
  const study=getStudy(id);
  if(!study || !validDraft(study,draft)) return null;
  const {complete,ordered}=readiness(draft);
  const mode=draft.pedal==='center';
  const plan=ordered?realize(study,draft,'draft'):null;
  const lows=plan?.events.filter(({role})=>role==='low') ?? [];
  const highs=plan?.events.filter(({role})=>role==='upper') ?? [];
  const capture=Boolean(plan && lows.every(({captured})=>captured) && highs.every(({captured})=>!captured));
  const {supportThroughTick,leaveByTick}=study.goal;
  const lowSupport=Boolean(plan && lows.every(({soundEndTick})=>soundEndTick>=supportThroughTick && soundEndTick<=leaveByTick));
  const upperClean=Boolean(plan && highs.every(({soundEndTick,keyOffTick})=>soundEndTick===keyOffTick));
  return freezeTree({complete,ordered,mode,capture,lowSupport,upperClean,
    passed:complete&&ordered&&mode&&capture&&lowSupport&&upperClean});
}
