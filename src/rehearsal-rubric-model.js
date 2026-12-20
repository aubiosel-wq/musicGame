// Original synthetic teaching takes: not student recordings or proof of learning.
// A locked rubric determines how fixed evidence is interpreted, never how it sounds.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

const TAKES=freeze(['A','B','C','D']);
const FINDINGS=freeze(['met','miss','unknown']);
const RELATIONS=freeze(['attack','carry']);
const AXES=freeze(['seam','rest']);
const span=(atTick,endTick)=>({atTick,endTick});
const written=(atTick,endTick,midi,join)=>({...span(atTick,endTick),midi,join});
const makeStudy=(id,title,meter,tickMs,ticks,notes,rest,bandCue,midi,baseOrder,performances)=>{
  const rows=Object.fromEntries(Object.entries(performances)
    .map(([key,[window,ranges]])=>[key,{observed:span(...window),ranges}]));
  const pub={id,title,meter,tickMs,ticks,durationMs:tickMs*ticks,
    score:{notes,rest,bandCue},options:{
      seamTicks:Array.from({length:ticks-1},(_,i)=>i+1),
      restTicks:Array.from({length:ticks+1},(_,i)=>i),
      relations:RELATIONS,findings:FINDINGS,
    },takes:TAKES};
  return {pub,midi,baseOrder,rows};
};
const STUDIES=freeze({
  guide:makeStudy('guide','导练 · 幕前四拍','2/4',250,8,
    [written(0,2,60,'attack'),written(2,4,60,'attack')],
    span(4,6),{...span(6,7),midi:55},60,['clean','seam','rest','cut'],{
      clean:[[0,8],[[0,2],[2,4]]],
      seam:[[0,8],[[0,4]]],
      rest:[[0,8],[[0,1],[2,5]]],
      cut:[[0,4],[[0,2],[2,4]]],
    }),
  transfer:makeStudy('transfer','迁移 · 星桥答句','6/8',270,12,
    [written(1,3,55,'attack'),written(3,5,55,'tie')],
    span(5,7),{...span(7,8),midi:62},55,['rest','cut','clean','seam'],{
      clean:[[0,12],[[1,5]]],
      seam:[[0,12],[[1,3],[3,5]]],
      rest:[[0,12],[[2,6]]],
      cut:[[5,12],[]],
    }),
});

const trialData=new WeakMap(), draftOwner=new WeakMap();
const int=(n,a,b)=>Number.isInteger(n)&&a<=n&&n<=b;
const exact=(object,keys)=>Boolean(object&&typeof object==='object'
  &&(Object.getPrototypeOf(object)===Object.prototype||Object.getPrototypeOf(object)===null)
  &&Reflect.ownKeys(object).length===keys.length&&keys.every(key=>Object.hasOwn(object,key)));
const data=trial=>trialData.get(trial)??null;
export function createTrial(id,orderIndex=0){
  if(typeof id!=='string'||!Object.hasOwn(STUDIES,id)||!int(orderIndex,0,3))return null;
  const study=STUDIES[id],trial=freeze({});
  const order=[...study.baseOrder.slice(orderIndex),...study.baseOrder.slice(0,orderIndex)];
  trialData.set(trial,{...study,order});
  return trial;
}
export const getStudy=trial=>data(trial)?.pub??null;

function draftFor(trial,criteria,locked,observations){
  const draft=freeze({criteria,locked,observations});
  draftOwner.set(draft,trial);
  return draft;
}
export function emptyDraft(trial){
  if(!data(trial))return null;
  return draftFor(trial,{seam:null,rest:null},false,
    Object.fromEntries(TAKES.map(take=>[take,{seam:null,rest:null}])));
}
export function update(trial,draft,action){
  const d=data(trial);
  if(!d||draftOwner.get(draft)!==trial||!action||typeof action!=='object')return null;
  const {criteria,locked,observations}=draft;
  const {type}=action;
  if(type==='lock'){
    if(!exact(action,['type'])||!criteria.seam||!criteria.rest)return null;
    return locked?draft:draftFor(trial,criteria,true,observations);
  }
  if(type==='seam'){
    const {tick,relation}=action;
    if(locked||!exact(action,['type','tick','relation'])||!int(tick,1,d.pub.ticks-1)||!RELATIONS.includes(relation))return null;
    if(criteria.seam?.tick===tick&&criteria.seam.relation===relation)return draft;
    return draftFor(trial,{...criteria,seam:{tick,relation}},false,observations);
  }
  if(type==='rest'){
    const {atTick,endTick}=action;
    if(locked||!exact(action,['type','atTick','endTick'])||!int(atTick,0,d.pub.ticks-1)
      ||!int(endTick,atTick+1,d.pub.ticks))return null;
    if(criteria.rest?.atTick===atTick&&criteria.rest.endTick===endTick)return draft;
    return draftFor(trial,{...criteria,rest:span(atTick,endTick)},false,observations);
  }
  if(type==='observe'){
    const {take,axis,finding,tick}=action;
    if(!locked||!exact(action,['type','take','axis','finding','tick'])||!TAKES.includes(take)
      ||!AXES.includes(axis)||!FINDINGS.includes(finding)||!int(tick,0,d.pub.ticks-1))return null;
    const prior=observations[take][axis];
    if(prior?.finding===finding&&prior.tick===tick)return draft;
    return draftFor(trial,criteria,true,
      {...observations,[take]:{...observations[take],[axis]:{finding,tick}}});
  }
  return null;
}

