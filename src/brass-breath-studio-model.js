const PITCH=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const pitchName=(n)=>PITCH[n%12]+(Math.floor(n/12)-1);
const note=(rows)=>Object.freeze(rows.map(([at,len,pitch],i)=>Object.freeze({id:'n'+i,at,len,pitch})));
const make=(id,title,bpm,bar,total,entry,notes,sites)=>Object.freeze({id,title,bpm,bar,total,entry,notes:note(notes),sites:Object.freeze(sites.map(Object.freeze))});
export const CASES=Object.freeze({
  guide:make('guide','钟楼回句 · F 大调',80,8,32,24,[
    [0,2,65],[2,2,67],[4,3,69],[8,2,70],[10,2,69],[12,4,67],
    [16,2,65],[18,2,69],[20,4,72],[24,4,65],[28,2,64],[30,2,65],
  ],[
    {id:'n2',reason:'rest',minKeep:3,description:'第一分句收尾已有一格休止；保留音尾，不必为气口剪音。'},
    {id:'n5',reason:'release',minKeep:2,description:'答句在此结束，可略提早收尾；后面的预备音及合奏入口仍按谱进入。'},
  ]),
  transfer:make('transfer','河湾答句 · E♭ 大调',104,6,24,18,[
    [0,1,63],[1,1,67],[2,1,70],[3,3,72],[6,2,70],[8,1,67],
    [9,2,65],[12,2,63],[14,1,65],[15,3,67],[18,3,63],[21,3,67],
  ],[
    {id:'n3',reason:'release',minKeep:2,description:'开句的长音落稳后可提前释放；答句从原拍点起音。'},
    {id:'n6',reason:'rest',minKeep:2,description:'答句收尾自带一格休止，使用它便无需缩减原写时值。'},
  ]),
});
export const blank=()=>({id:null,cut:0,breathe:1,reason:''});
export const label=(room,tick)=>'第 '+(Math.floor(tick/room.bar)+1)+' 小节第 '+(Math.floor((tick%room.bar)/2)+1)+' 拍'+(tick%2?'后半':'');
export function applyBreath(room,plan){
  return room.notes.map(n=>n.id===plan.id&&Number.isInteger(plan.cut)&&plan.cut>=0&&plan.cut<n.len?{...n,len:n.len-plan.cut}:{...n});
}
export function grade(room,plan,realized=applyBreath(room,plan)){
  const slot=room.notes.find(n=>n.id===plan.id),index=room.notes.findIndex(n=>n.id===plan.id);
  const site=room.sites.find(n=>n.id===plan.id),next=slot?room.notes[index+1]:null;
  const safeEdit=Boolean(slot&&Number.isInteger(plan.cut)&&plan.cut>=0&&plan.cut<slot.len&&plan.cut<=2);
  const minKeep=Boolean(site&&safeEdit&&slot.len-plan.cut>=site.minKeep);
  const release=slot&&safeEdit?slot.at+slot.len-plan.cut:null;
  const duration=next&&release!=null?next.at-release:0;
  const exactlySameAttacks=realized.length===room.notes.length&&room.notes.every((n,i)=>realized[i]?.id===n.id&&realized[i].at===n.at&&realized[i].pitch===n.pitch);
  const otherDurations=room.notes.every((n,i)=>n.id===plan.id?realized[i]?.len===n.len-plan.cut:realized[i]?.len===n.len);
  const entryWritten=realized.find(n=>n.at===room.entry),entryOriginal=room.notes.find(n=>n.at===room.entry);
  const entry=exactlySameAttacks&&otherDurations&&entryWritten?.id===entryOriginal?.id&&entryWritten?.pitch===entryOriginal?.pitch&&entryWritten?.len===entryOriginal?.len;
  const gap=Boolean(next&&next.at<room.entry&&[1,2].includes(plan.breathe)&&duration>=plan.breathe);
  const phrase=Boolean(site&&minKeep&&plan.reason===site.reason&&(site.reason==='rest'?plan.cut===0:plan.cut>0));
  return {entry,gap,phrase,release,duration,site:site?.description??null,passed:entry&&gap&&phrase};
}
export function audioPlan(room,plan,mode='draft'){
  const step=30/room.bpm,source=mode==='baseline'?room.notes:applyBreath(room,plan),events=[];
  if(mode!=='accomp')for(const n of source)events.push({
    part:'brass',id:n.id,pitch:n.pitch,at:n.at*step,duration:n.len*step,entry:n.at===room.entry,
  });
  if(mode!=='solo')for(let tick=0;tick<room.total;tick+=2){
    events.push({part:'cello',pitch:tick<room.entry?(room.id==='guide'?41:39):(room.id==='guide'?53:51),
      at:tick*step,duration:step*(tick%room.bar===0?1.25:.68),entry:tick===room.entry});
    if(tick%room.bar===0)events.push({part:'pulse',pitch:tick===room.entry?83:78,at:tick*step,duration:.077,entry:tick===room.entry});
  }
  return {events:events.sort((a,b)=>a.at-b.at),duration:room.total*step+.14};
}
