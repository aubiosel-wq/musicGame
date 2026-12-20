const desks=[{id:'observe',label:'观察台',x:-3.53,z:.85},{id:'coach',label:'练习台',x:0,z:-1.65},{id:'check',label:'复测台',x:3.53,z:.85}];
const edges={observe:['coach'],coach:['observe','check'],check:['coach']};
const roles={attack:'起',sustain:'续',silence:'空'};
const keep=(x,a)=>a.includes(x)?x:null;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function projectClassroomEvidenceLab(width,height,study,view={}){
 const w=Number(width),h=Number(height),count=study?.ticks;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<324||count!==8)return {available:false,width:w,height:h,targets:[]};
 const station=keep(view.station,Object.keys(edges))??'observe',high=view.viewpoint==='desk',yaw=high?.19:-.24,co=Math.cos(yaw),si=Math.sin(yaw),scale=Math.min(w/13.9,h/14,(h-155)/8.9);
 const draft=view.draft?.caseId===study.id?view.draft:null;
 const exercise=station==='coach'?study.exercises.find(t=>t.id===(view.exercise??draft?.exercise))??null:null;
 const allowed=Array.isArray(view.allowedStations)?edges[station].filter(id=>view.allowedStations.includes(id)):edges[station];
 function P(x,y,z){const u=x*co-z*si,d=x*si+z*co,q=clamp(1.07-.052*d-.031*y,.63,1.56);return [w*.5+u*scale/q,h*.316+(d*(high?.53:.35)-y*(high?.78:.93))*scale/q,q];}
 const stations=desks.map((p,i)=>({kind:'station',value:p.id,label:p.label,x:w*(.174+.326*i)-30,y:33,w:60,h:44,allowed:allowed.includes(p.id),anchor:P(p.x,.8,p.z)}));
 const buttons=station==='coach'?[]:Array.from({length:count},(_,i)=>({kind:'tick',value:i,label:String(i+1),x:w*(.129+.247*(i%4))-23,y:h-109+50*Math.floor(i/4),w:46,h:44,allowed:true}));
 const candidate=station==='observe'?view.evidenceTick??view.evidence:view.beatTick??view.beat;
 const selected=Number.isInteger(candidate)&&candidate>=0&&candidate<count?candidate:null;
 return {available:true,width:w,height:h,P,high,station,stations,buttons,targets:[...stations.filter(x=>x.allowed),...buttons],count,selected,exercise,destination:keep(view.destination,allowed),
  notes:station==='observe'?study.diagnostic:station==='check'?study.fresh:exercise?.notes??[],
  responses:station==='observe'?study.observed:station==='check'?draft?.responses??[]:[],
  committed:station==='observe'?draft?.evidence??null:null,slots:station==='coach'?exercise?.ticks??4:count};
}
export function hitClassroomEvidenceLab(s,x,y){
 if(!s?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=s.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,ps,fill,edge,width=1){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function line(c,ps,color,width=1,dash=[]){c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);}
function text(c,label,x,y,color='#e1edf0',font='600 11px system-ui',align='center'){c.textAlign=align;c.textBaseline='middle';c.font=font;c.fillStyle=color;c.fillText(label,x,y);}
function dot(c,p,r,color){c.beginPath();c.arc(p[0],p[1],r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function desk(c,P,x,y,z,w,h,d,colors){
 const a=P(x,y,z),b=P(x+w,y,z),e=P(x,y+h,z),f=P(x+w,y+h,z),g=P(x+w,y+h,z+d),k=P(x,y+h,z+d),j=P(x+w,y,z+d);
 poly(c,[b,j,g,f],colors[1],'#23333e');poly(c,[a,b,f,e],colors[0],'#273a49');poly(c,[e,f,g,k],colors[2],'#2c4352');
}
function plan(c,s){
 const {P,width:w,height:h}=s,bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#3b5267');bg.addColorStop(.57,'#29404f');bg.addColorStop(1,'#192e3d');c.fillStyle=bg;c.fillRect(0,0,w,h);
 poly(c,[P(-6,0,-3.95),P(6,0,-3.95),P(6,0,3.65),P(-6,0,3.65)],'#425b68','#667f8b');
 poly(c,[P(-6,0,-3.95),P(6,0,-3.95),P(6,3.2,-3.95),P(-6,3.2,-3.95)],'#3a5267','#657c89');
 for(let x=-6;x<=6;x+=1.2){line(c,[P(x,0,-3.9),P(x,0,3.6)],'#5c727f',.65);desk(c,P,x,.15,-3.88,.12,2.84,.21,['#738596','#5b7185','#93a1ab']);}
 for(let z=-3;z<=3;z++)line(c,[P(-6,.01,z),P(6,.01,z)],'#5c727f',.65);
 for(const p of desks.filter(p=>p.id!=='coach')){
  const linked=p.id===s.station||p.id===s.destination;
  line(c,[P(p.x,.05,p.z),P(p.x*.59,.05,-.15),P(0,.05,-1.65)],linked?'#b7cbd3':'#7d939e',linked?2.05:1.2,linked?[]:[3,4]);
 }
 for(const p of desks){
  desk(c,P,p.x-.81,.07,p.z-.39,1.62,.48,.88,['#657e8d','#466176','#8b9eaa']);
  desk(c,P,p.x-.9,.58,p.z-.44,1.8,.12,.99,['#739096','#4e687c','#a4b3ad']);
  desk(c,P,p.x-.49,.71,p.z-.19,.98,.31,.12,['#49687c','#3c566b','#6e8799']);
  const lamp=P(p.x,.9,p.z+.34);dot(c,lamp,s.station===p.id?3.3:1.8,s.station===p.id?'#e2d5aa':'#9db2bc');
 }
}
function board(c,s){
 const {width:w,height:h,station,slots}=s,top=h*(station==='coach'?.55:.46);
 function S(t,row,height=0){
  const f=clamp(t/slots,0,1),q=1+(row-.5)*.064+(f-.5)*(s.high?.05:-.068);
  return [w*.5+((f-.5)*w*.80+(row-.5)*5)/q,top+row*(s.high?27:31)+(f-.5)*(s.high?7:-8)-height];
 }
 const slab=(a,b,lo,hi)=>[S(a,lo),S(b,lo),S(b,hi),S(a,hi)];
 const coaching=station==='coach';
 poly(c,slab(0,slots,-.08,coaching?1.28:1.68),'#243845','#72909c',1.06);
 poly(c,slab(0,slots,.08,.70),'#314b5c','#668291',.86);
 if(!coaching)poly(c,slab(0,slots,.86,1.49),'#374955','#6a8590',.86);
 for(let t=0;t<=slots;t++){
  line(c,[S(t,.045),S(t,coaching?.74:1.53)],t===0||t===slots?'#a1b1b7':'#687f8a',.9);
  if(t<slots){
   const q=S(t+.5,coaching?1.17:1.61);text(c,String(t+1),q[0],q[1],'#cddce2','600 10px system-ui');
  }
 }
 const guide=coaching?'教材':station==='check'?'新谱':'原谱';text(c,guide,12,top-12,'#c0dcef','650 10px system-ui','left');
 if(!coaching)text(c,station==='check'?'已写':'作答',10,S(0,1.17)[1],'#d9e1dc','650 9px system-ui','left');
 if(coaching&&!s.exercise){text(c,'选择一种短练习预览',w*.5,S(0,.39)[1],'#cbdee3','650 12px system-ui');return S;}
 for(const n of s.notes??[]){
  if(!Number.isFinite(n.atTick)||!Number.isFinite(n.endTick)||n.endTick<=n.atTick)continue;
  const a=S(n.atTick,.37),b=S(n.endTick,.37),bar=[[a[0]+.7,a[1]-3.8],[b[0]-.7,b[1]-3.8],[b[0]-.7,b[1]+3.8],[a[0]+.7,a[1]+3.8]];
  poly(c,bar,'#a6d1e0','#6d9daf',.7);
  line(c,[[a[0]+1,a[1]-6],[a[0]+1,a[1]+5]],'#d8eaf0',1);
 }
 if(!coaching)for(let t=0;t<slots;t++){
  const value=s.responses?.[t],word=Object.hasOwn(roles,value)?roles[value]:'·',p=S(t+.5,1.17);
  text(c,word,p[0],p[1],'#e0ddd3','700 11px system-ui');
 }
 if(!coaching&&s.committed!==null)poly(c,slab(s.committed,s.committed+1,.015,1.54),null,'#dcd4b1',1.2);
 return S;
}
function plate(c,t,on,selected,focus){
 const {x,y,w,h}=t,locked=!t.allowed&&!on;
 poly(c,[[x,y+5],[x+5,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-5],[x+w-5,y+h],[x+5,y+h],[x,y+h-5]],on?'#506771':selected?'#536973':locked?'#324958':'#3d5666',on||focus?'#d9e5dc':selected?'#d2c69d':'#8ba3af',on||focus?2:1.04);
 text(c,t.kind==='tick'?'第'+t.label+'格':t.label,x+w/2,y+16,'#eff2ed','650 11px system-ui');
 text(c,on?'在此':selected?'已预选':locked?'未到路线':'可选',x+w/2,y+31,on?'#f3ecd5':'#d3e2e5','550 9px system-ui');
 if(focus)line(c,[[x+5,y+h-4],[x+w-5,y+h-4]],'#f1e8bc',1,[2,3]);
}
export function drawClassroomEvidenceLab(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectClassroomEvidenceLab(w,h,study,view);
 if(!s.available)return s;
 let c;try{c=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!c)return {...s,available:false,targets:[]};
 const dpr=clamp(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 c.setTransform(bw/w,0,0,bh/h,0,0);c.lineCap='round';c.lineJoin='round';plan(c,s);
 text(c,s.high?'DESK / 俯看':'CLASSROOM / 走道',12,16,'#d8e8ec','650 10px system-ui','left');
 const focus=view.focus??view.focusedTarget;
 for(const t of s.stations){
  const on=t.value===s.station,selected=t.value===s.destination,focused=focus?.kind===t.kind&&focus.value===t.value;
  line(c,[t.anchor,[t.anchor[0],t.y+t.h+11],[t.x+t.w/2,t.y+t.h]],on||selected?'#b6cdd4':'#839da6',on||selected?1.17:.75,[2,4]);
  plate(c,t,on,selected,focused);
 }
 const S=board(c,s);
 if(s.buttons.length){
  if(s.selected!==null){const t=s.buttons[s.selected];line(c,[S(s.selected+.5,1.7),[t.x+t.w/2,t.y]],'#becbd0',1,[3,3]);}
  for(const t of s.buttons)plate(c,t,false,t.value===s.selected,focus?.kind===t.kind&&focus.value===t.value);
 }
 return s;
}
