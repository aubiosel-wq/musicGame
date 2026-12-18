// Simplified conductor-view checkpoints, not a kinematic or certification standard.
export const ANCHOR=Object.freeze([0,.03]);
const g=(title,x,y,r=.14)=>Object.freeze({title,x,y,r});
export const GATES=Object.freeze({
 P:g('向上预备',0,.84), Q:g('左侧预备',-.75,.58), one:g('第一拍 · 下',0,-.64),
 two:g('第二拍 · 向内',-.72,-.23), three:g('第三拍 · 向外',.72,-.18),four:g('第四拍 · 上',.16,.48),
 R:g('收拍预备',-.41,.43), C:g('截音',-.41,.04),
});
const FIELD=Object.freeze(['one','two','three','four']);
const make=(bpm,first,strokes,window)=>Object.freeze({bpm,first,strokes:Object.freeze(strokes),window});
export const PATTERNS=Object.freeze({
 guided:make(72,'一拍', ['P',...FIELD,...FIELD,'R','C'],.29),
 transfer:make(104,'三拍弱起', ['Q','three','four',...FIELD,'R','C'],.19),
});
const at=(gate)=>[gate.x,gate.y];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
export function makeRound(which) {
 const p=PATTERNS[which],beat=60/p.bpm,count=p.strokes.length-3;
 const times=[3,...Array.from({length:count},(_,i)=>4+i),4+count,4+count+.58].map(n=>n*beat);
 return {...p,mode:which,beat,times,duration:times.at(-1)+Math.max(.45,beat*.8)};
}
export function beginTrace(x,y,t) {
 if(![x,y,t].every(Number.isFinite)||dist([x,y],ANCHOR)>.20)return null;
 return {index:0, marks:[],errors:[],origin:[x,y],start:t,last:[x,y],lastT:t,samples:0,latch:null};
}
export function keyboardTrace() { return {index:0,marks:[],errors:[]}; }
export function keyStroke(trace,round,token,time) {
 if(trace.index>=round.strokes.length||!GATES[token]||!Number.isFinite(time))return null;
 if(token!==round.strokes[trace.index]){
  trace.errors.push({code:token===round.strokes[trace.index-1]?'repeat':'order',index:trace.index});
  return {accepted:false,error:trace.errors.at(-1).code};
 }
 trace.marks.push({token,time});trace.index++;
 return {accepted:true,token};
}
export function traceStroke(trace,round,x,y,t) {
 if(!trace||trace.index>=round.strokes.length||![x,y,t].every(Number.isFinite)||t<=trace.lastT)return null;
 const next=round.strokes[trace.index],point=[x,y],jump=dist(point,trace.last);
 const tag=[next,...FIELD.filter(name=>name!==next)].find(name=>dist(point,at(GATES[name]))<=GATES[name].r)??null;
 const previous=trace.last, entryTime=t-trace.lastT;
 trace.samples+=jump>.017?1:0;
 if(jump>.56 && (t-trace.lastT)<.18) {
  trace.errors.push({code:'jump',index:trace.index});
  trace.latch=tag;trace.last=point;trace.lastT=t;
  return {accepted:false,error:'jump'};
 }
 const newly=tag!==null&&tag!==trace.latch;
 trace.latch=tag;trace.last=point;trace.lastT=t;
 if(!newly)return null;
 if(tag!==next){
  if(!FIELD.includes(next)&&next!=='R'&&next!=='C')return null;
  const code=tag===round.strokes[trace.index-1]?'repeat':'order';
  trace.errors.push({code,index:trace.index});return {accepted:false,error:code};
 }
 const target=at(GATES[next]),wanted=sub(target,trace.origin),actual=sub(point,trace.origin),entry=sub(point,previous);
 const ideal=Math.hypot(...wanted), traveled=Math.hypot(...actual), entrySize=Math.hypot(...entry);
 const approach=ideal>0&&traveled>0?dot(wanted,actual)/(ideal*traveled):0;
 const tangent=ideal>0&&entrySize>0?dot(wanted,entry)/(ideal*entrySize):0;
 if(trace.samples<3||t-trace.start<.075||traveled<Math.min(.23,ideal*.55)||approach<.72||tangent<.25){
  trace.errors.push({code:'direction',index:trace.index});return {accepted:false,error:'direction'};
 }
 const velocity=entrySize/entryTime;
 trace.marks.push({token:next,time:t});trace.index++;trace.origin=point;trace.start=t;trace.samples=0;
 return {accepted:true,token:next,velocity};
}
export function gradeRound(round,trace) {
 const hits=round.times.map((expected,i)=>{
  const mark=trace?.marks[i];
  if(mark?.token!==round.strokes[i])return null;
  const delta=Math.round((mark.time-expected)*1000);
  return {delta,onTime:Math.abs(delta)<=Math.round(round.window*1000)};
 });
 const timed=hits.filter(h=>h?.onTime).length,closed=Boolean(hits.at(-1)?.onTime);
 const countOk=hits.every(Boolean), gestureOk=(trace?.errors.length??0)===0;
 return {hits,timed,closed,countOk,gestureOk,pass:countOk&&gestureOk&&closed&&timed>=Math.ceil(hits.length*.8),errors:trace?.errors??[]};
}
