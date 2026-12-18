const f=Object.freeze;
export const MARKS=f(Object.fromEntries(Array.from({length:9},(_,i)=>[
  'LCR'[i%3]+(1+Math.floor(i/3)),f([[-2.8,0,2.8][i%3],[1.15,3.25,5.40][Math.floor(i/3)]]),
])));
export const FIELDS=f(['opening','reply','leadClose','replyClose']);
export const FRAME=f({opening:'开场 · 先声角色',reply:'应答 · 入场角色',leadClose:'尾声 · 先声角色',replyClose:'尾声 · 入场角色'});
const note=(role,at,pitch,length)=>f({role,at,pitch,length});
const charter=(data)=>f({...data,seat:f(data.seat),wing:f(data.wing),flat:f(data.flat),protected:f(data.protected),entries:f(data.entries),
  transit:f(data.transit),names:f(data.names),script:f(data.script.map(x=>f(x))),score:f(data.score)});
export const SCENES=f({
 guide:charter({
  id:'guide',label:'灯守与渡客',tempo:92,lead:'a',reply:'b',seat:[0,-4.10],wing:[-4.90,2.60],flat:[-.80,.80,2.25,2.95],
  names:{a:'守灯人',b:'渡客'},protected:[.45,2.50],entries:[1.10,2.55,3.50],entrySpan:1.15,transit:[6.40,8.00],response:4,end:12,
  script:[[.45,2.50,'守灯人：别让灯火离开水面。'],[3.90,6.10,'渡客：我在桥下听见了。'],[8.19,10.85,'两人：把灯留到天亮。']],
  score:[note('a',.50,67,.53),note('a',1.25,69,.50),note('a',2.00,67,.42),
    note('b',4.00,62,.52),note('b',4.75,65,.46),note('b',5.50,67,.56),
    note('a',8.25,67,.66),note('b',8.25,64,.61),note('a',9,64,.75),note('b',9,60,.70),note('a',10,67,.70),note('b',10,62,.70)],
 }),
 transfer:charter({
  id:'transfer',label:'纸鸢与送信人',tempo:106,lead:'b',reply:'a',seat:[2.45,-3.85],wing:[4.90,2.60],flat:[.85,2.25,2.25,3.12],
  names:{a:'放鸢人',b:'送信人'},protected:[.80,3.10],entries:[.95,3.15,4.20],entrySpan:1.20,transit:[7.30,9.00],response:4.8,end:13,
  script:[[.80,3.10,'送信人：你的回信压在尺下。'],[4.75,6.90,'放鸢人：我看见结线了。'],[9.17,12.10,'两人：等风口开，再放。']],
  score:[note('b',1.00,65,.61),note('b',1.75,62,.50),note('b',2.42,64,.55),
    note('a',4.80,69,.47),note('a',5.40,67,.56),note('a',6.15,70,.66),
    note('a',9.25,67,.67),note('b',9.25,64,.65),note('a',10.25,72,.67),note('b',10.25,68,.62),note('a',11.25,69,.71),note('b',11.25,65,.70)],
 }),
});
export const GUIDE_BLOCKING=f({opening:'L1',reply:'L2',leadClose:'C1',replyClose:'L1',entry:1});
export const blank=()=>({opening:null,reply:null,leadClose:null,replyClose:null,entry:null});
const valid=(c,d)=>Boolean(d&&FIELDS.every(field=>Object.hasOwn(MARKS,d[field]))&&Number.isInteger(d.entry)&&d.entry>=0&&d.entry<c.entries.length);
export const complete=valid;
const clamp=t=>Math.max(0,Math.min(1,t));
const lerp=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*clamp(t));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function hitsFlat(from,to,rect){
 let lo=0,hi=1;
 for(const [i,[min,max]] of [[rect[0],rect[1]],[rect[2],rect[3]]].entries()){
  const d=to[i]-from[i];
  if(!d){if(from[i]<min||from[i]>max)return false;continue;}
  const a=(min-from[i])/d,b=(max-from[i])/d;
  lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));if(lo>hi)return false;
 }
 return true;
}
export function otherInView(seat,target,other){
 const x=target[0]-seat[0],z=target[1]-seat[1],ox=other[0]-seat[0],oz=other[1]-seat[1];
 const t=(x*ox+z*oz)/(x*x+z*z);
 return t>0&&t<.94&&Math.hypot(ox-t*x,oz-t*z)<.43;
}
const opposite=k=>k==='a'?'b':'a';
export function at(c,d,role,time){
 const [move0,move1]=c.transit,k=(time-move0)/(move1-move0);
 const lead=MARKS[d?.opening],reply=MARKS[d?.reply],leadClose=MARKS[d?.leadClose],replyClose=MARKS[d?.replyClose];
 const start=c.entries[d?.entry];
 if(role===c.lead){
  if(!lead)return null;
  return leadClose?lerp(lead,leadClose,k):lead;
 }
 if(!reply||!Number.isFinite(start))return c.wing;
 return time<move0?lerp(c.wing,reply,(time-start)/c.entrySpan):lerp(reply,replyClose??reply,k);
}
export function heard(c,d,role,time){
 const point=at(c,d,role,time),other=at(c,d,opposite(role),time);
 if(!point)return {gain:0,pan:0,blocked:false,body:false};
 const blocked=hitsFlat(c.seat,point,c.flat),body=Boolean(other&&otherInView(c.seat,point,other));
 const gain=1/(1+.105*distance(c.seat,point))*(blocked?.31:1)*(body?.52:1);
 const pan=Math.max(-.7,Math.min(.7,(point[0]-c.seat[0])/8));
 return {gain,pan,blocked,body};
}
function closest(c,d){
 const start=c.entries[d.entry],pieces=[0,start,start+c.entrySpan,...c.transit,c.end].sort((a,b)=>a-b);
 const relative=t=>{const a=at(c,d,c.lead,t),b=at(c,d,c.reply,t);return [a[0]-b[0],a[1]-b[1]];};
 return pieces.slice(0,-1).map((time,i)=>{
  const x=relative(time),e=relative(pieces[i+1]),v=[e[0]-x[0],e[1]-x[1]];
  const norm=v[0]**2+v[1]**2,t=norm?clamp(-(x[0]*v[0]+x[1]*v[1])/norm):0;
  return {distance:Math.hypot(x[0]+t*v[0],x[1]+t*v[1]),at:time+t*(pieces[i+1]-time)};
 }).reduce((a,b)=>a.distance<=b.distance?a:b);
}
export function judge(c,d){
 if(!valid(c,d))return {pass:false,complete:false,issues:[]};
 const notes=c.score.map(n=>({...n,...heard(c,d,n.role,n.at)})),bad=[];
 const first=MARKS[d.opening],reply=MARKS[d.reply],lc=MARKS[d.leadClose],rc=MARKS[d.replyClose],length=c.transit[1]-c.transit[0];
 const en=c.entries[d.entry]+c.entrySpan;
 if(en>c.response+1e-7)bad.push({id:'entry',at:c.response,role:c.reply});
 const legs=[{from:c.wing,to:reply,span:c.entrySpan,role:c.reply,at:c.entries[d.entry]},
  {from:first,to:lc,span:length,role:c.lead,at:c.transit[0]},{from:reply,to:rc,span:length,role:c.reply,at:c.transit[0]}];
 for(const l of legs){
  if(hitsFlat(l.from,l.to,c.flat))bad.push({id:'flat-path',at:l.at,role:l.role});
  if(distance(l.from,l.to)>4.7*l.span+1e-7)bad.push({id:'travel',at:l.at,role:l.role});
 }
 const separation=closest(c,d);
 if(separation.distance<1.25-1e-7)bad.push({id:'separation',at:separation.at});
 if(hitsFlat(first,reply,c.flat))bad.push({id:'partners',at:c.response});
 if(hitsFlat(lc,rc,c.flat)||distance(lc,rc)<1.4-1e-7)bad.push({id:'partners',at:c.transit[1]});
 const [start,end]=c.protected,n=Math.ceil((end-start)/.05);
 const inaud=notes.find(q=>q.gain<.50-1e-7);
 if(inaud)bad.push({id:'level',at:inaud.at,role:inaud.role});
 const view=notes.find(q=>q.blocked||q.body);
 if(view)bad.push({id:'view',at:view.at,role:view.role});
 const interruption=Array.from({length:n+1},(_,i)=>start+(end-start)*i/n).find(t=>
   hitsFlat(c.seat,first,c.flat)||otherInView(c.seat,first,at(c,d,c.reply,t)));
 if(interruption!==undefined)bad.push({id:'protected',at:interruption,role:c.lead});
 return {pass:bad.length===0,complete:true,issues:bad,minimum:separation.distance,worstGain:Math.min(...notes.map(n=>n.gain))};
}
export function take(c,d,{neutral=false}={}){
 const step=60/c.tempo;
 return {duration:c.end*step+.13,step,events:c.score.map(x=>({...x,t:x.at*step,seconds:x.length*step,
  ...(neutral?{gain:.65,pan:0,blocked:false,body:false}:heard(c,d,x.role,x.at)),
 }))};
}
export function compare(c,previous,current){
 if(!judge(c,previous).pass||!judge(c,current).pass)return {pass:false,priorValid:judge(c,previous).pass,currentValid:judge(c,current).pass,change:0};
 const a=take(c,previous).events,b=take(c,current).events;
 const changes=b.map((n,i)=>Math.abs(n.gain-a[i].gain));
 const change=Math.max(...changes);
 return {pass:change>=.05-1e-7,priorValid:true,currentValid:true,change,index:changes.indexOf(change)};
}
