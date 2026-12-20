const VOICES=['bass','tenor','alto','soprano'];
const EDIT=VOICES.slice(1);
const LABEL={bass:'低音 B',tenor:'男高 T',alto:'女低 A',soprano:'高音 S'};
const INK={bass:'#ffd29d',tenor:'#a2c6ee',alto:'#aee1c7',soprano:'#ecd2ca'};
const BEAM={bass:'#604c3d',tenor:'#335468',alto:'#375c54',soprano:'#64515c'};
const DEPTH={bass:-2.05,tenor:-.68,alto:.68,soprano:2.05};
const NOTES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vec=(a,b)=>a.map((n,i)=>n-b[i]);
const dot=(a,b)=>a.reduce((t,n,i)=>t+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>a.map(n=>n/Math.hypot(...a));
const isMidi=m=>Number.isInteger(m)&&m>=0&&m<=127;
const integer=Number.isInteger, finite=Number.isFinite;
const name=m=>isMidi(m)?NOTES[m%12]+(Math.floor(m/12)-1):'未写';
const area=(x,y,w,h)=>({x,y,w,h});
function literalSlots(study){
 if(!Array.isArray(study?.slots)||!study.slots.length||study.slots.length>12||!integer(study.ticks)||study.ticks<=0)return [];
 const last=study.slots.length-1;
 return study.slots.every((s,i)=>s&&isMidi(s.bassMidi)&&typeof s.figure==='string'&&integer(s.atTick)&&
  integer(s.endTick)&&s.atTick>=0&&s.atTick<s.endTick&&s.endTick<=study.ticks&&
  (i===0?s.atTick===0:s.atTick===study.slots[i-1].endTick)&&(i!==last||s.endTick===study.ticks))?study.slots:[];
}
function actual(study,slot,voice,view){
 if(voice==='bass')return study.slots[slot]?.bassMidi??null;
 const m=view.draft?.caseId===study.id?view.draft.rows?.[slot]?.[voice]:null;
 return isMidi(m)?m:null;
}
export function projectOpenFiguredBass(w,h,study,view={}){
 const slots=literalSlots(study);
 if(!slots.length||!finite(w)||!finite(h)||w<230||h<418)return {available:false,targets:[]};
 const mode=(view.mode??view.look)==='compare'?'compare':'stage';
 const selected=integer(view.slot)?clamp(view.slot,0,slots.length-1):0;
 const previous=selected>0?selected-1:null, from=slots[previous??selected].atTick, to=slots[selected].endTick;
 const rows=Math.ceil(slots.length/4), buttonTop=h-60-47*rows;
 const bounds=area(10,51,w-20,buttonTop-66);
 const track=t=>16*t/study.ticks-8, rail=m=>.64+(m-35)*.085;
 const eye=[3.8,7.1,18.8], look=[0,2,0], d=unit(vec(look,eye)), i=unit(cross(d,[0,1,0])), j=cross(i,d);
 const raw=(t,m,z)=>{const p=vec([track(t),rail(m),z],eye), dep=dot(p,d);return {x:dot(p,i)/dep,y:-dot(p,j)/dep,depth:dep};};
 const ext=[];
 for(const t of [0,study.ticks])for(const m of [26,88])for(const z of [-2.48,2.48])ext.push(raw(t,m,z));
 const xs=ext.map(p=>p.x),ys=ext.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const zoom=Math.min((bounds.w-11)/(x1-x0),(bounds.h-11)/(y1-y0));
 const point=(t,m,z)=>{
  const p=raw(t,m,z);
  return {x:bounds.x+bounds.w/2+(p.x-(x0+x1)/2)*zoom,y:bounds.y+bounds.h/2+(p.y-(y0+y1)/2)*zoom,depth:p.depth};
 };
 const xl=bounds.x+34,xr=bounds.x+bounds.w-10,yl=bounds.y+25,yr=bounds.y+bounds.h-19;
 // The comparison deliberately removes depth: the same MIDI has exactly the same Y.
 const aligned=(t,m)=>({x:xl+(t-from)/(to-from)*(xr-xl),y:yl+(84-m)/(84-39)*(yr-yl)});
 const targets=[],gap=6,w4=(w-24-3*gap)/4,w3=(w-24-2*gap)/3;
 for(let n=0;n<slots.length;n++)targets.push({...area(12+(n%4)*(w4+gap),buttonTop+Math.floor(n/4)*47,w4,44),kind:'slot',value:n});
 for(let n=0;n<EDIT.length;n++)targets.push({...area(12+n*(w3+gap),h-52,w3,44),kind:'voice',value:EDIT[n]});
 return {available:true,w,h,mode,selected,previous,from,to,bounds,point,aligned,targets};
}
export function hitOpenFiguredBass(shape,x,y){
 if(!shape?.available||!finite(x)||!finite(y))return null;
 const pick=shape.targets.find(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h);
 return pick?{kind:pick.kind,value:pick.value}:null;
}
function txt(c,msg,x,y,ink='#f3ead6',size=11,align='left',weight=575){
 c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle';c.font=weight+' '+size+'px system-ui,sans-serif';c.fillText(msg,x,y);
}
function line(c,ps,ink,width=1,dash=[]){
 if(ps.length<2)return;
 c.beginPath();c.moveTo(ps[0].x,ps[0].y);
 for(const p of ps.slice(1))c.lineTo(p.x,p.y);
 c.strokeStyle=ink;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function poly(c,ps,ink){
 c.beginPath();c.moveTo(ps[0].x,ps[0].y);
 for(const p of ps.slice(1))c.lineTo(p.x,p.y);
 c.closePath();c.fillStyle=ink;c.fill();
}
function disk(c,p,r,ink,edge){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1.15;c.stroke();}
}
function playTick(study,view){
 const p=view.play;
 return finite(p?.elapsedMs)&&finite(study.tickMs)&&study.tickMs>0&&finite(study.durationMs)&&
  p.elapsedMs>=0&&p.elapsedMs<study.durationMs&&['all','bass','upper',...EDIT].includes(p.scope)
  ? (view.reducedMotion?Math.floor(p.elapsedMs/study.tickMs):p.elapsedMs/study.tickMs):null;
}
const includes=(scope,voice)=>scope==='all'||scope===voice||(scope==='upper'&&EDIT.includes(voice));
const box=(c,b,fill,border)=>{
 c.fillStyle=fill;c.fillRect(b.x,b.y,b.w,b.h);
 if(border){c.strokeStyle=border;c.lineWidth=1;c.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);}
};
function paintPerspective(c,s,study,view,tick){
 const P=s.point,T=study.ticks, slots=study.slots;
 const deck=(a,b,m,z,width=.30)=>[P(a,m,z-width),P(b,m,z-width),P(b,m,z+width),P(a,m,z+width)];
 poly(c,deck(0,T,34,0,2.48),'#2b444b');
 poly(c,[P(0,34,2.48),P(T,34,2.48),P(T,30,2.48),P(0,30,2.48)],'#1b3039');
 for(const x of [0,T]){
  poly(c,[P(x,34,-2.43),P(x,80,-2.43),P(x,80,-2.29),P(x,34,-2.29)],'#486669');
  line(c,[P(x,36,-2.29),P(x,81,-2.29)],'#78908b');
 }
 slots.forEach((a,i)=>{
  if(s.selected===i)poly(c,deck(a.atTick,a.endTick,34.4,0,2.43),'#53635b');
  const isBar=a.atTick%(study.meter==='3/4'?6:8)===0, wide=isBar?1.25:.75;
  line(c,[P(a.atTick,34.8,-2.48),P(a.atTick,34.8,2.48)],isBar?'#c3c5a7':'#68878a',wide);
  const focus=P(a.atTick+(a.endTick-a.atTick)*.52,32.2,2.20);
  txt(c,''+(i+1),focus.x,focus.y+5,'#d3dfd5',9.5,'center',700);
 });
 for(const voice of VOICES){
  const z=DEPTH[voice], ink=INK[voice];
  poly(c,deck(0,T,37,z),BEAM[voice]);
  poly(c,[P(0,37,z+.30),P(T,37,z+.30),P(T,35,z+.30),P(0,35,z+.30)],'#253840');
  line(c,[P(0,37,z+.30),P(T,37,z+.30)],ink+'a7',1);
  for(let i=0;i<slots.length;i++){
   const a=slots[i], m=actual(study,i,voice,view), start=a.atTick,end=a.endTick;
   if(voice==='bass'){
    // The brass time base always exists, independently of the actual pitched bass carrier.
    poly(c,deck(start+.04,end-.04,38,z,.23),s.selected===i?'#b28556':'#84654c');
    if(s.w>=440){
     const q=P((start+end)*.5,36.8,z);
     txt(c,a.figure.replace('#','♯'),q.x,q.y+4,ink,9,'center',700);
    }
   }
   if(m===null)continue;
   const selected=s.selected===i&&view.voice===voice, startPoint=P(start,m,z), endPoint=P(end,m,z);
   line(c,[P(start,37,z),startPoint],ink+'80',1,[2,3]);
   const last=i>0?actual(study,i-1,voice,view):null;
   if(last!==null)line(c,[P(start,last,z),startPoint],ink+'c6',1.35,[3,3]);
   line(c,[startPoint,endPoint],ink,selected?4.1:2.7);
   disk(c,startPoint,selected?5.2:3.45,ink,'#23373b');
   if(selected){txt(c,name(m),startPoint.x+3,startPoint.y-13,ink,10.5,'left',720);}
  }
  if(tick!==null&&includes(view.play.scope,voice)){
   const floor=P(tick,37,z), top=P(tick,83,z);
   line(c,[floor,top],'#ffefd3b9',1.15,[2,4]);
  }
 }
}
function paintAligned(c,s,study,view,tick){
 const P=s.aligned,b=s.bounds,slots=study.slots;
 const from=s.from,to=s.to, indices=s.previous===null?[s.selected]:[s.previous,s.selected];
 const a=P(from,84),end=P(to,39);
 for(let m=39;m<=84;m++){
  const y=P(from,m).y;
  const octave=m%12===0,seventh=m%12===7;
  if(octave||seventh){
   line(c,[{x:a.x,y},{x:end.x,y}],octave?'#748e86':'#476269',octave?1.13:.75);
   txt(c,name(m),a.x-6,y,'#cddcd5',9,'right',650);
  }else line(c,[{x:a.x,y},{x:a.x+3,y}],'#819c8f',.7);
 }
 indices.forEach(i=>{
  const k=slots[i],x=P(k.atTick,84).x,z=P(k.endTick,84).x,hi=b.y+11;
  line(c,[{x,y:b.y+21},{x,y:end.y}],i===s.selected?'#e5d5ad':'#7e9c95',1.12,[3,3]);
  txt(c,'第 '+(i+1)+' 格',x+(z-x)*.5,hi,i===s.selected?'#ffe0ab':'#d7e4da',10,'center',710);
 });
 line(c,[{x:end.x,y:b.y+21},{x:end.x,y:end.y}],'#879c93');
 for(const i of indices){
  const slot=slots[i],x=P(slot.atTick,84).x,z=P(slot.endTick,84).x;
  const notes=VOICES.flatMap((v,k)=>{const midi=actual(study,i,v,view);return midi===null?[]:[{v,k,midi}];});
  for(const n of notes){
   const q=P(slot.atTick,n.midi),ink=INK[n.v],prev=i===s.selected&&s.previous!==null?actual(study,s.previous,n.v,view):null;
   if(prev!==null){
    const previous=slots[s.previous];
    line(c,[P((previous.atTick+previous.endTick)*.5,prev),P((slot.atTick+slot.endTick)*.5,n.midi)],ink+'86',1.35,[3,4]);
   }
   // Only real sustained intervals are solid. Equal pitches share an exact Y, not an artificial stagger.
   const others=notes.filter(other=>other.midi===n.midi);
   if(others.length===1){
    line(c,[q,P(slot.endTick,n.midi)],ink,n.v===view.voice&&i===s.selected?3.6:2.55);
    disk(c,q,2.75,ink,'#243a41');
   }else{
    const order=others.findIndex(p=>p.v===n.v);
    for(let f=order;f<12;f+=others.length){
     const x0=x+(z-x)*f/12,x1=x+(z-x)*(f+1)/12;
     line(c,[{x:x0,y:q.y},{x:x1,y:q.y}],ink,2.85);
    }
   }
  }
 }
 if(tick!==null&&tick>=from&&tick<to){
  const clock=P(tick,84);
  line(c,[clock,P(tick,39)],'#ffefd3b9',1.1,[1,4]);
 }
}
export function drawOpenFiguredBass(c,shape,study,view={}){
 if(!c||!shape?.available)return;
 const {w,h,bounds:b}=shape, inCompare=shape.mode==='compare';
 const bg=c.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#324a50');bg.addColorStop(.58,'#263e48');bg.addColorStop(1,'#182b36');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 c.fillStyle='#edc897';c.fillRect(12,14,17,2);
 txt(c,inCompare?'共用音高尺 · 只读已落笔': '固定数字低音 · 自由三条上声',35,15,'#f7dbb0',12,'left',720);
 const marker=study.slots[shape.selected], text='第 '+(shape.selected+1)+' 格 · '+(marker.bassName??name(marker.bassMidi))+' · '+marker.figure.replace('#','♯');
 txt(c,text,12,34,'#e3e2cc',11);
 box(c,b,'#1c323d','#759198');
 c.save();c.beginPath();c.rect(b.x+1,b.y+1,b.w-2,b.h-2);c.clip();
 const t=playTick(study,view);
 if(inCompare)paintAligned(c,shape,study,view,t);else paintPerspective(c,shape,study,view,t);
 c.restore();
 const ly=b.y+b.h+7;
 txt(c,t!==null?(view.play.visual?'静默时钟':'已开始原定时钟'):inCompare?'同音同高 · 虚线不是持续音':'远近是座位；音高按共同高度',12,ly,'#e1e5d5',9.5,'left',590);
 for(const p of shape.targets){
  if(p.kind==='slot'){
   const k=study.slots[p.value],selected=shape.selected===p.value;
   box(c,p,selected?'#e8c68d':'#304b50',selected?'#fff2c9':'#87a5a4');
   txt(c,''+(p.value+1)+' · '+k.figure.replace('#','♯'),p.x+p.w/2,p.y+13,selected?'#242d26':'#f8e6c3',10.5,'center',740);
   txt(c,k.bassName??name(k.bassMidi),p.x+p.w/2,p.y+31,selected?'#354031':INK.bass,9.5,'center',680);
  }else{
   const voice=p.value,m=actual(study,shape.selected,voice,view),selected=view.voice===voice;
   box(c,p,selected?INK[voice]:'#2b444c',selected?'#fff2c9':INK[voice]+'bc');
   txt(c,LABEL[voice],p.x+p.w/2,p.y+13,selected?'#253232':INK[voice],10.5,'center',730);
   txt(c,name(m),p.x+p.w/2,p.y+31,selected?'#263636':'#ede9d9',9.5,'center',660);
  }
 }
}
