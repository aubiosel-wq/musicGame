const A='#c7eadb',B='#ecd1eb',K='#ffe1ad';
const tones={a:A,b:B};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>Number.isInteger(m)?names[((m%12)+12)%12]+(Math.floor(m/12)-1):'';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const cache=new WeakMap();
function targets(w,list,y,kind,max=105){
 const n=list.length,gap=6;
 if(!n)return [];
 const q=Math.min(max,(w-18-(n-1)*gap)/n);
 if(q<44)return [];
 const first=(w-q*n-gap*(n-1))/2;
 return list.map((value,i)=>{const l=first+i*(q+gap);return {kind,value,left:l,right:l+q,top:y,bottom:y+44,w:q,h:44,x:l+q/2,y:y+22};});
}
export function projectEchoAnswerTeachingStudio(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||!study)return null;
 const n=study.ticks-study.barTicks,cols=w>=18+n*44+Math.max(0,n-1)*6?n:Math.ceil(n/2);
 const activeTake=view.activeTake==='b'?'b':'a',selectedStart=view.selectedStart??null,hit=[];
 if(w>=222&&h>=539){
  hit.push(...targets(w,['a','b'],173,'take',132));
  for(let j=0;j<n;j+=cols){
   const row=Array.from({length:Math.min(n-j,cols)},(_,i)=>study.barTicks+j+i);
   hit.push(...targets(w,row,421+Math.floor(j/cols)*49,'position').map(t=>({...t,take:activeTake})));
  }
 }
 return {w,h,targets:hit,cols,activeTake,selectedStart,rail:{left:41,right:w-15,top:260,bottom:395}};
}
export function hitEchoAnswerTeachingStudio(shape,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return null;
 return shape?.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
function line(c,p,color,th=1){c.beginPath();c.moveTo(...p[0]);for(const q of p.slice(1))c.lineTo(...q);c.strokeStyle=color;c.lineWidth=th;c.stroke();}
function face(c,p,ink,edge=null){c.beginPath();c.moveTo(...p[0]);for(const q of p.slice(1))c.lineTo(...q);c.closePath();c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function rect(c,x,y,w,h,ink,border=null){if(w<=0||h<=0)return;if(ink){c.fillStyle=ink;c.fillRect(x,y,w,h);}if(border){c.strokeStyle=border;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function label(c,s,x,y,col='#fff0d7',size=12,align='left',weight=690){c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(s,x,y);}
function glow(c,x,y,r,color){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#27344000');rect(c,x-r,y-r,r*2,r*2,g);}
function world(w,x,y,z){const f=Math.min(w*.076,68)*9/(9+z);return [w*.5+x*f,199-z*23-y*f];}
const DESKS=Object.freeze([{id:'call',x:0,z:5.4,raise:.67,top:'#9b755b',edge:K},{id:'a',x:-2.75,z:1.75,raise:0,top:'#658986',edge:A},{id:'b',x:2.75,z:1.75,raise:0,top:'#866989',edge:B}]);
function backdrop(c,w,h,id){
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,id==='guide'?'#352e3b':'#283646');g.addColorStop(.47,id==='guide'?'#594d52':'#3b5261');g.addColorStop(1,'#293946');rect(c,0,0,w,h,g);
 const Q=(x,y,z)=>world(w,x,y,z),P=(vs,col,b)=>face(c,vs.map(v=>Q(...v)),col,b);
 glow(c,w/2,76,Math.min(w*.44,250),'#f1c18c50');
 for(let i=0;i<11;i++){const x=i*w/10;line(c,[[x,0],[x+(w/2-x)*.22,86]],i%2?'#776568':'#aa8d7769',i%2?2:1);}
 P([[-5.9,0,5.95],[5.9,0,5.95],[5.9,0,-.25],[-5.9,0,-.25]],id==='guide'?'#695546':'#4b626b','#a59078');
 for(let j=0;j<13;j++){const z=j*.5-.24;line(c,[Q(-5.8,0,z),Q(5.8,0,z)],j%4?'#35404b':'#ad9578',j%4?1:1.35);}
 P([[-.42,0,5.95],[.42,0,5.95],[.52,0,-.24],[-.52,0,-.24]],'#374754','#c2a484');
 for(const d of DESKS){
  const {x,z,raise:r,top,edge}=d;
  P([[x-1.68,r,z-.61],[x+1.68,r,z-.61],[x+1.68,r+.81,z-.61],[x-1.68,r+.81,z-.61]],'#3c4149',edge);
  P([[x-1.68,r+.82,z-.61],[x+1.68,r+.82,z-.61],[x+1.48,r+.82,z+.63],[x-1.48,r+.82,z+.63]],top,edge);
  P([[x-.83,r+.84,z-.30],[x+.82,r+.84,z-.30],[x+.72,r+(d.id==='call'?1.15:.94),z+.34],[x-.72,r+(d.id==='call'?1.15:.94),z+.34]],d.id==='call'?'#e3bf93':'#d8c8b0','#f8e7c4');
  line(c,[Q(x,r+.84,z-.30),Q(x,r+(d.id==='call'?1.15:.94),z+.34)],'#77694f');
 }
 rect(c,8,227,w-16,172,'#253847','#aa977e');rect(c,8,403,w-16,h-414,'#324653','#a9987d');
}
function background(c,w,h,id){
 const dpr=Math.min(1.4,Math.max(1,c.getTransform?.()?.a??1)),own=c.canvas;
 if(!own||typeof document==='undefined'||Math.ceil(w*dpr)*Math.ceil(h*dpr)>950000){backdrop(c,w,h,id);return;}
 let b=cache.get(own);
 if(b?.w!==w||b?.h!==h||b?.dpr!==dpr||b?.id!==id){
  const cv=document.createElement('canvas');cv.width=Math.ceil(w*dpr);cv.height=Math.ceil(h*dpr);
  const x=cv.getContext('2d');if(!x){backdrop(c,w,h,id);return;}
  x.scale(dpr,dpr);backdrop(x,w,h,id);b={cv,w,h,dpr,id};cache.set(own,b);
 }
 c.drawImage(b.cv,0,0,w*dpr,h*dpr,0,0,w,h);
}
function playback(study,play){
 const p=play?.plan,time=play?.elapsedMs,scope=play?.scope;
 if(!p||p.id!==study.id||p.scope!==scope||!['call','a','b'].includes(scope)||!Number.isFinite(time)||
    !Number.isFinite(p.countMs)||time<p.countMs||time>=p.durationMs)return null;
 const tick=(time-p.countMs)/study.tickMs;
 if(!Number.isFinite(tick)||tick<0||tick>=study.ticks)return null;
 const audible=play.visual!==true&&Array.isArray(p.events)?p.events.find(e=>
  (e.role==='call'||(scope!=='call'&&e.role==='answer'))&&e.startMs<=time&&time<e.endMs):null;
 return {tick,scope,speaking:audible?.role==='call'?'call':audible?.role==='answer'?scope:null};
}
function timeline(c,p,study,view,live){
 const {left,right,top,bottom}=p.rail,x=t=>left+(right-left)*t/study.ticks;
 const entry=study.entryOptions.includes(view.draft?.entry)?view.draft.entry:null;
 const [land,end]=study.landing,home=pitch(study.home);
 label(c,'共同时间尺',14,241,K,12);label(c,'收束 '+home,p.w-15,241,'#ecdbc0',10.7,'right');
 const lanes=[{id:'call',y:279,fill:'#394958',color:K,title:'提示'},{id:'a',y:327,fill:'#314d57',color:A,title:'A'},{id:'b',y:365,fill:'#49465b',color:B,title:'B'}];
 for(const lane of lanes){rect(c,10,lane.y-15,p.w-20,30,lane.fill);label(c,lane.title,14,lane.y,lane.color,10.5);}
 for(let k=0;k<=study.ticks;k++){
  const edge=k%study.barTicks===0;
  line(c,[[x(k),top],[x(k),bottom-12]],edge?'#c6ad85':'#77878b',edge?1.2:.55);
 }
 label(c,'第 1 小节',(x(0)+x(study.barTicks))*.5,254,'#e5d3bd',9.6,'center');
 label(c,'第 2 小节',(x(study.barTicks)+x(study.ticks))*.5,254,'#e5d3bd',9.6,'center');
 // This is a public range, not a transcription of the original call.
 rect(c,x(0)+2,274,x(study.barTicks)-x(0)-4,10,'#7e6e61');
 label(c,'固定提问',(x(0)+x(study.barTicks))*.5,279,'#fff0d8',9.6,'center');
 line(c,[[x(land),384],[x(land),392],[x(end),392],[x(end),384]],'#eecb98',1.2);
 if(entry!==null)line(c,[[x(entry),304],[x(entry),382]],'#f5d1a0',1.2);
 const min=Math.min(...study.pitchOptions),max=Math.max(...study.pitchOptions);
 for(const lane of lanes.slice(1)){
  const notes=Array.isArray(view.draft?.answers?.[lane.id])?view.draft.answers[lane.id]:[];
  for(const n of notes){
   if(!Number.isInteger(n.at)||!Number.isInteger(n.length)||n.length<=0||!Number.isFinite(n.midi))continue;
   const a=x(clamp(n.at,0,study.ticks)),b=x(clamp(n.at+n.length,0,study.ticks));
   if(b<=a)continue;
   const y=lane.y+6-12*clamp((n.midi-min)/(max-min||1),0,1);
   const hot=live?.speaking===lane.id&&n.at<=live.tick&&live.tick<n.at+n.length;
   rect(c,a,y-2,Math.max(1,b-a),4,hot?'#fff0c3':lane.color);
   rect(c,a,y-3,Math.min(3,b-a),6,hot?'#fff6d5':lane.color);
   if(b-a>=30)label(c,pitch(n.midi),(a+b)/2,y-8,lane.color,9.3,'center');
  }
 }
 if(live){const xx=x(view.reducedMotion?Math.floor(live.tick):live.tick);line(c,[[xx,top],[xx,bottom-12]],'#fff3ce',1.6);}
}
export function drawEchoAnswerTeachingStudio(c,p,study,view={}){
 if(!c||!p||!study||p.w<222||p.h<539)return p;
 c.save();background(c,p.w,p.h,study.id);
 const live=playback(study,view.play);
 label(c,'回声教室',12,18,K,12);label(c,study.meter+' · 同一提示',p.w-12,18,'#ecdbc5',11,'right');
 const [tx,ty]=world(p.w,0,2.14,5.39);
 if(live?.speaking==='call')glow(c,tx,ty,Math.min(p.w*.13,45),'#fbd291a6');
 rect(c,tx-36,ty-10,72,20,'#483943',K);label(c,'固定提问',tx,ty+.6,K,11,'center');
 for(const d of DESKS.slice(1)){
  if(live?.speaking===d.id){const [x,y]=world(p.w,d.x,1.1,d.z);glow(c,x,y,Math.min(p.w*.13,42),d.edge+'9c');}
 }
 for(const t of p.targets.filter(t=>t.kind==='take')){
  const yes=t.value===p.activeTake,ink=tones[t.value];
  rect(c,t.left,t.top,t.w,t.h,yes?ink:'#324653',ink);
  label(c,'答句 '+t.value.toUpperCase(),t.x,t.y-3,yes?'#28404a':ink,13,'center',780);
  if(yes)label(c,'正在编辑',t.x,t.y+12,'#344b51',9.5,'center');
 }
 timeline(c,p,study,view,live);
 label(c,'预选格位 · '+p.activeTake.toUpperCase(),14,411,'#f1dcc1',9.8);
 for(const t of p.targets.filter(t=>t.kind==='position')){
  const n=view.draft?.answers?.[p.activeTake]?.find(a=>a.at===t.value),yes=t.value===p.selectedStart;
  rect(c,t.left,t.top,t.w,t.h,yes?'#f0d3a5':'#2b4151',n?tones[p.activeTake]:'#a99b89');
  label(c,'第 '+(t.value+1)+' 格',t.x,t.y-4,yes?'#263743':'#f1dfc9',12,'center');
  if(n)label(c,pitch(n.midi)+' · '+n.length+' 格',t.x,t.y+11,yes?'#344951':tones[p.activeTake],9.5,'center');
 }
 label(c,'选位置不等于写入，也不开始试听',p.w/2,p.h-18,'#e5d8c7',10,'center');c.restore();return p;
}