const registry=(d,take)=>d.rows[d.order[TAKES.indexOf(take)]];
const overlap=(a,b,c,e)=>a<e&&c<b;
const covered=(window,at,end)=>window.atTick<=at&&window.endTick>=end;

function inspect(row,criteria){
  const {observed,ranges}=row,{seam,rest}=criteria;
  let seamValue='unknown';
  if(covered(observed,seam.tick-1,seam.tick+1)){
    const attack=ranges.some(([at])=>at===seam.tick);
    const carry=ranges.some(([at,end])=>at<seam.tick&&end>seam.tick);
    seamValue=(seam.relation==='attack'?attack:carry&&!attack)?'met':'miss';
  }
  const validRestTicks=[];
  for(let tick=rest.atTick;tick<rest.endTick;tick++){
    if(!covered(observed,tick,tick+1))continue;
    if(ranges.some(([at,end])=>overlap(at,end,tick,tick+1)))validRestTicks.push(tick);
  }
  const restValue=validRestTicks.length?'miss':covered(observed,rest.atTick,rest.endTick)?'met':'unknown';
  const uncovered=[];
  for(let tick=rest.atTick;tick<rest.endTick;tick++)
    if(!covered(observed,tick,tick+1))uncovered.push(tick);
  return {
    seam:{finding:seamValue,ticks:[seam.tick]},
    rest:{finding:restValue,ticks:restValue==='miss'?validRestTicks:
      restValue==='unknown'?uncovered:[rest.atTick]},
  };
}

export function grade(trial,draft){
  const d=data(trial);
  if(!d||draftOwner.get(draft)!==trial)return null;
  const {criteria,locked,observations}=draft;
  if(!locked||!TAKES.every(take=>AXES.every(axis=>observations[take][axis])))return freeze({
    ready:false,criteria:null,seam:null,rest:null,witness:null,takes:null,passed:false,
  });
  const s=d.pub.score,last=s.notes.at(-1);
  const criteriaResult={
    seam:criteria.seam.tick===last.atTick&&criteria.seam.relation===(last.join==='tie'?'carry':'attack'),
    rest:criteria.rest.atTick===s.rest.atTick&&criteria.rest.endTick===s.rest.endTick,
  };
  const rows=Object.fromEntries(TAKES.map(take=>{
    const observed=inspect(registry(d,take),criteria);
    return [take,Object.fromEntries(AXES.map(axis=>{
      const own=observations[take][axis],w=observed[axis];
      return [axis,{finding:w.finding,witnessTicks:w.ticks,
        rightFinding:own.finding===w.finding,rightWitness:w.ticks.includes(own.tick)}];
    }))];
  }));
  const seam=TAKES.every(take=>rows[take].seam.rightFinding);
  const rest=TAKES.every(take=>rows[take].rest.rightFinding);
  const witness=TAKES.every(take=>AXES.every(axis=>rows[take][axis].rightWitness));
  return freeze({ready:true,criteria:criteriaResult,seam,rest,witness,takes:rows,
    passed:criteriaResult.seam&&criteriaResult.rest&&seam&&rest&&witness});
}

function note(study,id,role,atTick,endTick,midi,wave,gain,attackMs,releaseMs){
  const {tickMs}=study;
  return {id,role,atTick,endTick,midi,hz:440*2**((midi-69)/12),wave,gain,attackMs,releaseMs,
    startMs:atTick*tickMs,endMs:endTick*tickMs,durationMs:(endTick-atTick)*tickMs};
}
function plan(d,take,mode,observed,ranges) {
  const {pub}=d;
  const events=ranges.map(([at,end],i)=>note(pub,'line-'+(i+1),'ensemble',at,end,d.midi,'triangle',.115,8,24));
  const c=pub.score.bandCue;
  if(!observed||covered(observed,c.atTick,c.endTick))
    events.push(note(pub,'band-cue','band',c.atTick,c.endTick,c.midi,'sine',.064,5,24));
  events.sort((a,b)=>a.atTick-b.atTick||a.id.localeCompare(b.id));
  return freeze({id:pub.id,take,mode,tickMs:pub.tickMs,durationMs:pub.durationMs,observed,events});
}
export function referencePlan(trial){
  const d=data(trial);
  if(!d)return null;
  const ranges=[];
  for(const n of d.pub.score.notes){
    const previous=ranges.at(-1);
    if(n.join==='tie'&&previous&&previous[1]===n.atTick)previous[1]=n.endTick;
    else ranges.push([n.atTick,n.endTick]);
  }
  return plan(d,null,'reference',null,ranges);
}
export function auditionPlan(trial,draft,take){
  const d=data(trial);
  if(!d||draftOwner.get(draft)!==trial||!draft.locked||!TAKES.includes(take))return null;
  const {observed,ranges}=registry(d,take);
  return plan(d,take,'take',observed,ranges);
}
