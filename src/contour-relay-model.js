export const IDS=['R','A','B'];
export const DIRECTIONS={'1':'上行','0':'同音','-1':'下行'};
const normal=[0,.39,.88,1.32,1.70,2.18],stretched=[0,.42,.87,1.27,1.78,2.27];
const holds=[.25,.31,.32,.25,.34,.47];
export const CASES=[
  {id:'coach',name:'空中中继线',roots:{R:60,A:66,B:66},onsets:normal,durations:holds,timbre:'triangle',good:'A',
    offsets:{R:[0,2,2,6,3,5],A:[0,2,2,7,1,5],B:[0,2,2,2,1,5]}},
  {id:'low',name:'低区回声',roots:{R:70,A:55,B:55},onsets:stretched,durations:holds,timbre:'sine',good:'B',
    offsets:{R:[0,-2,1,1,-3,-1],A:[0,-2,2,3,-4,-1],B:[0,-2,2,2,-4,-1]}},
  {id:'glint',name:'高区折光',roots:{R:63,A:76,B:76},onsets:normal.map(n=>n*.92),durations:holds.map(n=>n*.92),timbre:'triangle',good:'A',
    offsets:{R:[0,1,-2,1,-2,1],A:[0,1,-3,2,-3,1],B:[0,1,-3,-4,-5,1]}},
  {id:'octave',name:'云上换频',roots:{R:60,A:72,B:72},onsets:stretched.map(n=>n*.94),durations:holds.map(n=>n*.94),timbre:'sine',good:'B',
    offsets:{R:[0,-3,-1,1,-2,0],A:[0,-3,-1,-1,-2,0],B:[0,-3,-1,1,-2,0]}},
];
export const intervalSeries=notes=>notes.slice(1).map((p,i)=>p-notes[i]);
export const contour=notes=>intervalSeries(notes).map(Math.sign);
export const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
export const freq=n=>440*2**((n-69)/12);
export function audio(c,id,edge=null){
  if(!IDS.includes(id))return [];
  const all=c.offsets[id].map((p,i)=>{
    const midi=c.roots[id]+p;
    return {at:c.onsets[i],dur:c.durations[i],midi,hz:freq(midi),timbre:c.timbre};
  });
  if(edge===null)return all;
  if(!Number.isInteger(edge)||edge<0||edge>4)return [];
  return all.slice(edge,edge+2).map(n=>({...n,at:n.at-all[edge].at}));
}
export function grade(c,marks,relation){
  const by={};
  for(const id of IDS){
    const target=contour(c.offsets[id]), input=marks[id]??[];
    const checks=target.map((d,i)=>input[i]===d);
    by[id]={score:checks.filter(Boolean).length,total:target.length,checks,target};
  }
  const exact=same(intervalSeries(c.offsets.R),intervalSeries(c.offsets[c.good]));
  const relationCorrect=relation===c.good;
  return {by,exact,relationCorrect,passed:relationCorrect&&IDS.every(id=>by[id].score===by[id].total)};
}
