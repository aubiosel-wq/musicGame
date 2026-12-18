const F=Object.freeze;
export const BARS=16, BAR=8, END=BARS*BAR;
export const VERSIONS=F(['a','b']);
export const CARRIERS=F({
 felt:F({name:'丝 · 柔三角',wave:'triangle'}),
 reed:F({name:'簧 · 方波',wave:'square'}),
 glass:F({name:'笛 · 正弦',wave:'sine'})
});
export const SUPPORT=F({round:F({name:'圆音垫',wave:'sine'}),grain:F({name:'带纹音垫',wave:'triangle'})});
const H=(key,root,third)=>F({key,root,pcs:F([0,third,7].map(q=>(root+q)%12))});
const C=H('I',48,4),Am=H('vi',45,3),Dm=H('ii',50,3),G=H('V',43,4),Fmaj=H('IV',41,4);
const Dm0=H('i',50,3),Bf=H('VI',46,4),Gm=H('iv',43,3),A=H('V',45,4),F3=H('III',41,4);
const clip=(notes)=>F(notes.map(([at,d,pitch])=>F({at,d,pitch})));
function brief(raw){
 return F({...raw,harmony:F(raw.harmony),tune:F(raw.tune.map(clip)),windows:F(raw.windows.map(F)),anchor:F(raw.anchor)});
}
const head=[[0,2,60],[2,1,64],[3,1,67],[5,2,72]];
const trHead=[[0,1,69],[1,2,65],[4,2,62],[6,1,65]];
export const BRIEFS=F({
 guide:brief({id:'guide',name:'潮塔 · C 大调',tempo:144,tonic:60,returnBar:8,anchor:[0,3,7,8,14,15],
  harmony:[C,Am,Dm,G,C,Fmaj,Dm,G,C,Am,Fmaj,G,C,Fmaj,G,C],
  tune:[
   head,[[0,2,69],[2,1,67],[4,3,64]],[[0,2,65],[3,1,69],[4,3,74]],[[0,2,71],[3,1,69],[4,4,67]],
   [[0,1,64],[1,2,67],[4,2,76],[6,2,72]],[[0,2,69],[2,2,72],[5,2,65]],[[0,2,65],[2,1,67],[4,3,69]],[[0,2,71],[3,1,74],[4,4,67]],
   head,[[0,2,72],[2,1,69],[4,3,64]],[[0,2,69],[2,1,67],[4,3,65]],[[0,2,74],[3,1,71],[4,3,67]],
   [[0,2,72],[2,1,67],[4,3,64]],[[0,2,65],[3,1,69],[4,3,72]],[[0,2,71],[3,1,69],[4,3,67]],[[0,8,60]]
  ],
  windows:[{bar:3,target:'density',answer:'denser-b',hint:'属和弦暂停处，B 的伴奏攻击应多于 A；主奏音色与支撑音色不变。'},
   {bar:8,target:'carrier',answer:'carrier-only',hint:'回句入口，只换 A/B 主奏音色。旋律实音、起点、时值和伴奏不动。'}]}),
 transfer:brief({id:'transfer',name:'岛脊 · D 小调',tempo:150,tonic:62,returnBar:12,anchor:[0,3,7,12,14,15],
  harmony:[Dm0,Bf,Gm,A,Dm0,F3,Gm,A,Dm0,Bf,Gm,A,Dm0,Gm,A,Dm0],
  tune:[
   trHead,[[0,2,65],[2,2,70],[5,3,74]],[[0,1,67],[1,2,70],[4,3,74]],[[0,2,73],[3,1,71],[4,4,69]],
   [[0,3,77],[3,1,74],[5,2,69]],[[0,2,69],[2,2,72],[5,3,77]],[[0,2,74],[3,1,72],[4,3,70]],[[0,2,73],[2,2,76],[5,3,69]],
   [[0,2,65],[2,2,69],[5,2,62]],[[0,2,70],[3,1,74],[4,3,77]],[[0,2,74],[3,1,70],[4,3,67]],[[0,2,73],[2,2,69],[5,3,64]],
   trHead,[[0,3,70],[3,1,74],[5,2,67]],[[0,2,73],[3,1,69],[4,3,64]],[[0,8,62]]
  ],
  windows:[{bar:6,target:'density',answer:'denser-a',hint:'转向处，这次 A 的伴奏攻击应多于 B；保持同样主奏和支撑音色。'},
   {bar:12,target:'support',answer:'support-only',hint:'尾声唤回开头。保留同一主奏；只换支撑声部的音色，密度、音高和和弦根音不变。'}]})
});
export const BLOCKS=F(['陈述','对照','再现区','尾声']);
export const DECISIONS=F({
 density:F([['denser-a','A 的伴奏攻击更多'],['denser-b','B 的伴奏攻击更多'],['equal','两版等密度']]),
 color:F([['carrier-only','只有主奏音色更换'],['support-only','只有支撑音色更换'],['unchanged','两者不变'],['both','两者都更换']])
});
const owned=(o,k)=>Object.hasOwn(o,k);
export const freshDraft=()=>Object.fromEntries(VERSIONS.map(id=>[id,Array.from({length:4},()=>({carrier:'felt',density:'space',support:'round',octave:0}))]));
export const seconds=(brief,t)=>t*(30/brief.tempo);
export const hz=p=>440*2**((p-69)/12);
export const midiName = midi=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][midi%12]+(Math.floor(midi/12)-1);
const pc=p=>(p%12+12)%12;
export function validDraft(d){
 return VERSIONS.every(v=>Array.isArray(d?.[v])&&d[v].length===4&&d[v].every(x=>x&&owned(CARRIERS,x.carrier)&&owned(SUPPORT,x.support)&&['space','pulse'].includes(x.density)&&[0,12].includes(x.octave)));
}
export const leadReference=c=>c.tune.flatMap((bar,i)=>bar.map(n=>({...n,t:i*BAR+n.at,lane:'lead',bar:i})));
export function fullScore(c,d,v){
 if(!validDraft(d)||!VERSIONS.includes(v))throw RangeError('invalid orchestration');
 const lead=leadReference(c).map(n=>{
  const x=d[v][n.bar>>2];
  return {...n,lane:'lead',pitch:n.pitch+x.octave,voice:x.carrier,wave:CARRIERS[x.carrier].wave};
 });
 const colors=[],roots=[];
 for(let i=0;i<BARS;i++){
  const at=i*BAR,h=c.harmony[i],x=d[v][i>>2],on=x.density==='space'?[0]:[0,2,4,6];
  roots.push({t:at,d:BAR,pitch:h.root,lane:'root',voice:'root',wave:'sine',bar:i});
  for(const k of on)for(const tone of h.pcs.slice(1)){
   colors.push({t:at+k,d:x.density==='space'?6:1,pitch:48+tone,lane:'support',voice:x.support,wave:SUPPORT[x.support].wave,bar:i});
  }
 }
 return {id:v,end:END,notes:[...lead,...roots,...colors].sort((a,b)=>a.t-b.t||a.lane.localeCompare(b.lane)||a.pitch-b.pitch)};
}
export const whole=(c,d,v)=>fullScore(c,d,v);
export function excerpts(c,d,i){
 const window=c.windows[i];if(!window)throw RangeError('invalid excerpt');
 const start=window.bar*BAR;
 const shift=(e,offset)=>({...e,t:e.t-start+offset});
 const a=fullScore(c,d,'a').notes.filter(e=>e.bar===window.bar).map(e=>shift(e,0));
 const b=fullScore(c,d,'b').notes.filter(e=>e.bar===window.bar).map(e=>shift(e,BAR+2));
 return {id:'pair-'+i,end:BAR*2+2,notes:[...a,...b]};
}
const arrEqual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const signature=(notes,key=false)=>notes.map(({t,d,pitch,voice})=>key?[t,d,pitch,voice]:[t,d,pitch]);
export function inspect(c,plans){
 const valid=VES=>VES&&Array.isArray(VES.notes)&&VES.end===END;
 if(!valid(plans.a)||!valid(plans.b))return {pass:false,identity:false,anchors:false,windows:[]};
 const universe=Object.values(plans).flatMap(x=>x.notes);
 const expected=signature(leadReference(c));
 const identity=VERSIONS.every(v=>arrEqual(signature(plans[v].notes.filter(e=>e.lane==='lead')),expected));
 const roots=c.harmony.map((h,i)=>[i*BAR,BAR,h.root]);
 const durations=universe.every(n=>Number.isInteger(n.t)&&Number.isInteger(n.d)&&n.d>0&&n.t>=0&&n.t+n.d<=END&&n.bar*BAR<=n.t&&n.t+n.d<=(n.bar+1)*BAR);
 const anchors=durations&&VERSIONS.every(v=>arrEqual(signature(plans[v].notes.filter(e=>e.lane==='root')),roots)
   &&plans[v].notes.filter(e=>e.lane==='support').every(n=>c.harmony[n.bar]?.pcs.includes(pc(n.pitch))));
 const windows=c.windows.map(w=>{
  const subset=(v,lane)=>plans[v].notes.filter(n=>n.lane===lane&&n.bar===w.bar);
  const a=subset('a','lead'),b=subset('b','lead'),x=subset('a','support'),y=subset('b','support');
  const nA=new Set(x.map(e=>e.t)).size,nB=new Set(y.map(e=>e.t)).size;
  const density=nA===nB?'equal':nA>nB?'denser-a':'denser-b';
  const sameLead=a.length>0&&b.length>0&&arrEqual(signature(a,true),signature(b,true));
  const sameSupport=arrEqual(signature(x,true),signature(y,true));
  const sameSupportNotes=arrEqual(signature(x),signature(y));
  const aLead=a.map(n=>n.voice),bLead=b.map(n=>n.voice),leadChanged=!arrEqual(aLead,bLead);
  const xVoice=new Set(x.map(n=>n.voice)),yVoice=new Set(y.map(n=>n.voice));
  const sharedSupportVoice=[...xVoice].length===1&&[...yVoice].length===1&&[...xVoice][0]===[...yVoice][0];
  const supportChanged=!sharedSupportVoice;
  const observed=w.target==='density'?density:leadChanged?(supportChanged?'both':'carrier-only'):(supportChanged?'support-only':'unchanged');
  const contrast=w.target==='density'
   ?sameLead&&sharedSupportVoice&&observed===w.answer
   :w.target==='carrier'?sameSupport&&sameSupportNotes&&observed===w.answer: sameLead&&sameSupportNotes&&observed===w.answer;
  return {bar:w.bar,nA,nB,observed,contrast};
 });
 return {pass:identity&&anchors&&windows.every(x=>x.contrast),identity,anchors,windows};
}
export function grade(c,d,listened,answers){
 if(!validDraft(d))return {pass:false,identity:false,anchors:false,windows:[]};
 const m=inspect(c,{a:whole(c,d,'a'),b:whole(c,d,'b')});
 const windows=m.windows.map((x,i)=>({...x,heard:listened[i]===true,decision:answers[i]===x.observed}));
 return {...m,windows,pass:m.pass&&windows.every(w=>w.heard&&w.decision)};
}
