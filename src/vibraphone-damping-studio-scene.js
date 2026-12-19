const hues=['#91c8d4','#b8d9cb','#efd099','#e6aec6','#b5b4f1','#d8b391'];
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
function target(kind,value,x,y,axis=null,w=44,h=44){
 return {kind,value,axis,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
export function projectVibraphoneDamping(w,h,study,view={}){
 const cx=w/2,cap=Math.max(3,Math.min(8,Math.floor((w-28)/50))),step=Math.min(74,Math.floor((w-25)/cap));
 const barPages=Math.max(1,Math.ceil(study.bars.length/cap)),tickPages=Math.max(1,Math.ceil(study.actionTicks.length/cap));
 const barPage=clamp(view.barPage??0,0,barPages-1),tickPage=clamp(view.tickPage??0,0,tickPages-1);
 const bars=study.bars.slice(barPage*cap,barPage*cap+cap),ticks=study.actionTicks.slice(tickPage*cap,tickPage*cap+cap);
 const barsHit=bars.map((b,i)=>({...target('bar',b.id,cx+(i-(bars.length-1)/2)*step,84+(i%2)*12),pitch:b.pitch,index:i}));
 const ticksHit=ticks.map((t,i)=>target('tick',t,cx+(i-(ticks.length-1)/2)*step,h-81));
 const barNav=barPages>1?[target('page',-1,cx-76,147,'bars',58),target('page',1,cx+76,147,'bars',58)]:[];
 const tickNav=tickPages>1?[target('page',-1,cx-76,h-26,'ticks',58),target('page',1,cx+76,h-26,'ticks',58)]:[];
 const rail={left:47,right:w-28,top:192,bottom:h-132};
 return {w,h,cx,cap,rail,barPage,barPages,tickPage,tickPages,barsHit,ticksHit,barNav,tickNav,targets:[...barsHit,...barNav,...ticksHit,...tickNav]};
}
export function hitVibraphoneDamping(p,x,y){
 return p.targets.find(t=>t.left<=x&&x<=t.right&&t.top<=y&&y<=t.bottom)??null;
}
function path(c,pts,fill,stroke,width=1,dash=[]){
 c.beginPath();for(let i=0;i<pts.length;i++)(i?c.lineTo:c.moveTo).call(c,pts[i][0],pts[i][1]);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);}
}
function label(c,s,x,y,ink='#f7e1bd',size=12,max=550){
 c.font='600 '+size+'px system-ui';c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,max);
}
function oval(c,x,y,rx,ry,fill,stroke){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function button(c,t,name,selected,focused){
 c.fillStyle=selected?'#f6ce94':'#3c4d5b';c.fillRect(t.left,t.top,t.w,t.h);
 c.strokeStyle=focused?'#fff6ca':'#8da0ac';c.strokeRect(t.left+.5,t.top+.5,t.w-1,t.h-1);
 label(c,name,t.x,t.y,selected?'#2f2b37':'#f6e7cd',11,t.w-6);
}
export function drawVibraphoneDamping(c,p,study,draft,{pending,focus,report}){
 const {w,h,cx,rail}=p,{left,right,top,bottom}=rail;
 const background=c.createLinearGradient(0,0,w,h);background.addColorStop(0,'#574653');background.addColorStop(.54,'#303d4d');background.addColorStop(1,'#202a3b');
 c.fillStyle=background;c.fillRect(0,0,w,h);
 const shade=c.createRadialGradient(cx,110,4,cx,110,Math.max(100,w*.65));
 shade.addColorStop(0,'#f4b7753e');shade.addColorStop(1,'#f4b77500');c.fillStyle=shade;c.fillRect(0,0,w,h);
 const longest=study.notes.length;
 const time=t=>left+(right-left)*t/study.tailTick;
 const axis=i=>top+(i+.5)*(bottom-top)/longest;
 const focused=t=>focus?.kind===t.kind&&focus.value===t.value;
 label(c,'琴条 / 槌止音预选',cx,26,'#ffdca6',12);
 path(c,[[17,67],[w-21,64],[w-10,107],[24,116]],'#3a4651','#aa9a85');
 for(const t of p.barsHit){
  const active=pending.type==='spot'&&pending.bar===t.value,col=hues[t.index%hues.length];
  const corners=[[t.x-21,t.y-20],[t.x+18,t.y-24],[t.x+22,t.y+15],[t.x-19,t.y+19]];
  path(c,corners.map(([x,y])=>[x+3,y+5]),'#202737','#655e68');
  path(c,corners,active?'#f3d49d':col,focused(t)?'#fff0b6':'#b2b2ac',focused(t)?2:1.1);
  path(c,[[t.x-19,t.y-7],[t.x+20,t.y-11]],null,'#f6e7cd',.8);
  oval(c,t.x-7,t.y-12,2.1,2.1,'#766565');oval(c,t.x+8,t.y+10,2.2,2.2,'#766565');
  label(c,t.pitch,t.x,t.y+1,'#29313d',12,41);
 }
 for(const t of p.barNav)button(c,t,t.value<0?'前组琴条':'后组琴条',false,false);
 if(p.barPages>1)label(c,(p.barPage+1)+' / '+p.barPages,cx,146,'#e6d3b6',10);
 path(c,[[left-12,top-9],[right+6,top-9],[right+12,bottom+8],[left-18,bottom+10]],'#243746','#8a9b96');
 for(let t=0;t<=study.tailTick;t++){
  const x=time(t),current=t===study.maxTick;
  path(c,[[x,top-6],[x,bottom+6]],null,current?'#d7bb87':'#587783',current?1.4:.7,current?[4,3]:[]);
  if(w>=315||t%2===0||current)label(c,String(t),x,top-18,'#d4dad2',10,21);
 }
 for(const [i,n] of study.notes.entries()){
  const y=axis(i),actual=report?.notes[i],cut=actual?.actualEndTick;
  const shown=report?(Number.isFinite(cut)?cut:study.tailTick):n.endTick;
  path(c,[[time(0),y],[time(study.tailTick),y]],null,'#577180',.85);
  path(c,[[time(n.startTick),y],[time(shown),y]],null,hues[i],report?5:3);
  oval(c,time(n.startTick),y,4.5,4.1,'#fff1d2','#8a7b73');
  if(report&&shown<n.endTick){
   path(c,[[time(shown),y+9],[time(n.endTick),y+9]],null,'#ffbd98',1.6,[3,3]);
  }
  if(report&&shown>n.endTick){
   path(c,[[time(n.endTick),y+8],[time(shown),y+8]],null,'#ffc293',1.6,[4,3]);
  }
  if(report&&Number.isFinite(cut))label(c,'×',time(cut),y,'#ffebd0',11);
  label(c,n.pitch,24,y,'#dcece3',10,35);
 }
 for(const a of draft.actions){
  if(!Number.isInteger(a.tick)||!a.type)continue;
  if(a.type==='pedal')path(c,[[time(a.tick),top],[time(a.tick),bottom]],null,'#e6b184',1.9,[5,4]);
  else for(const [i,n] of study.notes.entries())if(n.bar===a.bar)oval(c,time(a.tick),axis(i),3.5,3.5,'#fce5b7','#8a655c');
 }
 if(Number.isInteger(pending.tick))
  path(c,[[time(pending.tick),top-5],[time(pending.tick),bottom+3]],null,'#fbe4a9',1.2,[2,4]);
 label(c,'止音时点 / 预选不改草稿',cx,h-111,'#ffe5b7',11,w-23);
 for(const t of p.ticksHit)button(c,t,t.value+' 刻',pending.tick===t.value,focused(t));
 for(const t of p.tickNav)button(c,t,t.value<0?'前一窗':'后一窗',false,false);
 label(c,(p.tickPage+1)+' / '+p.tickPages,cx,h-26,'#ded5c4',11);
}
