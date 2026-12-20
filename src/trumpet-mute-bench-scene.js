// Original nominal workbench. Draw only committed attempts and actual modeled actions.
const EYES={bench:[4.45,4.1,10.05],side:[-5.95,4.5,8.2]};
const ATTR={straight:[-3.22,.58,.80],cup:[.03,.62,1.03],score:[3.12,.82,.5]};
const LOOK=[0,.63,.22];
const subtract=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const norm=a=>a.map(v=>v/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function projector(w,h,view='bench'){
 const eye=EYES[view]??EYES.bench,front=norm(subtract(LOOK,eye)),right=norm(cross(front,[0,1,0])),up=cross(right,front);
 const focal=Math.min(w*1.27,h*.91);
 return p=>{const v=subtract(p,eye),depth=dot(v,front),z=focal/depth;return {x:w*.5+dot(v,right)*z,y:h*.315-dot(v,up)*z,depth,z};};
}
function targets(w,h,view){
 const p=projector(w,h,view),pad=Math.max(50,Math.min(72,w*.198,h*.132));
 const raw=Object.entries(ATTR).map(([value,pin])=>({value,pt:p(pin)}));
 const xs=raw.map(a=>Math.max(4+pad/2,Math.min(w-4-pad/2,a.pt.x)));
 for(let i=1;i<xs.length;i++)xs[i]=Math.max(xs[i],xs[i-1]+pad+7);
 if(xs.at(-1)>w-4-pad/2){
  xs[xs.length-1]=w-4-pad/2;
  for(let i=xs.length-2;i>=0;i--)xs[i]=Math.min(xs[i],xs[i+1]-pad-7);
 }
 return raw.map((a,i)=>({...a,x:xs[i]-pad*.5,y:Math.max(h*.26,a.pt.y-22),w:pad,h:44}));
}
const names={straight:'直式',cup:'杯式',score:'总谱'};
const hues={straight:'#edbb7a',cup:'#8bded3'};
const installed=[1.02,1.29,-.47];
const ok=Number.isFinite;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const blend=(a,b,n)=>a.map((v,i)=>v+(b[i]-v)*n);
const mute=id=>id==='straight'||id==='cup';
export function projectTrumpetMuteBench(w,h,study,view={}){
 if(!ok(w)||!ok(h)||w<200||h<340||!study)return null;
 const viewpoint=view?.viewpoint==='side'?'side':'bench';
 return {available:true,w,h,p:projector(w,h,viewpoint),targets:targets(w,h,viewpoint).map(t=>({...t,kind:t.value==='score'?'stand':'mute'})),viewpoint};
}
export function hitTrumpetMuteBench(s,x,y) {
 if(!ok(x)||!ok(y))return null;
 const t=s?.targets.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function trace(c,q,color,width=1,dash=[]){
 c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);
 c.beginPath();c.moveTo(q[0].x,q[0].y);for(const v of q.slice(1))c.lineTo(v.x,v.y);
 c.stroke();c.setLineDash([]);
}
function edge(c,p,world,color,width){trace(c,world.map(p),color,width);}
function face(c,p,world,color,outline){
 const q=world.map(p);c.beginPath();c.moveTo(q[0].x,q[0].y);
 for(const v of q.slice(1))c.lineTo(v.x,v.y);
 c.closePath();c.fillStyle=color;c.fill();
 if(outline){c.strokeStyle=outline;c.lineWidth=1;c.stroke();}
}
function plane(c,p,x,z,w,d,y,color,outline){
 face(c,p,[[x,y,z],[x+w,y,z],[x+w,y,z+d],[x,y,z+d]],color,outline);
}
function ink(c,s,x,y,color='#f9ecda',size=12,align='left'){
 c.font='600 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.textAlign=align;
 c.textBaseline='middle';c.fillText(s,x,y);
}
function panel(c,x,y,w,h,bg,edge){
 c.beginPath();
 if(typeof c.roundRect==='function')c.roundRect(x,y,w,h,5);else c.rect(x,y,w,h);
 c.fillStyle=bg;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function musicStand(c,p){
 for(const a of [-.34,.34])edge(c,p,[[3.12,0,.37],[3.12+a,0,.73]],'#9f9381',3);
 edge(c,p,[[3.12,0,.37],[3.12,1.58,.37]],'#919d9d',3);
 face(c,p,[[2.57,1.72,.22],[3.65,1.72,.22],[3.65,1.06,.57],[2.57,1.06,.57]],'#cdbda4','#f4dfb6');
 for(const t of [.14,.30,.45])edge(c,p,[[2.66,1.72-t,.22+t*.55],[3.56,1.72-t,.22+t*.55]],'#71685b',1);
}
function cueDesk(c,p,x,letter,assigned){
 const z=-2.18,y=1.41,col=assigned?'#f1ca88':'#9babaa';
 edge(c,p,[[x,0,z],[x,y,z]],'#7b8d89',2);
 face(c,p,[[x-.28,y+.15,z],[x+.28,y+.15,z],[x+.28,y-.19,z],[x-.28,y-.19,z]],'#30464a',col);
 const a=p([x,y,z]);
 ink(c,letter,a.x,a.y,col,10,'center');
}
function horn(c,p){
 plane(c,p,-1.98,-1.18,3.52,.88,.86,'#333f40','#9a8d78');
 for(const x of [-1.72,1.22])edge(c,p,[[x,0,-.37],[x,.86,-.37]],'#696b65',4);
 const bent=[[-1.82,1.39,-.53],[-.57,1.39,-.53],[-.57,1.15,-.85],[-1.5,1.12,-.85],[-1.52,1.27,-.94],[.54,1.27,-.47]];
 edge(c,p,bent,'#4d3826',11);edge(c,p,bent,'#c39259',6);
 face(c,p,[[.43,1.33,-.56],[.95,1.65,-.70],[1.18,1.62,-.70],[1.18,1.00,-.24],[.95,.98,-.24],[.43,1.19,-.37]],'#cc9e61','#f0c98d');
 const q=p([1.18,1.30,-.47]);
 c.beginPath();c.ellipse(q.x,q.y,Math.max(q.z*.10,2.6),q.z*.255,0,0,Math.PI*2);c.fillStyle='#473529';c.fill();
}
function tray(c,p,id){
 const [x,y,z]=ATTR[id],w=.77,d=.64;
 for(const dx of [-.29,.29])edge(c,p,[[x+dx,0,z+.19],[x+dx,y-.09,z+.19]],'#686b65',3);
 plane(c,p,x-w/2,z-d/2,w,d,y-.09,'#3c4444',hues[id]);
}
function tool(c,p,id,v){
 const [x,y,z]=v,cup=id==='cup',r=cup?.29:.23;
 face(c,p,[[x-.24,y-r*.39,z],[x-.24,y+r*.39,z],[x+.25,y+r,z],[x+.27,y-r,z]],id==='cup'?'#69b6ad':'#cca075','#f2e0bb');
 face(c,p,[[x-.24,y+r*.39,z],[x+.25,y+r,z],[x+.25,y+r*.73,z+.18],[x-.24,y+r*.25,z+.13]],id==='cup'?'#9de3d5':'#f8cf94');
 if(cup)edge(c,p,[[x+.22,y+r,z],[x+.30,y+r*.78,z+.16],[x+.30,y-r*.77,z+.16],[x+.22,y-r,z]],'#c9f6e9',3);
}
function bounds(a){return a&&ok(a.atMs)&&ok(a.endMs)&&a.atMs>=0&&a.endMs>a.atMs;}
function committed(plan){return Array.isArray(plan?.actions)?plan.actions.filter(bounds):[];}
function actualMotions(plan){
 return committed(plan).filter(a=>a.applied===true&&mute(a.mute)&&['remove','insert'].includes(a.id)).sort((a,b)=>a.atMs-b.atMs);
}
function pose(study,view){
 const poses={straight:ATTR.straight,cup:ATTR.cup}, initial=study?.initialMute;
 if(mute(initial))poses[initial]=installed;
 const scope=view?.play?.scope??view?.plan?.scope, ms=view?.play?.elapsedMs;
 if(!ok(ms)||ms<0||!['mix','trumpet','all','solo'].includes(scope))return poses;
 for(const a of actualMotions(view.plan)){
  if(ms<a.atMs)break;
  const dir=a.id==='remove'?1:0;
  const frac=view.reducedMotion?(ms>=a.endMs?1:0):clamp((ms-a.atMs)/(a.endMs-a.atMs),0,1);
  poses[a.mute]=dir?blend(installed,ATTR[a.mute],frac):blend(ATTR[a.mute],installed,frac);
 }
 return poses;
}
function room(c,s,study,v){
 const {w,h,p,targets,viewpoint}=s;
 const g=c.createLinearGradient(0,0,0,h*.62);
 g.addColorStop(0,'#23343c');g.addColorStop(.68,'#425356');g.addColorStop(1,'#1a2c31');
 c.fillStyle=g;c.fillRect(0,0,w,h);
 face(c,p,[[-4.4,3.27,-2.76],[4.4,3.27,-2.76],[4.4,0,-2.76],[-4.4,0,-2.76]],'#39494c','#69736f');
 for(let i=-4;i<5;i++)edge(c,p,[[i,0,-2.74],[i,3.23,-2.74]],'#52605c',1);
 plane(c,p,-4.4,-2.76,8.8,6,0,'#323c3c','#7b8176');
 for(let x=-4;x<=4;x++)edge(c,p,[[x,.01,-2.74],[x,.01,3.21]],'#4b5754',1);
 for(let z=-2;z<=3;z++)edge(c,p,[[-4.4,.01,z],[4.4,.01,z]],'#56615a',1);
 plane(c,p,-3.93,.33,4.80,1.25,.03,'#455759','#657e79');
 const objects=[
  {q:[-3.22,0,.80],draw:()=>tray(c,p,'straight')},{q:[.03,0,1.03],draw:()=>tray(c,p,'cup')},
  {q:[-.2,.12,-.67],draw:()=>horn(c,p)},{q:[3.12,0,.5],draw:()=>musicStand(c,p)},
  {q:[-2.69,.1,-2.18],draw:()=>cueDesk(c,p,-2.69,'A',cueFor(study)?.id==='desk-a')},
  {q:[2.69,.1,-2.18],draw:()=>cueDesk(c,p,2.69,'B',cueFor(study)?.id==='desk-b')}
 ];
 for(const [id,q] of Object.entries(pose(study,v)))objects.push({q,draw:()=>tool(c,p,id,q)});
 objects.sort((a,b)=>p(b.q).depth-p(a.q).depth).forEach(n=>n.draw());
 panel(c,9,9,w-18,27,'#223036','#8b8876');
 ink(c,viewpoint==='side'?'侧看  /  喇叭口':'工具台  /  弱音器与总谱',17,22);
 for(const t of targets){
  const color=hues[t.value]??'#ead8b2',picked=t.kind==='mute'&&t.value===v.selectedMute;
  trace(c,[t.pt,{x:t.x+t.w*.5,y:t.y+19}],color);
  panel(c,t.x,t.y,t.w,t.h,picked?color:'#22323a',color);
  ink(c,names[t.value],t.x+t.w*.5,t.y+22,picked?'#263530':'#f8ead5',12,'center');
 }
}
function cueFor(study){
 const ref=study?.readyCue;
 return ok(ref?.atMs)?ref:Array.isArray(study?.cues)?study.cues.find(c=>c.id===ref):null;
}
function timing(c,s,study,v){
 const {w,h}=s,top=h*.597,x0=56,x1=w-19,down=h-27,dur=study.durationMs;
 if(!ok(dur)||dur<=0)return;
 const X=t=>x0+(x1-x0)*clamp(t/dur,0,1),base=top+38;
 const notes=Array.isArray(study.notes)?study.notes.filter(bounds):[],first=notes[0],entry=notes.at(-1);
 const cue=cueFor(study),acts=committed(v.plan),moving=actualMotions(v.plan);
 const row={score:base,hands:base+22,tool:base+44};
 const sx=[{id:'score',label:'总谱'},{id:'hands',label:'操作'},{id:'tool',label:'状态'}];
 panel(c,8,top-4,w-16,h-top-5,'#17262a','#647571');
 ink(c,'同一时间尺',16,top+9,'#f4e9db',11);
 ink(c,'虚线提示 / 实线入奏',x1,top+9,'#c7dddf',11,'right');
 for(const item of sx){const y=row[item.id];ink(c,item.label,16,y,'#efe6d8',12);trace(c,[{x:x0,y},{x:x1,y}],'#4c6161');}
 for(const ms of [0,dur*.25,dur*.50,dur*.75,dur]){
  const tick=Math.round(ms/study.tickMs);
  trace(c,[{x:X(ms),y:base-10},{x:X(ms),y:down}],'#516467',1,[2,3]);
  if(ok(tick))ink(c,String(tick),X(ms),down+10,'#d5d9ca',10,ms===0?'left':ms===dur?'right':'center');
 }
 const segment=(a,b,y,col,width=8,dash=[])=>{if(ok(a)&&ok(b)&&b>a)trace(c,[{x:X(a),y},{x:X(b),y}],col,width,dash);};
 for(const n of notes)segment(n.atMs,n.endMs,row.score,'#cddddd');
 for(const a of acts)segment(a.atMs,a.endMs,row.hands,a.applied===true?'#efb781':'#c6aeb4',6,a.applied===true?[]:[3,3]);
 let fitted=study.initialMute,start=0;
 for(const a of moving){
  if(mute(fitted))segment(start,a.endMs,row.tool,hues[fitted],5);
  fitted=a.id==='insert'?a.mute:null;start=a.endMs;
 }
 if(mute(fitted))segment(start,dur,row.tool,hues[fitted],5);
 if(ok(cue?.atMs))trace(c,[{x:X(cue.atMs),y:base-14},{x:X(cue.atMs),y:row.tool+8}],'#f5cc82',1.5,[4,2]);
 if(entry&&entry!==first)trace(c,[{x:X(entry.atMs),y:base-14},{x:X(entry.atMs),y:row.tool+8}],'#f9efdc',1.5);
 const play=v?.play;
 if(!v.reducedMotion&&ok(play?.elapsedMs)&&play.elapsedMs>=0&&play.elapsedMs<=dur&&['mix','trumpet','ensemble','target','all','solo','band'].includes(v?.plan?.scope)){
  const x=X(play.elapsedMs);trace(c,[{x,y:base-14},{x,y:row.tool+8}],'#b4f7f3',1.6);
 }
}
export function drawTrumpetMuteBench(c,s,study,view={}){
 if(!c||!s?.p||!study)return;
 c.save();room(c,s,study,view);timing(c,s,study,view);c.restore();
}
