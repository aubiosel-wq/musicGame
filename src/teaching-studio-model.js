const makeCase=(id, title, size, step, goal, errors, timing)=>Object.freeze({
  id,title,size,step,goal:Object.freeze(goal),errors:Object.freeze(errors),timing:Object.freeze(timing),
});
export const GUIDE=makeCase('long-group','练习生 Lin · 七拍分组',7,.265,[0,2,4],[0,2,3],[.022,.035,-.033]);
export const TRANSFERS=Object.freeze([
  makeCase('extra-group','练习生 Mei · 复拍子的多击',6,.273,[0,3],[0,2,3],[.04,-.024,.042]),
  makeCase('shifted-group','练习生 Rui · 五拍换重心',5,.279,[0,3],[0,2,4],[.031,.041,-.044]),
]);
export const MODES=Object.freeze(['none','model','echo']);
export function cleanConfig(work,value={}){
  const tempo=Math.max(65,Math.min(100,Math.round(Number(value.tempo)||100)));
  const cuts=[...new Set(Array.isArray(value.cuts)?value.cuts.filter((n)=>Number.isInteger(n)&&n>=1&&n<work.size):[])].sort((a,b)=>a-b);
  return {tempo,cuts,demo:MODES.includes(value.demo)?value.demo:'none'};
}
export function groups(work,starts){
  return starts.map((item,i)=>(starts[i+1]??work.size)-item);
}
const equal=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
export function recognized(work,value){
  const c=cleanConfig(work,value), accurate=equal([0,...c.cuts],work.goal);
  // Transparent rules for an invented learner, not a claim about real pupils.
  return work.id==='long-group' ? (accurate&&(c.tempo<=85||c.demo==='echo'))||(c.demo==='model'&&c.tempo<=78) :
    work.id==='extra-group' ? (accurate&&c.demo!=='none')||(c.demo==='echo'&&c.tempo<=85) :
      accurate&&(c.demo==='model'||c.tempo<=86)||(c.demo==='echo'&&c.tempo<=78);
}
export function attempts(work,config,kind){
  const c=cleanConfig(work,config);
  const practice=kind==='practice';
  const step=practice?work.step*100/c.tempo:work.step;
  const learned=kind!=='baseline'&&recognized(work,c);
  // Assisted practice may temporarily work even if the original conditions do not improve.
  const carried=learned||(practice&&(c.tempo<=85||c.demo!=='none'));
  const given=carried?work.goal:work.errors;
  const absolute=[0,1].flatMap((bar)=>given.map((slot,i)=>({
    at:(bar*work.size+slot)*step+(carried?(i%2===0 ? .019 : -.017):work.timing[i]),
    bar,slot,
  })));
  return {absolute,step,learned,cued:practice,starts:given};
}
export function measure(work,take){
  const indices=[0,1].flatMap((bar)=>work.goal.map((slot)=>({bar,slot,time:(bar*work.size+slot)*take.step})));
  const used=new Set();
  const rows=indices.map((wanted)=>{
    const nearby=take.absolute.map((event,j)=>({j,event,delta:event.at-wanted.time})).filter((v)=>!used.has(v.j)&&Math.abs(v.delta)<=.1)
      .sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))[0];
    if(nearby)used.add(nearby.j);
    return {...wanted,error:nearby?(Math.round(nearby.delta*1000)||0):null};
  });
  const extras=take.absolute.filter((_,i)=>!used.has(i));
  const hit=rows.filter(({error})=>error!==null);
  return {rows,extras,hits:hit.length,total:rows.length,
    mean:hit.length?Math.round(hit.reduce((n,{error})=>n+Math.abs(error),0)/hit.length):null};
}
export function verify(work,before,after){
  const same=before.step===work.step&&after.step===work.step&&!before.cued&&!after.cued;
  const initial=measure(work,before),repeat=measure(work,after);
  const improved=same&&repeat.hits>=initial.hits&&repeat.extras.length<=initial.extras.length&&
    (repeat.hits>initial.hits||repeat.extras.length<initial.extras.length);
  return {same,initial,repeat,improved};
}
export function makePlayback(work,value,kind){
  const c=cleanConfig(work,value);
  const take=kind==='reference'?null:attempts(work,c,kind);
  const step=take?.step??work.step;
  const bar=work.size*step,events=[];
  const add=(seat,time,index,note=0)=>events.push({seat,time,index,note});
  const clock=(starts,lanes)=>{
    for(let i=0;i<work.size;i++)add('clock',starts+i*step,i);
    if(lanes)for(const i of lanes)add('teacher',starts+i*step,i);
  };
  if(kind==='reference'){
    clock(0,work.goal);clock(bar,work.goal);
    return {take,events,duration:bar*2+.16,step};
  }
  const intro=kind==='practice'&&c.demo!=='none'?bar:0;
  const gap=kind==='practice'&&c.demo==='echo'?bar:0;
  if(intro)clock(0,work.goal);
  if(gap)clock(intro+bar,work.goal);
  clock(intro,kind==='practice'&&c.cuts.length?[0,...c.cuts]:null);
  clock(intro+bar+gap,kind==='practice'&&c.cuts.length?[0,...c.cuts]:null);
  for(const event of take.absolute)add('learner',event.at+intro+(event.bar===1?gap:0),event.slot);
  return {take,events:events.sort((a,b)=>a.time-b.time),duration:intro+2*bar+gap+.16,step};
}
