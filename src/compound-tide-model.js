export const TICKS=12;
export const ANCHORS=[0,3,6,9];
const build=(id,name,bpm,timbre,bass,melody,emphasis)=>({id,name,bpm,timbre,bass,melody,emphasis});
export const CASES=[
  build('coach','水门的三步脚印',76,'triangle',[48,55,45,53],[67,69,71,72,71,69,69,71,72,74,72,71],[0,3,6,9]),
  build('steel','钢片浪涌',92,'sine',[50,57,47,55],[null,74,76,77,79,77,76,74,72,71,72,74],[0,2,4,6,8,10]),
  build('shore','暗湾木笛',66,'triangle',[53,60,50,58],[72,null,76,77,76,74,null,72,74,76,77,76],[1,4,7,10]),
  build('late','岛屿回声',105,'sine',[43,50,47,48],[67,69,71,null,74,72,71,null,69,67,66,67],[0,2,4,7,9,11]),
];
export const tickSec=c=>20/c.bpm;
export const hz=m=>440*2**((m-69)/12);
export const slotLabel=i=>'第 '+(Math.floor(i/6)+1)+' 小节第 '+(i%6+1)+' 个八分位置';
export function take(c,mode,marks=[]){
  const step=tickSec(c), base=Array.from({length:TICKS},(_,i)=>({tick:i,at:i*step,dur:.037,hz:1480,amp:.018,type:'sine',voice:'grid'}));
  const accents=(
    mode==='compound'?ANCHORS: mode==='triple'?[0,2,4,6,8,10]: mode==='marked'?marks:[]
  ).map(i=>({tick:i,at:i*step,dur:.11,hz:194,amp:.125,type:'triangle',voice:'pulse'}));
  const band=mode!=='phrase'&&mode!=='marked'?[]:[
    ...(mode==='phrase'?ANCHORS.map((i,k)=>({tick:i,at:i*step,dur:step*2.55,hz:hz(c.bass[k]),amp:.17,type:'triangle',voice:'bass'})):[]),
    ...c.melody.flatMap((m,i)=>m==null?[]:[{tick:i,at:i*step,dur:step*.74,hz:hz(m),amp:c.emphasis.includes(i)?.128:.067,type:c.timbre,voice:'melody'}]),
  ];
  return [...base,...accents,...band].sort((a,b)=>a.at-b.at);
}
export function grade(marks){
  const ordered=[...new Set(marks.filter(n=>Number.isInteger(n)&&n>=0&&n<12))].sort((a,b)=>a-b);
  const bars=[0,1].map(b=>{
    const local=ordered.filter(n=>Math.floor(n/6)===b).map(n=>n%6);
    const equal=row=>row.length===local.length&&row.every((n,i)=>n===local[i]);
    const code=equal([0,3])?'correct':equal([0,2,4])?'triple':local.length===6?'subdivision':local.length!==2?'count':'phase';
    return {local,code,correct:code==='correct'};
  });
  return {bars,passed:bars.every(r=>r.correct)};
}
