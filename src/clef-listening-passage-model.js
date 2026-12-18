export const CLEFS=Object.freeze({
 treble:Object.freeze({anchor:'E4',letter:2,octave:4,zh:'高音谱号'}),
 bass:Object.freeze({anchor:'G2',letter:4,octave:2,zh:'低音谱号'}),
 alto:Object.freeze({anchor:'F3',letter:3,octave:3,zh:'中音谱号'}),
 tenor:Object.freeze({anchor:'D3',letter:1,octave:3,zh:'次中音谱号'}),
});
export const VOICES=Object.freeze(['upper','lower']);
const IV=Object.freeze([0,2,4,5,7,9,11]);
const LETTERS=Object.freeze(['C','D','E','F','G','A','B']);
const modulo=(n,m)=>((n%m)+m)%m;
export const STAFF_MIN=-3,STAFF_MAX=12;
export function convert(clef,step,alter=0){
 const p=CLEFS[clef];
 if(!p||!Number.isInteger(step)||step<STAFF_MIN||step>STAFF_MAX||![-1,0,1].includes(alter))return null;
 const n=p.letter+step,oct=p.octave+Math.floor(n/7),i=modulo(n,7);
 return {midi:12*(oct+1)+IV[i]+alter,text:LETTERS[i]+(alter===1?'♯':alter===-1?'♭':'')+oct};
}
const make=(id,title,bpm,key,meter,pickup,bars,clefs,anchors,upper,lower)=>{
 const end=pickup+bars*meter[0]*8/meter[1];
 return Object.freeze({id,title,bpm,key,meter:Object.freeze(meter),pickup,bars,end,clefs:Object.freeze(clefs),anchors:Object.freeze(anchors),
  score:Object.freeze({upper:Object.freeze(upper.map(x=>Object.freeze(x))),lower:Object.freeze(lower.map(x=>Object.freeze(x)))})});
};
export const ROUNDS=Object.freeze({
 guide:make('guide','冬窗 · 两条线',96,'F 大调',[4,4],2,3,{upper:'alto',lower:'bass'},
  {dominant:14,tonic:22},
  [[0,65,2],[2,69,2],[4,67,2],[6,65,3],[10,70,1],[11,69,2],[14,67,3],[17,64,1],[18,65,2],[20,67,2],[22,69,4]],
  [[2,53,4],[7,57,2],[10,58,3],[14,48,4],[18,55,2],[20,48,2],[22,53,4]]),
 transfer:make('transfer','雨夜 · 新谱架',116,'A 小调',[6,8],1,4,{upper:'treble',lower:'tenor'},
  {dominant:16,tonic:19},
  [[0,69,1],[1,72,3],[4,71,1],[5,69,2],[7,76,2],[9,74,3],[13,72,1],[14,71,2],[16,68,3],[19,69,4],[23,72,2]],
  [[1,57,3],[5,60,2],[7,64,3],[10,62,2],[13,65,2],[16,64,3],[19,57,4],[23,60,2]]),
});
export function valid(r,v,n){
 if(!VOICES.includes(v)||!n||!Number.isInteger(n.at)||!Number.isInteger(n.dur)||n.at<0||n.dur<1||n.dur>8||n.at+n.dur>r.end)return null;
 return convert(r.clefs[v],n.step,n.alter);
}
function line(d,v){return Array.isArray(d?.[v])?d[v]:[];}
export function place(r,d,v,n,remove=false){
 if(!VOICES.includes(v)||!Number.isInteger(n?.at)||n.at<0||n.at>=r.end)return null;
 const old=line(d,v).filter(a=>a.at!==n.at);
 if(!remove){
  if(!valid(r,v,n)||old.some(a=>n.at<a.at+a.dur&&a.at<n.at+n.dur))return null;
  old.push({at:n.at,dur:n.dur,step:n.step,alter:n.alter});
 }
 return Object.fromEntries(VOICES.map(k=>[k,k===v?old.sort((a,b)=>a.at-b.at):line(d,k).slice()]));
}
export function grade(r,d,harmony){
 const report={};
 for(const v of VOICES){
  const actual=line(d,v),expected=r.score[v],issues=[];
  for(const [at,midi,dur] of expected){
   const match=actual.filter(n=>n.at===at);
   if(!match.length){issues.push({type:'missing',at});continue;}
   if(match.length>1)issues.push({type:'duplicate',at});
   const n=match[0],p=valid(r,v,n);
   if(!p||p.midi!==midi)issues.push({type:'pitch',at});
   if(n.dur!==dur)issues.push({type:'length',at});
  }
  for(const n of actual){
   if(!valid(r,v,n))issues.push({type:'range',at:n.at});
   if(!expected.some(([at])=>n.at===at))issues.push({type:'extra',at:n.at});
   if(actual.some(o=>o!==n&&o.at<n.at+n.dur&&n.at<o.at+o.dur))issues.push({type:'overlap',at:n.at});
  }
  report[v]=issues;
 }
 const anchors={dominant:harmony?.dominant===r.anchors.dominant,tonic:harmony?.tonic===r.anchors.tonic};
 return {voices:report,anchors,pass:!report.upper.length&&!report.lower.length&&anchors.dominant&&anchors.tonic};
}
export function render(r,d=null,which='both'){
 if(!['both',...VOICES].includes(which))return null;
 const original=d==null,voices=which==='both'?VOICES:[which];
 if(original&&which!=='both'&&r.id!=='guide')return null;
 const step=(r.meter[1]===4?30:20)/r.bpm,count=r.meter[1]===4?4:6;
 return {duration:(r.end+count)*step,step,count,clicks:Array.from({length:count},(_,i)=>({when:i*step,accent:i%(r.meter[1]===4?2:3)===0})),
  events:voices.flatMap(v=>(original?r.score[v].map(([at,midi,dur])=>({at,midi,dur})):line(d,v)
  .flatMap(n=>{const p=valid(r,v,n);return p?[{at:n.at,midi:p.midi,dur:n.dur}]:[];}))
  .map(n=>({...n,when:(n.at+count)*step,end:(n.at+count+n.dur)*step,voice:v})))
  .sort((a,b)=>a.at-b.at||a.voice.localeCompare(b.voice))};
}
export function measure(r,t){
 if(r.pickup&&t<r.pickup)return {bar:0,tick:t,from:0,to:r.pickup};
 const span=r.meter[0]*8/r.meter[1],bar=Math.floor((t-r.pickup)/span);
 return {bar:bar+1,tick:(t-r.pickup)%span,from:r.pickup+bar*span,to:Math.min(r.end,r.pickup+(bar+1)*span)};
}
