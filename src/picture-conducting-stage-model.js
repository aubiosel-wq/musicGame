const f=Object.freeze;
export const TEMPOS=f([72,80,90,96,100,108,112,120,132,144]);
export const METERS=f([3,4,5]);
export const CUT_TOL=.035;
export const LIVE_TOL=.165;
export const QUIET_TOL=.135;
export const CUES=f({
 a:f({id:'a',key:'1',name:'铜色呼应',notes:f([62,67,71])}),
 b:f({id:'b',key:'2',name:'青色交替',notes:f([74,69,71])}),
 c:f({id:'c',key:'3',name:'紫色引入',notes:f([65,68,74])}),
});
function picture({anchors,meters,events,quiet,shots,...props}){
 return f({...props,anchors:f(anchors),meters:f(meters),shots:f(shots),
  events:f(events.map(([id,time,action])=>f({id,time,action}))),quiet:f(quiet)});
}
export const PICTURES=f({
 guide:picture({
  id:'guide',title:'运河灯闸', palette:'canal', briefing:'吊灯摆正、渡船越门、缆轴锁住。水边投影掠过时不发新提示。',
  anchors:[.600,3.000,4.500,7.500],meters:[4,3,5],shots:['桥灯','运河','绞盘'],
  events:[['a',1.800,'灯罩转正'],['b',3.000,'渡船越门'],['c',5.700,'缆轴锁住']],
  quiet:{time:4.000,action:'水面倒影掠过'},
 }),
 transfer:picture({
  id:'transfer',title:'纸鸢机库',palette:'hangar',briefing:'配重落位、翼面摊开、纸鸢离台。棚内反光扫过时不发新提示。',
  anchors:[.500,2.750,5.250,7.650],meters:[3,5,4],shots:['配重','展翼','放飞'],
  events:[['b',1.250,'配重落位'],['c',4.250,'翼面摊开'],['a',5.250,'纸鸢离台']],
  quiet:{time:3.250,action:'棚顶反光扫过'},
 }),
});
const dataOK=rows=>Array.isArray(rows)&&rows.length===3&&[...rows].every(r=>r&&METERS.includes(r.meter)&&TEMPOS.includes(r.bpm));
export const initialMap=()=>Array.from({length:3},()=>({meter:4,bpm:100}));
export function beatMap(scene,rows){
 if(!dataOK(rows))return null;
 let t=scene.anchors[0],beats=[],edges=[t];
 for(const [i,r] of rows.entries()){
  const step=60/r.bpm;
  for(let j=0;j<r.meter;j++)beats.push({index:beats.length,section:i,beat:j+1,at:t+j*step,accent:j===0});
  t+=r.meter*step;edges.push(t);
 }
 return {edges,beats};
}
export function gradeGrid(scene,plan){
 if(!plan)return {pass:false,meter:false,cuts:false,errors:[]};
 const meter=scene.meters.every((value,i)=>plan.beats.filter(b=>b.section===i).length===value);
 const errors=plan.edges.map((t,i)=>t-scene.anchors[i]);
 const cuts=errors.length===scene.anchors.length&&errors.every(err=>Math.abs(err)<=CUT_TOL+1e-7);
 return {pass:meter&&cuts,meter,cuts,errors};
}
export function gradeMap(scene,rows){return gradeGrid(scene,beatMap(scene,rows));}
export function picturedAt(scene,t){
 const section=Math.min(2,Math.max(0,scene.anchors.filter(edge=>edge<=t).length-1));
 const event=[...scene.events.map(e=>({...e,silent:false})),{...scene.quiet,silent:true}]
   .sort((a,b)=>a.time-b.time).filter(e=>e.time<=t+1e-8).at(-1);
 return {section,event:event??null,before:t<scene.anchors[0],done:t>=scene.anchors.at(-1)};
}
function nearestBeat(grid,t){
 if(!grid?.beats.length)return null;
 return grid.beats.reduce((left,right)=>Math.abs(right.at-t)<Math.abs(left.at-t)?right:left);
}
export function tryCue(scene,grid,prior,id,time){
 if(!Object.hasOwn(CUES,id)||!Number.isFinite(time)||time<0)return {accepted:false,reason:'invalid'};
 if(Math.abs(time-scene.quiet.time)<=QUIET_TOL+1e-7)return {accepted:false,reason:'quiet'};
 const expected=scene.events.find(e=>Math.abs(e.time-time)<=LIVE_TOL+1e-7);
 if(!expected)return {accepted:false,reason:'picture'};
 const beat=nearestBeat(grid,time);
 if(!beat||Math.abs(beat.at-time)>LIVE_TOL+1e-7||Math.abs(beat.at-expected.time)>LIVE_TOL+1e-7)
  return {accepted:false,reason:'offbeat'};
 if(expected.id!==id)return {accepted:false,reason:'piece'};
 if(prior.some(x=>x.id===id))return {accepted:false,reason:'repeat'};
 return {accepted:true,id,time,target:expected.time,beat:beat.index,delta:time-expected.time};
}
export function summarizeLive(scene,hits,blocked,complete,mapReady=true){
 const count=mapReady?scene.events.filter(e=>hits.some(h=>h.id===e.id)).length:0;
 return {pass:complete&&count===scene.events.length&&blocked.length===0,count,blocked:blocked.length,complete:Boolean(complete)};
}
export function gradePaper(scene,grid,assignments){
 const hits=[],blocked=[];
 if(!gradeGrid(scene,grid).pass)return summarizeLive(scene,hits,blocked,false,false);
 for(const [id,index] of Object.entries(assignments)){
  const b=grid.beats.find(beat=>beat.index===index);
  if(!b)continue;
  const outcome=tryCue(scene,grid,hits,id,b.at);
  if(outcome.accepted)hits.push(outcome);else blocked.push(outcome);
 }
 return summarizeLive(scene,hits,blocked,true);
}
// Convert a native DOM event's timestamp to the audio-clock timeline. Support both
// modern time-origin relative and legacy epoch timestamps; a future/invalid event cannot pass.
export function inputTime(stamp,performanceNow,timeOrigin,audioNow,startedAt){
 if(![stamp,performanceNow,timeOrigin,audioNow,startedAt].every(Number.isFinite)||stamp<=0)return null;
 const relative=stamp>1e12?stamp-timeOrigin:stamp;
 const age=(performanceNow-relative)/1000;
 if(relative<0||age<-.015)return null;
 return audioNow-startedAt-Math.max(0,age);
}
export const seconds=t=>Number(t).toFixed(3)+' s';
