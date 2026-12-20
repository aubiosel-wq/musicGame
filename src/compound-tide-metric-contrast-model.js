// Optional blind pair; intentionally independent of the original Compound Tide model.
const N = 12;
const STEP = 250;
const TOTAL = N * STEP;
const TAKES = Object.freeze(['a','b']);
const trials = new WeakMap();
const drafts = new WeakMap();
const clampTick = n => Number.isInteger(n) && n>=0 && n<N;
const rangeMarks = marks => Array.isArray(marks) && marks.length<=N &&
  Reflect.ownKeys(marks).length===marks.length+1 &&
  [...marks].every((n,i)=>clampTick(n) && (i===0 || marks[i-1]<n));
const exact = (o,keys) => o!==null && typeof o==='object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(o)) &&
  Reflect.ownKeys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k));
const validRow = row => exact(row,['marks','committed']) &&
  typeof row.committed==='boolean' && rangeMarks(row.marks);
const valid = draft => exact(draft,TAKES) && TAKES.every(take=>validRow(draft[take]));
function lock(trial,draft) {
  const locked=Object.freeze(Object.fromEntries(TAKES.map(take=>[take,Object.freeze({
    marks:Object.freeze(draft[take].marks.slice()), committed:draft[take].committed,
  })])));
  drafts.set(locked,trial);
  return locked;
}
const identical = (a,b) => a.length===b.length && a.every((value,i)=>value===b[i]);

const patterns = Object.freeze({
  '6/8':Object.freeze({anchors:Object.freeze([0,3,6,9]),weak:Math.sqrt(.0075)}),
  '3/4':Object.freeze({anchors:Object.freeze([0,2,4,6,8,10]),weak:.05}),
});
const OSC = Object.freeze({
  melody:Object.freeze({wave:'triangle',attackMs:8,releaseMs:22}),
  lower:Object.freeze({wave:'sine',attackMs:6,releaseMs:18}),
});
function event(role,tick,midi,hz,startMs,endMs,gain){
  return Object.freeze({
    id:`${role}-${tick}`,role,tick,midi,hz,startMs,endMs,durationMs:endMs-startMs,gain,...OSC[role],
  });
}
const upper = rows => Object.freeze(rows.map(([tick,length,midi])=>event(
  'melody',tick,midi,440*2**((midi-69)/12),tick*STEP,(tick+length)*STEP-35,.075,
)));
const cases = Object.freeze({
  guide:Object.freeze({
    title:'同样的潮声 A／B',
    melody:upper([[0,2,67],[2,1,69],[3,2,71],[5,1,74],[6,2,72],[8,1,71],[9,2,69],[11,1,67]]),
  }),
  transfer:Object.freeze({
    title:'换一条旋律再比较',
    melody:upper([[0,1,64],[1,2,67],[3,1,69],[4,2,71],[6,1,72],[7,2,71],[9,1,67],[10,2,64]]),
  }),
});
const lower = Object.freeze(Object.fromEntries(Object.entries(patterns).map(([meter,p])=>[meter,
  Object.freeze(Array.from({length:N},(_,tick)=>event(
    'lower',tick,null,180,tick*STEP,tick*STEP+90,p.anchors.includes(tick) ? .15 : p.weak,
  ))),
])));

export function createTrial(id,order) {
  if(typeof id!=='string' || !Object.hasOwn(cases,id) || ![0,1].includes(order)) return null;
  const token=Object.freeze({});
  trials.set(token,Object.freeze({
    id,title:cases[id].title,melody:cases[id].melody,
    meters:order===0?Object.freeze({a:'6/8',b:'3/4'}):Object.freeze({a:'3/4',b:'6/8'}),
  }));
  return token;
}

export function getStudy(trial) {
  const owner=trials.get(trial);
  return owner ? Object.freeze({
    id:owner.id,title:owner.title,tickMs:STEP,tickCount:N,durationMs:TOTAL,takes:TAKES,
  }) : null;
}

export function emptyDraft(trial) {
  return trials.has(trial) ? lock(trial,{a:{marks:[],committed:false},b:{marks:[],committed:false}}) : null;
}

export function update(trial,draft,action) {
  if(!trials.has(trial)||drafts.get(draft)!==trial||!valid(draft)||!TAKES.includes(action?.take))return null;
  const {take,type}=action;
  const current=draft[take];
  let next;
  if(type==='toggle'&&exact(action,['type','take','index'])&&clampTick(action.index)){
    const index=action.index;
    const marks=current.marks.includes(index)?current.marks.filter(n=>n!==index):[...current.marks,index].sort((a,b)=>a-b);
    next={marks,committed:false};
  }else if(type==='commit'&&exact(action,['type','take'])){
    next={marks:current.marks,committed:true};
  }else if(type==='clear'&&exact(action,['type','take'])){
    next={marks:[],committed:false};
  }else return null;
  return lock(trial,{...draft,[take]:next});
}

const WAIT = Object.freeze({ready:false,passed:false,takes:null});
export function grade(trial,draft) {
  const owner=trials.get(trial);
  if(!owner||drafts.get(draft)!==trial||!valid(draft))return null;
  // Neither one confirmed take nor an edit reveals a hidden grouping.
  if(!TAKES.every(take=>draft[take].committed)) return WAIT;
  const takes=Object.freeze(Object.fromEntries(TAKES.map(take=>{
    const {marks}=draft[take], meter=owner.meters[take], expected=patterns[meter].anchors;
    const bars=Object.freeze([0,6].map(start=>{
      const selected=Object.freeze(marks.filter(n=>n>=start&&n<start+6).map(n=>n-start));
      const target=Object.freeze(expected.filter(n=>n>=start&&n<start+6).map(n=>n-start));
      const passed=identical(selected,target);
      const code=passed?'exact':selected.length===0?'unmarked':selected.length===6?'subdivisions':
        selected.length!==target.length?'count':'placement';
      return Object.freeze({selected,target,code,passed});
    }));
    return [take,Object.freeze({meter,bars,passed:bars.every(b=>b.passed)})];
  })));
  return Object.freeze({ready:true,passed:TAKES.every(take=>takes[take].passed),takes});
}

export function auditionPlan(trial,options={take:'a',scope:'mix'}) {
  const owner=trials.get(trial);
  if(!owner||!exact(options,['take','scope'])||!TAKES.includes(options.take)||
     !['mix','melody','lower'].includes(options.scope))return null;
  const {take,scope}=options, bed=lower[owner.meters[take]];
  const events=scope==='melody'?owner.melody:scope==='lower'?bed:
    Object.freeze([...owner.melody,...bed].sort((a,b)=>a.startMs-b.startMs||
      Number(a.role!=='lower')-Number(b.role!=='lower')));
  return Object.freeze({id:owner.id,take,scope,durationMs:TOTAL,events});
}
