const finite=Number.isFinite, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const v=(a,b)=>a.map((n,i)=>n-b[i]), dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], unit=a=>a.map(n=>n/Math.hypot(...a));
const ports={
  program:[-2.52,.74,1.24],cue:[-2.93,2.85,-1.41],decoy:[-.30,2.90,-1.51],
  detector:[2.32,2.62,-1.37],mix:[2.32,.75,1.39]
};
const camera={stage:[2.90,4.70,10.0],trace:[-3.55,4.4,10.45]};
export function projectSidechainDucking(w,h,study,view={}){
 if(!finite(w)||!finite(h)||w<230||h<410||!finite(study?.durationMs)||study.durationMs<=0)return {available:false,targets:[]};
 const value=view.viewpoint??view.look??view.mode, mode=value==='trace'?'trace':'stage';
 const b={x:10,y:45,w:w-20,h:h-202};
 const eye=camera[mode], look=[0,1.55,0], f=unit(v(look,eye)),u=unit(cross(f,[0,1,0])),vv=cross(u,f);
 const raw=p=>{const d=v(p,eye),z=dot(d,f);return {x:dot(d,u)/z,y:-dot(d,vv)/z,z};};
 const ext=[];
 for(const x of [-3.13,3.11])for(const y of [0,3.15])for(const z of [-1.57,1.7])ext.push(raw([x,y,z]));
 const xs=ext.map(p=>p.x),ys=ext.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const scale=Math.min((b.w-50)/(x1-x0),(b.h-48)/(y1-y0));
 const P=p=>{const c=raw(p);return {x:b.x+b.w*.5+(c.x-(x0+x1)/2)*scale,y:b.y+b.h*.5+(c.y-(y0+y1)/2)*scale,z:c.z};};
 const externals=study.ports?.filter(p=>p?.id==='cue'||p?.id==='decoy')??[];
 const first=externals[0]?.id==='decoy'?'decoy':'cue', second=first==='cue'?'decoy':'cue';
 const sockets={program:ports.program,[first]:ports.cue,[second]:ports.decoy,detector:ports.detector,mix:ports.mix};
 const names={...NAMES,[first]:'外部 A',[second]:'外部 B'};
 const targets=Object.entries(sockets).map(([value,world])=>{const {x,y}=P(world);return {kind:'port',value,x:x-22,y:y-22,w:44,h:44};});
 return {available:true,w,h,mode,bounds:b,point:P,targets,sockets,names};
}
export function hitSidechainDucking(shape,x,y){
 if(!shape?.available||!finite(x)||!finite(y))return null;
 const b=shape.targets.find(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h);
 return b?{kind:b.kind,value:b.value}:null;
}
const NAMES={program:'节目',cue:'外部 A',decoy:'外部 B',detector:'探测',mix:'混音'};
const PING={program:'#b7d5f2',cue:'#d7d3f0',decoy:'#d7d3f0',detector:'#abe4de',mix:'#f5d5ad'};
const SOURCE=['cue','decoy','program'];
const VCA=[.03,.92,1.31],FG=[-.68,.23,1.48];
function label(c,text,x,y,ink='#f4eee1',size=11,align='left',weight=550){
 c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(text,x,y);
}
function rect(c,{x,y,w,h},fill,stroke){
 c.fillStyle=fill;c.fillRect(x,y,w,h);
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function poly(c,points,ink){
 if(!points.length)return;
 c.beginPath();c.moveTo(points[0].x,points[0].y);
 for(const p of points.slice(1))c.lineTo(p.x,p.y);
 c.closePath();c.fillStyle=ink;c.fill();
}
function wire(c,p,ink,width=1,dash=[]){
 if(p.length<2)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);
 for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.strokeStyle=ink;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function spot(c,p,r,ink,edge){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function paintRoom(c,s,study,view,plan){
 const P=s.point,Q=(x,y,z)=>P([x,y,z]), b=s.bounds, ports=s.sockets;
 const rear=study.id==='transfer'?'#3f495b':'#43546a';
 poly(c,[Q(-3.13,.02,-1.57),Q(3.11,.02,-1.57),Q(3.11,3.15,-1.57),Q(-3.13,3.15,-1.57)],rear);
 for(const x of [-3.07,-2.51,-1.95,-1.39,-.83,-.27,.29,.85,1.41,1.97,2.53,3.09])
  wire(c,[Q(x,.07,-1.54),Q(x,3.1,-1.54)],'#7591a46a',.73);
 poly(c,[Q(-3.13,.02,-1.57),Q(3.11,.02,-1.57),Q(3.11,.02,1.70),Q(-3.13,.02,1.70)],'#3a5065');
 poly(c,[Q(-3.13,.02,1.70),Q(3.11,.02,1.70),Q(3.11,-.16,1.70),Q(-3.13,-.16,1.70)],'#2b394c');
 for(const z of [-1.35,-.78,-.24,.44,1.05,1.66])
  wire(c,[Q(-3.1,.026,z),Q(3.1,.026,z)],'#637c92',.65);
 for(const x of [-2.7,-1.35,0,1.35,2.7])wire(c,[Q(x,.029,-1.5),Q(x,.029,1.68)],'#688193',.65);
 const deck=(x,y,z,wide,long)=>[Q(x-wide,y,z-long),Q(x+wide,y,z-long),Q(x+wide,y,z+long),Q(x-wide,y,z+long)];
 poly(c,deck(-.03,.58,1.19,2.88,.39),'#627386');
 poly(c,deck(.02,2.30,-1.32,2.96,.13),'#607784');
 for(const [xx,z] of [[-2.78,1.44],[2.74,1.44],[-2.82,-1.36],[2.73,-1.36]]){
  const top=z<0?2.3:.57;
  poly(c,[Q(xx-.10,.028,z),Q(xx+.10,.028,z),Q(xx+.10,top,z),Q(xx-.10,top,z)],'#647f92');
 }
 label(c,s.mode==='trace'?'从侧架追线':'从混音席观察',b.x+8,b.y+11,'#dce8e5',9.5);
 // Immutable audible feeds never reach the detector. The front signal is independent of the key.
 const base=[ports.program,[-1.39,.77,1.23],VCA,[1.43,.78,1.38],ports.mix].map(P);
 wire(c,base,'#1c2d44',5.4);wire(c,base,'#b4d4ef',2.45);
 const front=[FG,[.22,.20,1.58],[1.56,.38,1.62],ports.mix].map(P);
 wire(c,front,'#222d3e',4.4);wire(c,front,'#f4ca93',2);
 const fore=P(FG);spot(c,fore,3.8,'#f2ca97','#313d48');
 label(c,'固定前景',fore.x,fore.y+11,'#f4d9af',9.5,'center',690);
 const vca=P(VCA);spot(c,vca,5.3,'#a6c4d4','#2b3e55');
 label(c,'节目增益',vca.x,vca.y+12,'#e0e7e3',9.5,'center',690);
 const draft=view.draft?.caseId===study.id?view.draft:null,source=SOURCE.includes(draft?.source)?draft.source:null;
 if(source){
  const a=ports[source],up=source==='program'?1.65:Math.min(3.04,a[1]+.11);
  const keyCable=[a,[a[0]+.18,up,a[2]-.09],[.97,2.81,-1.48],ports.detector].map(P);
  wire(c,keyCable,'#102d38',4.4);wire(c,keyCable,'#a5e5e0',2,[4,3]);
  const control=[ports.detector,[1.48,2.45,-.97],[.63,1.54,.54],VCA].map(P);
  wire(c,control,'#23374d',3.65);wire(c,control,'#9fc8d5',1.5,[3,3]);
  // A solo detector/diagnostic scope never confers an installed route to mix.
  if(draft.keyOutput==='mix'&&(!plan||plan.scope!=='mix'||plan.audibleKey===source)){
   const monitor=[a,[a[0]+.04,up-.15,1.50],[1.55,1.04,1.63],ports.mix].map(P);
   wire(c,monitor,'#233044',4.3);wire(c,monitor,'#e6b6d3',1.95);
  }
 }
 for(const p of s.targets){
  const chosen=view.selectedPort===p.value||view.port===p.value, ink=PING[p.value];
  rect(c,p,chosen?'#e4d0ab':'#263d51',chosen?'#fff0c4':ink+'bd');
  const q=P(ports[p.value]);spot(c,{x:q.x,y:q.y+6},chosen?5.1:3.8,chosen?'#314b55':ink,'#203348');
  label(c,s.names[p.value],q.x,q.y-9,chosen?'#263541':ink,10,'center',720);
 }
}
const playingScope=view=>view.play?.scope??null;
const okWindow=(w,d)=>w&&finite(w.startMs)&&finite(w.endMs)&&w.startMs>=0&&w.startMs<w.endMs&&w.endMs<=d;
function paintTrace(c,s,study,view,plan){
 const {w,h}=s, d=study.durationMs, x0=64,x1=w-13, start=h-143, gy=start+43, low=gy+43, t=ms=>x0+(x1-x0)*ms/d;
 rect(c,{x:10,y:start,w:w-20,h:126},'#212f43','#627f95');
 const solo=playingScope(view)&&playingScope(view)!=='mix';
 label(c,plan?(solo?'混音草稿曲线 · 隔离听':'实际混音草稿曲线'):'参数未写齐 · 尚无实际曲线',17,start+12,'#edddba',10,'left',700);
 for(const x of [0,.25,.5,.75,1]){
  const u=t(x*d);wire(c,[{x:u,y:start+21},{x:u,y:low+15}],'#6d869470',.75);
  if(x===0||x===.5||x===1)label(c,(x*d/1000).toFixed(x===0?0:1)+' s',u,low+25,'#cad9df',9,x===1?'right':x===0?'left':'center');
 }
 label(c,'探测门',17,start+28,'#c3e8e6',9.6,'left',690);label(c,'节目衰减',17,gy+13,'#dbe9ef',9.6,'left',690);label(c,'时段',17,low+11,'#ecdfc4',9.3,'left',680);
 wire(c,[{x:x0,y:gy},{x:x1,y:gy}],'#91a9b0',.85);wire(c,[{x:x0,y:low},{x:x1,y:low}],'#526e81',.75);
 for(const name of ['protection','recovery'])for(const zone of study.windows?.[name]??[]){
  if(!okWindow(zone,d))continue;
  const a=t(zone.startMs),z=t(zone.endMs),color=name==='protection'?'#b59779':'#7ea79a';
  rect(c,{x:a,y:low+5,w:z-a,h:9},color);
  if(z-a>=40)label(c,name==='protection'?'避让':'恢复',(a+z)/2,low+10,'#1e3240',8.1,'center',750);
 }
 if(plan){
  const block=finite(study.blockMs)&&study.blockMs>0?study.blockMs:20, gates=(plan.detector??[]).filter(g=>g&&finite(g.atMs)&&g.atMs>=0&&g.atMs<d);
  let a=null,z=null;
  const flush=()=>{if(a!==null&&z>a)rect(c,{x:t(a),y:start+23,w:t(z)-t(a),h:9},'#95d9d3');a=z=null;};
  for(const g of gates){
   if(g.active===true&&a===null){a=g.atMs;z=Math.min(d,g.atMs+block);}
   else if(g.active===true&&g.atMs<=z+.01){z=Math.min(d,g.atMs+block);}
   else if(g.active===true){flush();a=g.atMs;z=Math.min(d,g.atMs+block);}
   else flush();
  }
  flush();
  const gain=(plan.reduction??[]).filter(a=>a&&finite(a.atMs)&&finite(a.db)&&a.atMs>=0&&a.atMs<=d);
  if(gain.length>1){
   const points=gain.map(a=>({x:t(a.atMs),y:gy+clamp(a.db/12,0,1)*(low-gy)}));
   wire(c,points,'#bbdff4',2.2);
  }
 }
 const playing=view.play;
 if(playing&&finite(playing.elapsedMs)&&playing.elapsedMs>=0&&playing.elapsedMs<d){
  const x=t(playing.elapsedMs);wire(c,[{x,y:start+20},{x,y:low+16}],'#fff0bc',1.6);
  if(playing.visual)label(c,'静默时钟',w-18,start+12,'#f1d6a8',9.3,'right',710);
 }
}
export function drawSidechainDucking(c,s,study,view={}){
 if(!c||!s?.available)return;
 const {w,h,bounds:b}=s;
 const plan=view.plan?.id===study.id&&view.plan.durationMs===study.durationMs&&view.plan.complete===true?view.plan:null;
 const bg=c.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#364d62');bg.addColorStop(.54,'#2b4055');bg.addColorStop(1,'#18293e');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 rect(c,{x:12,y:13,w:18,h:2},'#f4d39e');
 label(c,'固定节目 · 独立探测 · 实际混音',36,14,'#f9debd',12,'left',720);
 const selected=view.selectedPort??view.port;
 label(c,selected&&s.names[selected]?'只定位端口：'+s.names[selected]:'端口预选不会替你接线',12,33,'#e0eaec',10.5,'left',560);
 rect(c,b,'#263b4e','#829dae');
 c.save();c.beginPath();c.rect(b.x+1,b.y+1,b.w-2,b.h-2);c.clip();
 paintRoom(c,s,study,view,plan);
 c.restore();
 paintTrace(c,s,study,view,plan);
}
