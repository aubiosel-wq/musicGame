const WORD={meri:'靠近',neutral:'中位',kari:'离开'};
const COLOR={meri:'#a9d9cf',neutral:'#e0c79d',kari:'#efba9e'};
const finite=Number.isFinite,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const vec=(a,b)=>a.map((n,i)=>n-b[i]), dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], unit=a=>a.map(n=>n/Math.hypot(...a));
const RIM=[0,1.66,.12];
export function shakuhachiGestureBody(sign){
 if(!finite(sign)||sign<-1||sign>1)return null;
 const theta=.48+.16*sign,direction=[Math.sin(theta),-Math.cos(theta),.10*sign];
 return {chin:[-.33-.17*sign,1.78+.17*sign,.12],rim:[...RIM],end:RIM.map((p,i)=>p+1.52*direction[i])};
}
function label(c,t,x,y,color='#f6ead2',size=11,align='left',weight=550){
 c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.font=weight+' '+size+'px system-ui,sans-serif';c.fillText(t,x,y);
}
function poly(c,p,color){
 if(!p.length)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);c.closePath();c.fillStyle=color;c.fill();
}
function line(c,p,color,width=1,dashes=[]){
 if(p.length<2)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dashes);c.stroke();c.setLineDash([]);
}
function dotAt(c,p,r,color,stroke){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function rect(c,{x,y,w,h},color,stroke=null){
 c.fillStyle=color;c.fillRect(x,y,w,h);
 if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function paintBench(c,g,p,study,kind){
 const Q=(x,y,z)=>p([x,y,z]);
 const fall=study.id==='transfer';
 const wall=fall?'#35433e':'#374a3e', far=fall?'#4b5450':'#50614f';
 poly(c,[Q(-1.72,.02,-.55),Q(1.65,.02,-.55),Q(1.65,2.94,-.55),Q(-1.72,2.94,-.55)],wall);
 for(const x of [-1.61,-1.27,-.93,-.59,-.25,.09,.43,.77,1.11,1.45]){
  line(c,[Q(x,.15,-.53),Q(x,2.76,-.53)],far,.85);
 }
 poly(c,[Q(-1.72,.02,-.55),Q(1.65,.02,-.55),Q(1.65,.02,.85),Q(-1.72,.02,.85)],'#42564b');
 for(const x of [-1.55,-.83,-.12,.60,1.32])line(c,[Q(x,.023,-.52),Q(x,.023,.84)],'#647464',.7);
 poly(c,[Q(-1.5,.73,-.3),Q(.73,.73,-.3),Q(.73,.73,-.08),Q(-1.5,.73,-.08)],'#776b4e');
 poly(c,[Q(-1.5,.73,-.08),Q(.73,.73,-.08),Q(.73,.66,-.08),Q(-1.5,.66,-.08)],'#4d5040');
 const yaw=g.viewpoint==='profile';
 label(c,yaw?'侧视示意':'排练席示意',g.bounds.x+7,g.bounds.y+13,'#cedecc',9.5);
}
function paintBody(c,g,sign){
 const {chin,rim,end}=shakuhachiGestureBody(sign), p=g.point;
 const tubeAxis=unit(vec(end,rim)), surfaceX=unit(cross(tubeAxis,[0,0,1])), surfaceZ=cross(tubeAxis,surfaceX);
 const face=[[-1.50,1.09,.14],[-1.29,1.54,.17],[-1.24,2.18,.12],[-1.12,2.54,.12],[-.80,2.67,.11],[-.57,2.58,.11],
  [-.49,2.38,.11],[-.35,2.28,.11],[-.42,2.22,.11],[chin[0]-.03,chin[1]+.12,.12],chin,[chin[0]-.32,chin[1]-.19,.16],
  [-.76,1.35,.21],[-.71,.82,.20],[-1.43,.81,.16]].map(p);
 poly(c,face,'#627b6c');line(c,face.slice(3,12),'#b3c6ab',1.13);
 poly(c,[p([-.81,1.39,.20]),p([-.73,.86,.20]),p([-1.40,.86,.18]),p([-1.39,1.06,.20])],'#445e57');
 const ring=(org,rad)=>Array.from({length:12},(_,k)=>{const a=k*Math.PI/6;return org.map((x,i)=>x+rad*(surfaceX[i]*Math.cos(a)+surfaceZ[i]*Math.sin(a)));});
 const upper=ring(rim,.084),lower=ring(end,.097);
 const faces=upper.map((x,i)=>{const j=(i+1)%upper.length;return {verts:[x,upper[j],lower[j],lower[i]].map(p),tone:['#826846','#9c7f55','#cfad73','#bb985f','#7a6248','#69533d'][i%6]};});
 const depth=f=>f.verts.reduce((x,q)=>x+q.z,0)/f.verts.length;
 for(const f of faces.sort((a,b)=>depth(b)-depth(a)))poly(c,f.verts,f.tone);
 poly(c,upper.map(p),'#8b7052');poly(c,ring(rim,.052).map(p),'#273938');
 for(const x of [.32,.53,.81]){
  const mid=rim.map((q,i)=>q+(end[i]-q)*x);
  const traced=ring(mid,.094).map(p);line(c,[...traced,traced[0]],'#d0ae738e',.75);
 }
 const cp=p(chin),rp=p(rim);
 line(c,[cp,rp],'#fff1cb',1.1,[2,3]);dotAt(c,cp,3.2,'#f0dbb2','#344e43');dotAt(c,rp,3.2,'#f0dbb2','#344e43');
}
const KEYS=['depart','reach','leave','home'];
const KNAME={depart:'离开中位',reach:'抵达',leave:'开始回程',home:'回到中位'};
const PHASES=['before','unwritten','neutral','out','hold','return','after'];
function selectKey(value){return Number.isInteger(value)?KEYS[value]??'depart':KEYS.includes(value)?value:'depart';}
function legit(study,a,b){return finite(a)&&finite(b)&&a>=0&&a<b&&b<=study.ticks;}
function authored(study,view){
 const draft=view.draft?.caseId===study.id?view.draft:null;
 return KEYS.map(key=>{
  const row=Array.isArray(view.gestureRows)?view.gestureRows.find(r=>r?.key===key):null;
  const n=row?.tick??draft?.knots?.[key],tick=Number.isInteger(n)&&n>=0&&n<=study.ticks?n:null;
  const phase=PHASES.includes(row?.phase)?row.phase:null;
  const amount=tick!==null&&phase&&phase!=='unwritten'&&finite(row?.amount)&&row.amount>=-1&&row.amount<=1?row.amount:null;
  return {key,tick,phase,amount};
 });
}
function currentPose(g,view,rows){
 const play=view.play, activeDraft=play&&(play.scope==='mix'||play.scope==='tube');
 if(play&&!activeDraft)return {amount:0,label:play.scope==='neutral'?'中位对照 · 竹管不转':'固定参照 · 不示范姿态'};
 const p=play?play.pose:(view.pose??rows.find(r=>r.key===g.selected));
 if(!p||!finite(p.amount)||p.amount< -1||p.amount>1||!PHASES.includes(p.phase)||p.phase==='unwritten'){
  return {amount:0,label:play?'尚无成形姿态 · 竹管示意':'未到可显示的实际姿态'};
 }
 const glyph=p.amount<0?'meri':p.amount>0?'kari':'neutral';
 return {amount:p.amount,label:(play?'当前草稿 · ':'已写位置 · ')+WORD[glyph]};
}
export function projectShakuhachiPitchGesture(w,h,study,view={}){
 if(!finite(w)||!finite(h)||w<225||h<400||!Number.isInteger(study?.ticks)||study.ticks<=0)return {available:false,targets:[]};
 const viewChoice=view.viewpoint??view.look??view.mode;
 const viewpoint=viewChoice==='profile'?'profile':'stage', selected=selectKey(view.selected);
 const bedTop=h-60, bounds={x:11,y:46,w:w-22,h:bedTop-141};
 const camera=viewpoint==='profile'?[.28,2.50,7.95]:[-3.55,2.95,6.8],focus=[.01,1.31,0], f=unit(vec(focus,camera)),u=unit(cross(f,[0,1,0])),v=cross(u,f);
 const raw=p=>{const q=vec(p,camera),z=dot(q,f);return {x:dot(q,u)/z,y:-dot(q,v)/z,z};};
 const samples=[];for(const x of [-1.72,1.65])for(const y of [.02,2.94])for(const z of [-.55,.85])samples.push(raw([x,y,z]));
 const xs=samples.map(p=>p.x),ys=samples.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const fz=Math.min((bounds.w-8)/(x1-x0),(bounds.h-8)/(y1-y0));
 const point=p=>{const q=raw(p);return {x:bounds.x+bounds.w/2+(q.x-(x0+x1)/2)*fz,y:bounds.y+bounds.h/2+(q.y-(y0+y1)/2)*fz,z:q.z};};
 const left=12,cw=(w-24-18)/4,targets=KEYS.map((key,i)=>({x:left+i*(cw+6),y:bedTop,w:cw,h:44,kind:'position',value:i,key}));
 const lx=49,rx=w-13,timeline={x:lx,y:bounds.y+bounds.h+18,w:rx-lx,h:68};
 const clockX=t=>lx+(rx-lx)*t/study.ticks;
 return {available:true,w,h,viewpoint,selected,bounds,point,timeline,clockX,targets};
}
export function hitShakuhachiPitchGesture(g,x,y){
 if(!g?.available||!finite(x)||!finite(y))return null;
 const hit=g.targets.find(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h);
 return hit?{kind:'position',value:hit.value,key:hit.key}:null;
}
function paintTime(c,g,study,view,rows){
 const {timeline:r,clockX:X}=g, y0=r.y,yT=y0+14,yR=y0+31,yP=y0+52,play=view.play;
 label(c,'竹管',12,yT,'#e9d5ac',9.7,'left',660);label(c,'参照',12,yR,'#c1d9cb',9.7,'left',660);label(c,'已写',12,yP,'#f4d7b4',9.7,'left',660);
 for(const y of [yT,yR,yP])line(c,[{x:r.x,y},{x:r.x+r.w,y}],'#5f7c74',.7);
 for(let t=0;t<=study.ticks;t++){
  const x=X(t);line(c,[{x,y:y0+3},{x,y:yP+10}],t%3===0?'#647b70':'#3b5b52',t%3===0?1:.55);
  if(t%3===0||t===study.ticks)label(c,''+t,x,y0-3,'#c7d8ca',8.8,'center');
 }
 const block=(a,b,y,h,ink)=>{if(legit(study,a,b))rect(c,{x:X(a),y:y-h/2,w:X(b)-X(a),h},ink);};
 const tone=study.tone, window=study.window;
 if(tone)block(tone.atTick,tone.endTick,yT,8,'#b39567');
 if(window&&legit(study,window.atTick,window.endTick)){
  const x0=X(window.atTick),x1=X(window.endTick);
  block(window.atTick,window.endTick,yP,18,'#45695b');
  line(c,[{x:x0,y:yP+9},{x:x1,y:yP+9}],'#a7bfaa',1.04,[3,3]);
  if(x1-x0>=47)label(c,'任务窗',(x0+x1)/2,yP+12,'#d0dfc7',8.5,'center',650);
 }
 for(const e of study.reference??[])if(e)block(e.atTick,e.endTick,yR,6,'#84aaa1');
 const writtenBreath=view.draft?.caseId===study.id?view.draft.breath:view.breath;
 const split=study.seamTick;
 if(writtenBreath==='reattack'&&rows.every((r,i)=>r.amount!==null&&(!i||rows[i-1].tick<r.tick))&&finite(split)&&tone&&split>tone.atTick&&split<tone.endTick){
  const x=X(split);line(c,[{x,y:yT-7},{x,y:yT+7}],'#ffe0ac',1.6);dotAt(c,{x,y:yT},2.6,'#ffe0ac','#58493b');
 }
 const physical=(r)=>({x:X(r.tick),y:yP-(r.amount??0)*6.5});
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i];
  if(a.tick!==null&&b.tick!==null&&a.amount!==null&&b.amount!==null){
   line(c,[physical(a),physical(b)],'#e9c9a4',1.45,[2,1]);
  }
 }
 for(const row of rows)if(row.tick!==null){
  const p=physical(row),k=row.amount<0?'meri':row.amount>0?'kari':'neutral';
  dotAt(c,p,g.selected===row.key?4:2.9,COLOR[k],'#29403a');
 }
 if(play&&['mix','tube','reference','neutral'].includes(play.scope)&&finite(play.elapsedMs)&&finite(study.tickMs)&&study.tickMs>0&&play.elapsedMs>=0&&play.elapsedMs<study.durationMs){
  const moment=play.elapsedMs/study.tickMs,x=X(view.reducedMotion?Math.floor(moment):moment);
  const yr=play.scope==='reference'?yR:play.scope==='tube'?yT:yT+8.5;
  const ys=play.scope==='reference'?yR:play.scope==='tube'?yP:yP;
  line(c,[{x,y:Math.min(yr,ys)-6},{x,y:Math.max(yr,ys)+6}],'#fff1cc',1.55);
 }
}
export function drawShakuhachiPitchGesture(c,g,study,view={}){
 if(!c||!g?.available)return;
 const {w,h,bounds:b}=g, rows=authored(study,view), pose=currentPose(g,view,rows);
 const bg=c.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#314a41');bg.addColorStop(.53,'#253e37');bg.addColorStop(1,'#162b28');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 rect(c,{x:12,y:13,w:18,h:2},'#f3d194');
 label(c,'吹口与下颌 · 相对姿态',36,14,'#f9dfb2',12,'left',730);
 const d=view.play?.visual?'静默 · ':'';
 label(c,d+pose.label,12,33,'#dce7d6',10.5);
 rect(c,b,'#263f36','#85a18e');
 c.save();c.beginPath();c.rect(b.x+1,b.y+1,b.w-2,b.h-2);c.clip();
 paintBench(c,g,g.point,study);paintBody(c,g,pose.amount);
 c.restore();
 paintTime(c,g,study,view,rows);
 for(const k of g.targets){
  const row=rows[k.value],selected=g.selected===k.key;
  rect(c,k,selected?'#efd0a1':row.tick!==null?'#495e50':'#334b41',selected?'#ffedc1':'#9fb4a1');
  const x=k.x+k.w/2;
  label(c,KNAME[k.key],x,k.y+13,selected?'#26342a':'#f3e8cd',g.w<310?10:11,'center',720);
  label(c,row.tick===null?'未写':'第 '+row.tick+' 格线',x,k.y+31,selected?'#344234':'#d7e7d4',9.5,'center',650);
 }
}
