// The lens displays actual authored pitches, spellings and semitone distances. Never reads grading or answer data.
const chords=['source','middle','end'],voiceKeys=['bass','tenor','alto','soprano'];
const voiceNames=['低声','次低声','次高声','高声'];
const chordNames={source:'写起点',middle:'写中继',end:'写终点'};
const chroma=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const colors=['#ffc58d','#aee4d8','#d9c0f3','#b6d9ff'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const short=v=>typeof v==='string'&&v.length<=19?v.trim():'';
const midi=v=>Number.isInteger(v)&&v>=0&&v<=127?v:null;
const label=v=>chroma[v%12]+(Math.floor(v/12)-1);
function voice(v,d=0){
 const n=voiceKeys.includes(v)?voiceKeys.indexOf(v):typeof v==='number'?v:typeof v==='string'&&/^[0-3]$/.test(v)?Number(v):-1;
 return Number.isInteger(n)&&n>=0&&n<4?n:d;
}
function note(v){
 const m=midi(typeof v==='number'?v:v?.midi??v?.pitch);if(m===null)return null;
 const s=short(v?.spelling??v?.label??v?.name??v?.written);
 const out=s&&(/-?\d$/.test(s)||Number.isInteger(v?.octave))?s+(/-?\d$/.test(s)?'':String(v.octave)):s?s+(Math.floor(m/12)-1):label(m);
 return {midi:m,spelling:out.replace(/^([A-Ga-g])(bb|##|b|#)/u,(_,letter,acc)=>letter+({bb:'♭♭','##':'♯♯',b:'♭','#':'♯'})[acc])};
}
function notes(a){return Array.from({length:4},(_,i)=>note(a?.[i]));}
function normalize(view){
 const raw=view?.draft??{},rows={source:notes(view?.source??raw.source),middle:notes(raw.middle??raw.mid??view?.middle),end:notes(raw.end??raw.dominant??view?.end)};
 const focus={chord:chords.includes(view?.focus?.chord)?view.focus.chord:'source',voice:voice(view?.focus?.voice)};
 const pair=[voice(view?.pair?.[0]),voice(view?.pair?.[1],3)];
 const compare=view?.compare==='direct'?'direct':'routed',declared=view?.route??raw.route;
 const path=compare==='direct'||declared==='direct'?['source','end']:chords;
 const src=view?.range,lo=midi(src?.[0]??src?.min),hi=midi(src?.[1]??src?.max);
 // The scale is public and fixed; a partially filled line does not move it.
 const min=lo??42,max=Math.max(min+12,hi??80);
 return {rows,focus,pair,compare,path,min,max};
}
const rect=(kind,x,y,width,height,m)=>({kind,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2,...m});
export function projectAugmentedSixthControls(w,h,view={}){
 const state=normalize(view),compact=w<595,gap=w*.288;
 const plot={left:w*.135,right:w*.944,top:h*.245,bottom:h*.705};
 const chordX=id=>w*.227+chords.indexOf(id)*gap;
 const pitchY=m=>plot.bottom-(clamp(m,state.min,state.max)-state.min)/(state.max-state.min)*(plot.bottom-plot.top);
 const points=Object.fromEntries(chords.map(id=>[id,state.rows[id].map((n,v)=>n===null?null:{
  ...n,chord:id,voice:v,x:chordX(id)+(v-1.5)*(compact?4.1:6.1),y:pitchY(n.midi)
 })]));
 const cwidth=Math.max(44,Math.min(114,gap-7)),pitchTray=Math.max(44,Math.min(92,w*.222));
 const chordPads=chords.map(id=>rect('chord',chordX(id),h*.151,cwidth,44,{chord:id}));
 const voicePads=voiceNames.map((_,v)=>rect('voice',w*.5+(v-1.5)*pitchTray,h*.89,compact?44:61,44,{voice:v}));
 const intervals=state.path.map(id=>{
  const [a,b]=state.pair.map(v=>points[id][v]);
  return a&&b&&state.pair[0]!==state.pair[1]?Math.abs(a.midi-b.midi):null;
 });
 const motion=Array.from({length:4},(_,i)=>state.path.slice(1).map((id,k)=>{
  const a=points[state.path[k]][i],b=points[id][i];
  return a&&b?b.midi-a.midi:null;
 }));
 return {state,compact,plot,chords:chordPads,voices:voicePads,chordX,pitchY,points,intervals,motion};
}
function line(c,points,stroke,thickness=1,fill=null){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=thickness;c.stroke();}
}
function rectPath(c,x,y,w,h,r){
 const a=Math.min(r,w/2,h/2);
 c.beginPath();c.moveTo(x+a,y);c.arcTo(x+w,y,x+w,y+h,a);c.arcTo(x+w,y+h,x,y+h,a);
 c.arcTo(x,y+h,x,y,a);c.arcTo(x,y,x+w,y,a);c.closePath();
}
function round(c,x,y,w,h,r,fill,edge=null,thickness=1){
 rectPath(c,x,y,w,h,r);c.fillStyle=fill;c.fill();
 if(edge){c.lineWidth=thickness;c.strokeStyle=edge;c.stroke();}
}
function text(c,s,x,y,color,size=12,weight=735,align='center',max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function ramp(c,x,y,x2,y2,segments){
 const v=c.createLinearGradient(x,y,x2,y2);for(const [at,k] of segments)v.addColorStop(at,k);return v;
}
function shape(c,voice,x,y,r,fill,edge,thickness=1){
 if(voice===0){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();if(edge){c.lineWidth=thickness;c.strokeStyle=edge;c.stroke();}
 }else{
  const p=voice===1?[[x-r,y],[x,y-r],[x+r,y],[x,y+r]]:voice===2?[[x-r*.77,y-r*.77],[x+r*.77,y-r*.77],[x+r*.77,y+r*.77],[x-r*.77,y+r*.77]]:
   [[x,y-r],[x+r*.93,y+r*.72],[x-r*.93,y+r*.72]];
  line(c,p,edge,thickness,fill);
 }
}
function instrument(c,g,w,h){
 const p=g.plot,t=g.state.focus.chord;
 c.fillStyle=ramp(c,0,0,w,h,[[0,'#354e63'],[.40,'#2d4554'],[.78,'#202f40'],[1,'#273845']]);c.fillRect(0,0,w,h);
 // Broad enamel specular edge and chamfered brass base, not a floor or an imitation classical hall.
 const glow=c.createRadialGradient(w*.43,h*.24,2,w*.43,h*.24,Math.min(w*.67,h*.74));
 glow.addColorStop(0,'#afdfdf38');glow.addColorStop(1,'#8ac4d100');c.fillStyle=glow;c.fillRect(0,0,w,h);
 const bevel=[[w*.027,h*.801],[w*.923,h*.756],[w*.976,h*.807],[w*.074,h*.858]];
 line(c,bevel,'#a48774',1.24,ramp(c,0,h*.76,0,h*.87,[[0,'#bc967a'],[.52,'#806a68'],[1,'#524e5b']]));
 line(c,[[w*.073,h*.852],[w*.975,h*.807],[w*.975,h*.954],[w*.073,h*.970]],'#847c83',1.05,'#303b49');
 for(const x of [w*.095,w*.945]){
  round(c,x-6.5,h*.114,13,h*.688,5,'#304659','#a1b8bc',1.07);
  line(c,[[x-3,h*.143],[x-3,h*.784]],'#a9c4c384',.77);
 }
 round(c,p.left-8,p.top-11,p.right-p.left+16,p.bottom-p.top+25,7,'#1e2e3d','#8ab0b4',1.12);
 round(c,p.left,p.top,p.right-p.left,p.bottom-p.top,4,ramp(c,0,p.top,0,p.bottom,[[0,'#2b4556'],[1,'#223746']]),'#72878e',.75);
 for(let m=g.state.min;m<=g.state.max;m++){
  const y=g.pitchY(m),octave=m%12===0;
  line(c,[[p.left,y],[p.right,y]],octave?'#d1bb9f89':'#b5c7ca38',octave?1.09:.61);
  if(octave)text(c,label(m),p.left-10,y,'#f0d4b1',g.compact?8.2:9.7,740,'right');
 }
 for(const id of chords){
  const x=g.chordX(id),a=t===id,ww=g.compact?16:24;
  round(c,x-ww/2+3,p.top-6,ww,p.bottom-p.top+13,3,'#172d3b87');
  round(c,x-ww/2,p.top-6,ww,p.bottom-p.top+13,3,a?'#6b818381':'#52718061',a?'#e4ba91a2':'#8ca8ab74',.88);
  line(c,[[x,p.top-6],[x,p.bottom+6]],a?'#f6cea28c':'#a4c2c3a6',.78);
 }
}
function renderChords(c,g,w,h){
 const {state:s,points}=g,p=g.plot,r=g.compact?4.9:6.15;
 for(let v=0;v<4;v++){
  const inPair=s.pair.includes(v);
  c.save();
  if(s.compare==='direct')c.setLineDash([4.2,3.6]);
  for(let k=1;k<s.path.length;k++){
   const a=points[s.path[k-1]][v],b=points[s.path[k]][v];if(!a||!b)continue;
   const yy=(a.y+b.y)/2;
   line(c,[[a.x,a.y],[a.x+(b.x-a.x)*.37,yy],[a.x+(b.x-a.x)*.63,yy],[b.x,b.y]],'#162633',inPair?3.7:2.8);
   line(c,[[a.x,a.y],[a.x+(b.x-a.x)*.37,yy],[a.x+(b.x-a.x)*.63,yy],[b.x,b.y]],colors[v],inPair?2:1.35);
  }
  c.restore();
 }
 for(const id of chords)for(const n of points[id])if(n){
  const active=s.focus.voice===n.voice&&s.focus.chord===id,visited=s.path.includes(id);
  if(active)shape(c,n.voice,n.x,n.y,r+3.5,'#4b5d63','#fff0d0',1.05);
  shape(c,n.voice,n.x,n.y,r,visited?colors[n.voice]:'#74909c',active?'#fff1d3':'#324958',active?1.30:1.02);
  if(active&&n.y>p.top+7)text(c,n.spelling,n.x-3,n.y-13,colors[n.voice],g.compact?9:11,780,'center',g.compact?63:98);
 }
 for(const id of s.path){
  const ix=s.path.indexOf(id),value=g.intervals[ix];if(value===null)continue;
  const [a,b]=s.pair.map(v=>points[id][v]),x=g.chordX(id)+(g.compact?15:23);
  line(c,[[x-3,a.y],[x,a.y],[x,b.y],[x-3,b.y]],'#f7d6ab',1.05);
  const y=(a.y+b.y)/2+2,boxW=g.compact?20:25;
  round(c,x+2,y-6.8,boxW,13.6,3,'#283947','#b7a28c',.65);
  text(c,String(value),x+2+boxW/2,y,'#ffe3ba',g.compact?8.6:10.4,785);
 }
}
function tray(c,g,w,h){
 const {state:s,compact}=g;
 for(const a of g.chords){
  const active=s.focus.chord===a.chord,bw=a.width-3;
  round(c,a.x-bw/2+2,a.y-12,bw,26,5,'#27303a','#7e9198');
  round(c,a.x-bw/2,a.y-15,bw,26,5,active?'#eec798':'#425e6b',active?'#ffe8bb':'#a2b7b7',active?1.55:.87);
  text(c,chordNames[a.chord],a.x,a.y-1,active?'#242936':'#f1f0df',compact?10.5:13.3,770);
 }
 const n=g.points[s.focus.chord][s.focus.voice],hops=g.motion[s.focus.voice],known=hops.some(v=>v!==null);
 const motion=hops.map(v=>v===null?'—':v>0?'+'+v:v<0?'−'+Math.abs(v):'0').join('／');
 const label0=voiceNames[s.focus.voice]+' · '+(n?n.spelling:'未写音')+(known?' · 移动 '+motion:'');
 const spans=g.intervals.map(v=>v===null?'—':String(v)).join(' → '),lensWidth=Math.min(w*.72,compact?178:211);
 text(c,label0,w*.5,h*.766,'#f6e8d8',compact?10.3:12.4,780,'center',w*.93);
 round(c,(w-lensWidth)/2,h*.815-9,lensWidth,18,5,'#263847','#c9a887',.78);
 text(c,'两线相隔 '+spans+' 半音',w*.5,h*.815,'#ffddb6',compact?10.2:12.6,750,'center',lensWidth-5);
 for(const a of g.voices){
  const active=a.voice===s.focus.voice,fill=active?'#d5b48d':'#3b5261',pw=compact?40:53;
  round(c,a.x-pw/2+2,a.y-17+3,pw,34,5,'#28323f','#627680');
  round(c,a.x-pw/2,a.y-17,pw,34,5,fill,active?'#ffe1a9':'#9db3b5',active?1.45:.89);
  shape(c,a.voice,a.x,a.y-5.4,4.6,colors[a.voice],active?'#50505a':'#1f3542',.95);
  text(c,voiceNames[a.voice],a.x,a.y+7.8,active?'#282d38':'#eeede3',compact?8.4:10.3,780);
 }
 const footer=s.path.length===2?'试听显示：只比较起点和终点':'试听显示：按已写路线经过中继';
 text(c,footer,w*.5,h*.972,'#d9c3aa',compact?9.75:11.8,735,'center',w*.94);
}
const inside=(p,x,y)=>x>=p.left&&x<=p.right&&y>=p.top&&y<=p.bottom;
const same=(a,b)=>a&&b&&a.kind===b.kind&&a.chord===b.chord&&a.voice===b.voice;
export function mountAugmentedSixth(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* native editor is complete */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const doc=canvas.ownerDocument,win=doc.defaultView;let view={},key=null,suspended=false,disposed=false,press=null;
 const ok=()=>!suspended&&!disposed&&canvas.isConnected&&!canvas.hidden&&!doc.hidden;
 const onscreen=r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<win.innerWidth&&r.top<win.innerHeight;
 const reset=()=>{press=null;};
 function render(next=view){
  view=next;if(!ok())return;
  const r=canvas.getBoundingClientRect(),w=r.width,h=r.height;if(!onscreen(r))return;
  const g=projectAugmentedSixthControls(w,h,view),d=Math.min(2,win.devicePixelRatio||1,1750/w),a=Math.round(w*d),b=Math.round(h*d);
  const nextKey=JSON.stringify([w,h,a,b,g.state]);if(nextKey===key)return;key=nextKey;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  c.setTransform(a/w,0,0,b/h,0,0);instrument(c,g,w,h);renderChords(c,g,w,h);tray(c,g,w,h);
 }
 function locate(e){
  if(!ok()||!e.isTrusted||e.clientX<0||e.clientY<0||e.clientX>=win.innerWidth||e.clientY>=win.innerHeight)return null;
  const r=canvas.getBoundingClientRect();if(!onscreen(r))return null;
  const g=projectAugmentedSixthControls(r.width,r.height,view),x=e.clientX-r.left,y=e.clientY-r.top;
  const p=[...g.chords,...g.voices].find(q=>inside(q,x,y));
  return p?(p.kind==='chord'?{kind:'chord',chord:p.chord}:{kind:'voice',voice:p.voice}):null;
 }
 const far=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>9;
 const down=e=>{reset();if(!e.isTrusted||e.isPrimary===false||e.button!==0)return;const p=locate(e);if(p)press={id:e.pointerId,p,x:e.clientX,y:e.clientY};};
 const move=e=>{if(press?.id===e.pointerId&&far(e))reset();};
 const up=e=>{if(press?.id!==e.pointerId)return;const p=far(e)?null:locate(e),old=press.p;reset();if(same(p,old))onPick(p);};
 const keys=e=>{
  if(!ok()||!e.isTrusted||!onscreen(canvas.getBoundingClientRect())||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();const x=normalize(view).focus.voice+(e.key==='ArrowUp'?-1:1);
   if(x>=0&&x<4)onPick({kind:'voice',voice:x});
  }
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',reset],['pointerleave',reset],['keydown',keys]];
 for(const [e,fn] of events)canvas.addEventListener(e,fn);
 const resize=()=>render(),ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 const io=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(rows=>{if(rows.some(q=>q.isIntersecting))resize();}):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',resize);io?.observe(canvas);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;render();},dispose(){
  disposed=true;reset();ro?.disconnect();io?.disconnect();if(!ro)win.removeEventListener('resize',resize);
  for(const [e,fn] of events)canvas.removeEventListener(e,fn);
 }};
}
