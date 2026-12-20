const parts=['upper','lower'];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=n=>pitchNames[((n%12)+12)%12]+(Math.floor(n/12)-1);
const isBounds=b=>b&&Number.isFinite(b.minMidi)&&Number.isFinite(b.maxMidi)&&b.minMidi<=b.maxMidi;
export function projectChoirRegisterContrast(width,height,study,view={}){
 const w=Number(width),h=Number(height),cards=Array.isArray(study?.cards)?study.cards:[];
 const bar=Number(study?.ticksPerBar),ticks=Number(study?.totalTicks??bar*3);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<340||cards.length!==2||!Number.isInteger(bar)||bar<1||!Number.isInteger(ticks)||ticks<bar||ticks>32||parts.some(p=>!isBounds(study.bands?.[p])||!isBounds(study.limits?.[p])))return {available:false,width:w,height:h,targets:[]};
 const high=view.viewpoint==='rack',selected=cards.some(c=>c.id===view.score)?view.score:null;
 const opened=new Set(Array.isArray(view.opened)?view.opened:[]);
 if(typeof view.visibleCard==='string')opened.add(view.visibleCard);
 const start=95,panelHeight=(h-112)/2;
 const panels=cards.map((c,i)=>({id:c.id,label:c.label,x:9,y:start+i*panelHeight,h:panelHeight-5,open:opened.has(c.id),raw:opened.has(c.id)?c:null}));
 const targets=cards.map((c,i)=>({kind:'score',value:c.id,label:c.label,x:w*(.27+.46*i)-32,y:37,w:64,h:46}));
 return {available:true,width:w,height:h,high,selected,bar,ticks,panels,targets,axis:Object.fromEntries(parts.map(p=>{const b=study.bands[p],l=study.limits[p];return [p,{min:Math.min(b.minMidi,l.minMidi)-2,max:Math.max(b.maxMidi,l.maxMidi)+2,bandMin:b.minMidi,bandMax:b.maxMidi}];}))};
}
export function hitChoirRegisterContrast(s,x,y){
 if(!s?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=s.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,ps,fill,edge,lineWidth=1){
 c.beginPath();c.moveTo(...ps[0]);for(const p of ps.slice(1))c.lineTo(...p);c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=lineWidth;c.stroke();}
}
function line(c,ps,edge,width=1,pattern=[]){
 c.beginPath();c.moveTo(...ps[0]);for(const p of ps.slice(1))c.lineTo(...p);c.setLineDash(pattern);c.strokeStyle=edge;c.lineWidth=width;c.stroke();c.setLineDash([]);
}
function text(c,string,x,y,color='#efe5df',font='600 12px system-ui',align='center'){
 c.textBaseline='middle';c.textAlign=align;c.font=font;c.fillStyle=color;c.fillText(string,x,y);
}
function frame(c,s,hall){
 const w=s.width,x=hall.x,y=hall.y,h=hall.h,d=s.high?12:7;
 poly(c,[[x+2,y+8],[w-x-7,y+8],[w-x-1,y+h+3],[x+7,y+h+3]],'#1f2131','#3c3b55');
 poly(c,[[x,y+2],[w-x-d,y+2],[w-x-1,y+h],[x+d,y+h]],'#31334b','#776d83');
 poly(c,[[w-x-d,y+2],[w-x-3,y-2],[w-x+1,y+h-4],[w-x-1,y+h]],'#5e5368','#332a43');
 const railY=y+16;
 line(c,[[x+d+5,railY],[w-x-d-5,railY]],'#686078',.8);
 text(c,hall.label,x+d+5,y+10,'#efd4b8','650 11px system-ui','left');
 if(!hall.raw)text(c,'翻阅后显示这一张的音符轨',w*.5,y+h*.56,'#c6bdcd','600 11px system-ui');
}
function railProject(s,hall,voice,index){
 const w=s.width,h=hall.h,axis=s.axis[voice],left=38,right=w-22,half=(h-24)/2,center=hall.y+19+half*(index+.5),tilt=s.high?7:-5;
 return (tick,midi,depth=0)=>{
  const f=clamp(tick/s.ticks,0,1),m=clamp((midi-axis.min)/(axis.max-axis.min),0,1);
  const q=1+(f-.5)*(s.high?.084:-.072)+depth*.035;
  return [w*.5+((f-.5)*(right-left)+(left+right-w)/2+depth*4)/q,center+(0.5-m)*(half-9)+(f-.5)*tilt+depth*4];
 };
}
function drawRail(c,s,hall,voice,index){
 const axis=s.axis[voice],P=railProject(s,hall,voice,index),start=0,end=s.ticks;
 const upper=voice==='upper',hue=upper?'#a8cbcd':'#d8aecd',ink=upper?'#2b3b4d':'#42374c';
 poly(c,[P(start,axis.max),P(end,axis.max),P(end,axis.min),P(start,axis.min)],ink,'#655870',.9);
 poly(c,[P(start,axis.min),P(end,axis.min),P(end,axis.min,1),P(start,axis.min,1)],'#514a67','#2c283c',.65);
 for(let t=start;t<=end;t++)line(c,[P(t,axis.min),P(t,axis.max)],t%s.bar===0?'#93859d':'#61576e',t%s.bar===0?1:.6);
 for(const edge of [axis.bandMin,axis.bandMax])line(c,[P(start,edge),P(end,edge)],'#dfcfac',1,[3,3]);
 const mark=P(0,(axis.max+axis.min)/2);text(c,upper?'上':'下',14,mark[1],hue,'650 11px system-ui','left');
 for(const note of hall.raw[voice]){
  if(![note.atTick,note.endTick,note.midi].every(Number.isFinite)||note.endTick<=note.atTick)continue;
  const a=P(note.atTick,note.midi),b=P(note.endTick,note.midi),width=Math.abs(b[0]-a[0]);
  poly(c,[[a[0]+.5,a[1]-2.9],[b[0]-.5,b[1]-2.9],[b[0]-.5,b[1]+2.9],[a[0]+.5,a[1]+2.9]],hue,'#f1dce0',.52);
  if(width>=15)text(c,pitch(note.midi),(a[0]+b[0])/2,(a[1]+b[1])/2-7.3,'#f1e9e6','650 8px system-ui');
 }
}
function surface(c,s){
 const {width:w,height:h}=s,g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#49435e');g.addColorStop(.45,'#303249');g.addColorStop(1,'#222438');c.fillStyle=g;c.fillRect(0,0,w,h);
 poly(c,[[1,h*.25],[w*.33,24],[w*.78,24],[w-1,h*.25],[w-1,h-1],[1,h-1]],'#2f3148','#69617a',.8);
 const origin=w*(s.high?.43:.54);
 for(let i=1;i<9;i++)line(c,[[origin+(i-4)*5,23],[w*i/9,h-3]],i%2?'#595571':'#4c516b',.62);
 for(let i=0;i<5;i++){const y=h*.25+i*h*.185;line(c,[[3,y],[w-3,y-3]],'#55526c',.72);}
 text(c,s.high?'RACK / 斜看':'BENCH / 近看',12,18,'#e2cfdf','650 10px system-ui','left');
}
function plaque(c,t,on,opened,focused){
 const {x,y,w,h}=t;
 poly(c,[[x,y+6],[x+6,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-5],[x+w-5,y+h],[x+5,y+h],[x,y+h-5]],on?'#635064':'#443f5a',on||focused?'#f5d7aa':'#9a8ca5',on||focused?2:1.05);
 text(c,t.label,x+w/2,y+17,'#fff0e1','650 12px system-ui');
 text(c,on?'已预选':opened?'已翻阅':'未翻阅',x+w/2,y+33,on?'#f8dfba':'#dfd1e2','550 9px system-ui');
 if(focused)line(c,[[x+6,y+h-4],[x+w-6,y+h-4]],'#f4d9ad',1,[2,3]);
}
export function drawChoirRegisterContrast(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectChoirRegisterContrast(w,h,study,view);
 if(!s.available)return s;
 let c;try{c=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!c)return {...s,available:false,targets:[]};
 const dpr=clamp(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 c.setTransform(bw/w,0,0,bh/h,0,0);c.lineCap='round';c.lineJoin='round';surface(c,s);
 const focus=view.focus??view.focusedTarget;
 for(const t of s.targets)plaque(c,t,t.value===s.selected,s.panels.find(p=>p.id===t.value)?.open,focus?.kind==='score'&&focus.value===t.value);
 for(const p of s.panels){frame(c,s,p);if(p.raw)for(const [i,voice] of parts.entries())drawRail(c,s,p,voice,i);}
 text(c,'虚线：声区边界 · 横线长度：持续格',12,h-11,'#dcd5e0','600 10px system-ui','left');
 return s;
}
