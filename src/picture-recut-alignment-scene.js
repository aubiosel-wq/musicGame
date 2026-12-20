// Two material film reels on one integer frame ruler, plus separately
// authored cue/bed rails. A missing write is never rendered as DROP.
const ST=[{id:'picture',label:'看片台'},{id:'align',label:'对位台'},{id:'review',label:'回看席'}];
const CUTS=[{id:'original',label:'原剪辑'},{id:'revised',label:'新剪辑'}];
const P={sky:'#25374a',shadow:'#14222f',room:'#3c5060',dark:'#1b2a3a',floor:'#2a4050',
 rail:'#607f90',soft:'#bed3dc',paper:'#eed2a7',ink:'#f4efea',silver:'#b5ced5',blue:'#b7dedd',
 gold:'#f7d498',pale:'#f7e6cb',amber:'#a97952',teal:'#79a8a1',warm:'#3d5262',clip:'#2b4256'};
const OFF={available:false,targets:[]};
const n=v=>Number.isInteger(v);
const rect=(x,y,w,h)=>({x:x-w/2,y:y-h/2,w,h});
function pads(items,w,y,max=103){
 const step=(w-16)/Math.max(1,items.length),tw=Math.min(max,step-6);
 return items.map((v,i)=>({...v,hit:rect(8+(i+.5)*step,y,tw,44)}));
}
export function projectPictureRecutAlignment(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<245||h<402||!n(study?.original?.totalFrames)||
   !n(study?.revised?.totalFrames)||!Array.isArray(study.cues))return OFF;
 const opened=Boolean(view.opened),old=study.original,next=study.revised;
 const total=Math.max(old.totalFrames,next.totalFrames);
 const side=view.camera!=='overhead',station=view.station,cut=view.cut==='revised'?'revised':'original';
 const available=w-56,x0=32,x1=x0+available,xAt=frame=>x0+frame/total*available;
 const g={x0,x1,xAt,total,depth:side?13:7,oldY:112,newY:157,cueY:207,bedY:244,eventY:278};
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[];
 const stations=pads(ST,w,68,115).map(s=>({...s,legal:allowed.includes(s.id),arrived:station===s.id,selected:view.destination===s.id}));
 const pick=opened&&n(view.frame)&&view.frame>=0&&view.frame<study[cut].totalFrames?view.frame:null;
 const shot=pick===null?null:study[cut].shots.find(s=>s.atFrame<=pick&&s.endFrame>pick)??null;
 const source=shot?{shot:shot.id,sourceFrame:shot.sourceFrom+pick-shot.atFrame}:null;
 const picture=station==='picture'&&opened,align=station==='align'&&opened;
 const shots=picture?pads(study[cut].shots,w,h-94).map(s=>({...s,selected:s.id===source?.shot})):[];
 const extra=picture?pads([...CUTS.map(c=>({...c,kind:'cut'})),{id:'prev',label:'前一帧',kind:'step'},{id:'next',label:'后一帧',kind:'step'}],w,h-40)
  .map(c=>({...c,selected:c.id===cut})):[];
 const cues=align?pads(study.cues,w,h-40).map(c=>({...c,selected:c.id===view.cueId})):[];
 const d=view.draft?.caseId===study.id?view.draft:null;
 const positive=d?study.cues.filter(c=>n(d.cues?.[c.id])).map(c=>({...c,frame:d.cues[c.id]})):[];
 const dropped=d?study.cues.filter(c=>d.cues?.[c.id]==='drop'):[];
 const b0=d?.bedStart??null,b1=d?.bedEnd??null;
 const plan=opened&&view.plan?.caseId===study.id&&['original','revised'].includes(view.plan.cut)&&Array.isArray(view.plan.events)?view.plan:null;
 const clock=n(view.clockFrame)||Number.isFinite(view.clockFrame)?view.clockFrame:null;
 const playing=view.playCut==='original'||view.playCut==='revised'?view.playCut:plan?.cut??null;
 const targets=[
  ...stations.filter(s=>s.legal).map(s=>({kind:'station',value:s.id,...s.hit})),
  ...shots.map(s=>({kind:'shot',value:s.id,...s.hit})),
  ...extra.map(s=>({kind:s.kind,value:s.id,...s.hit})),
  ...cues.map(s=>({kind:'cue',value:s.id,...s.hit})),
 ];
 return {available:true,w,h,g,stations,station,opened,cut,pick,source,shot,shots,extra,cues,targetCue:view.cueId,
  d,positive,dropped,b0,b1,plan,clock,playing,targets,focus:view.focus??null};
}
export function hitPictureRecutAlignment(p,x,y){
 if(!p?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h)??null;
}
function path(ctx,pts){ctx.beginPath();ctx.moveTo(...pts[0]);for(const t of pts.slice(1))ctx.lineTo(...t);}
function line(ctx,c,width,pts,dash=[]){
 ctx.setLineDash(dash);path(ctx,pts);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();if(dash.length)ctx.setLineDash([]);
}
function polygon(ctx,c,pts){path(ctx,pts);ctx.closePath();ctx.fillStyle=c;ctx.fill();}
function label(ctx,s,x,y,c=P.ink,sz=12,align='center',max){
 ctx.fillStyle=c;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font='600 '+sz+'px system-ui,sans-serif';
 if(Number.isFinite(max))ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
function plate(ctx,r,caption,tag='',selected=false,enabled=true){
 ctx.fillStyle=selected?'#514637':enabled?P.warm:P.dark;ctx.fillRect(r.x,r.y,r.w,r.h);
 ctx.strokeStyle=selected?P.gold:enabled?P.soft:P.rail;ctx.lineWidth=selected?1.75:1;
 ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
 const x=r.x+r.w/2;
 label(ctx,caption,x,r.y+(tag?15:22),enabled?P.ink:P.soft,12,'center',r.w-7);
 if(tag)label(ctx,tag,x,r.y+32,selected?P.gold:P.soft,9,'center',r.w-8);
}
function theatre(ctx,p,study){
 const {w,h,g}=p,grad=ctx.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,P.sky);grad.addColorStop(.65,P.dark);grad.addColorStop(1,P.floor);
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 polygon(ctx,P.room,[[0,36],[w*.31,8],[w*.69,8],[w,36],[w,98],[0,98]]);
 line(ctx,P.rail,1,[[7,36],[w*.31,9],[w*.69,9],[w-7,36]]);
 for(let i=1;i<7;i++)line(ctx,'#8babb683',.8,[[w/2+(i*w/7-w/2)*.45,9],[i*w/7,36]]);
 label(ctx,'对位台 · '+study.fps+' 帧／秒',w/2,27,P.gold,12);
 const f=h-132;
 polygon(ctx,P.floor,[[g.x0+g.depth,f],[g.x1+g.depth,f],[w,h],[0,h]]);
 for(let i=0;i<8;i++)line(ctx,P.room,1,[[w*.18+i*w*.64/7,f],[i*w/7,h]]);
 for(const s of p.stations)plate(ctx,s.hit,s.label,s.arrived?'到站':s.selected?'预选':'',s.selected||s.arrived,s.legal||s.arrived);
}
function rail(ctx,p,y,name,ink){
 const {x0,x1,depth}=p.g;ctx.fillStyle=P.dark;ctx.fillRect(x0,y,x1-x0,21);
 polygon(ctx,P.room,[[x0,y+20],[x1,y+20],[x1+depth,y+26],[x0+depth,y+26]]);
 label(ctx,name,x0-4,y+10,ink,9,'right');
}
function reels(ctx,p,study){
 const g=p.g;
 for(const [i,key] of ['original','revised'].entries()){
  const reel=study[key],y=i===0?g.oldY:g.newY,tone=i===0?P.paper:P.blue;
  rail(ctx,p,y,i===0?'旧版':'新版',tone);
  if(!p.opened)continue;
  for(const clip of reel.shots){
   const a=g.xAt(clip.atFrame),b=g.xAt(clip.endFrame);
   ctx.fillStyle=(clip.id==='x')?'#6f594c':P.clip;ctx.fillRect(a,y+2,b-a-.5,17);
   line(ctx,tone,1.15,[[a,y+2],[a,y+19]]);
   for(let z=a+5;z<b-4;z+=12){ctx.fillStyle=tone;ctx.fillRect(z,y+4,3,1);}
   label(ctx,clip.label,(a+b)/2,y+12,tone,9,'center',b-a-2);
  }
  const edge=g.xAt(reel.totalFrames);
  line(ctx,tone,1.2,[[edge,y+2],[edge,y+22]]);
  label(ctx,reel.totalFrames+'f',Math.min(g.x1,edge),y+32,tone,8,'right');
  if(p.pick!==null&&p.cut===key){
   const x=g.xAt(p.pick);line(ctx,P.gold,1.3,[[x,y-4],[x,y+23]]);
   polygon(ctx,P.gold,[[x-3,y-4],[x+3,y-4],[x,y+1]]);
  }
  if(p.playing===key&&p.clock!==null&&p.clock>=0&&p.clock<reel.totalFrames){
   const x=g.xAt(p.clock);line(ctx,P.ink,1.4,[[x,y+1],[x,y+22]],[3,2]);
  }
 }
 if(!p.opened)label(ctx,'先打开两卷的剪辑记录',p.w/2,g.newY+31,P.soft,11);
 else if(p.source){const s=p.source,clip=p.shot;
  label(ctx,'序列 '+p.pick+'f · '+clip.label+' 素材 '+s.sourceFrame+'f',p.w/2,g.newY+44,P.gold,10,'center',p.w-32);
 }
}
function authored(ctx,p,study){
 const {g,d,positive,dropped,b0,b1}=p;
 rail(ctx,p,g.cueY,'提示',P.gold);rail(ctx,p,g.bedY,'底声',P.teal);
 if(!p.opened)return;
 for(const c of positive){
  if(c.frame<0||c.frame>=study.revised.totalFrames)continue;
  const x=g.xAt(c.frame),r=g.xAt(Math.min(c.frame+c.lengthFrames,study.revised.totalFrames));
  ctx.fillStyle=P.gold;ctx.fillRect(x,g.cueY+8,Math.max(1,r-x),7);
  line(ctx,P.pale,1.1,[[x,g.cueY+3],[x,g.cueY+19]]);
  label(ctx,c.id.toUpperCase(),x+3,g.cueY+26,P.gold,8,'left');
 }
 if(n(b0)&&n(b1)&&b0>=0&&b1>b0&&b1<=study.revised.totalFrames){
  const a=g.xAt(b0),b=g.xAt(b1);
  ctx.fillStyle=P.teal;ctx.fillRect(a,g.bedY+6,b-a,9);
  line(ctx,P.soft,1,[[a,g.bedY+3],[a,g.bedY+19]]);
  line(ctx,P.soft,1,[[b,g.bedY+3],[b,g.bedY+19]]);
 }else for(const value of [b0,b1])if(n(value)&&value>=0&&value<=g.total){
  const x=g.xAt(value);line(ctx,P.teal,1.1,[[x,g.bedY+3],[x,g.bedY+19]]);
 }
 if(dropped.length&&p.station!=='picture'){
  const y=p.plan&&p.station==='review'?328:293,tw=Math.min(110,p.w*.4),x=g.x1-tw+3;
  polygon(ctx,P.room,[[x,y-9],[x+tw,y-9],[x+tw+5,y+8],[x+5,y+8]]);
  line(ctx,P.rail,1,[[x+6,y+7],[x+tw,y+7]],[3,2]);
  label(ctx,'撤下：'+dropped.map(c=>c.id.toUpperCase()).join('、'),x+tw/2,y-1,P.soft,9,'center',tw-12);
 }
 if(!positive.length&&!dropped.length)label(ctx,'提示尚未写入',p.w/2,g.cueY+10,P.soft,9);
 if(!n(b0)&&!n(b1))label(ctx,'底声尚未写入',p.w/2,g.bedY+10,P.soft,9);
 if(d?.bedJoin&&!(p.station==='review'&&p.plan)){
  const j=study.joinOptions.find(x=>x.id===d.bedJoin);
  if(j)label(ctx,j.label,p.w/2,g.bedY+30,P.soft,9,'center',p.w-48);
 }
}
function presented(ctx,p){
 if(!p.plan||p.station!=='review')return;
 const {g}=p;rail(ctx,p,g.eventY,'呈现',P.silver);
 for(const e of p.plan.events){
  if(!n(e.startFrame)||!n(e.endFrame)||e.startFrame<0||e.endFrame<=e.startFrame||e.endFrame>g.total)continue;
  const x=g.xAt(e.startFrame),z=g.xAt(e.endFrame),voice=e.voice==='bed',y=g.eventY+(voice?12:4);
  ctx.fillStyle=voice?P.teal:P.gold;ctx.fillRect(x,y,z-x,5);
  line(ctx,P.ink,1,[[x,y-1],[x,y+5]]);
 }
 if(Number.isFinite(p.clock)&&p.clock>=0&&p.clock<p.plan.totalFrames){
  const x=g.xAt(p.clock);line(ctx,P.ink,1.15,[[x,g.eventY+1],[x,g.eventY+21]]);
 }
 label(ctx,(p.plan.cut==='original'?'原剪辑':'新版草稿')+' · 实际呈现',p.w/2,g.eventY+32,P.soft,10);
}
export function drawPictureRecutAlignment(ctx,p,study,view={}){
 if(!ctx||!p?.available)return;
 theatre(ctx,p,study);reels(ctx,p,study);authored(ctx,p,study);presented(ctx,p);
 for(const s of p.shots)plate(ctx,s.hit,s.label,s.selected?'所在镜头':'',s.selected);
 for(const a of p.extra)plate(ctx,a.hit,a.label,a.selected?'所看卷':'',a.selected);
 for(const a of p.cues)plate(ctx,a.hit,a.label,p.d?.cues?.[a.id]==='drop'?'已撤下':n(p.d?.cues?.[a.id])?'已写':a.selected?'预选':'',a.selected);
 const f=p.targets.find(q=>q.kind===p.focus?.kind&&q.value===p.focus?.value);
 if(f){ctx.strokeStyle=P.blue;ctx.lineWidth=2;ctx.strokeRect(f.x+3,f.y+3,f.w-6,f.h-6);}
}
