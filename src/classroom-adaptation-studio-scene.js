const benches=[{id:'source',label:'资料架',x:-3.55,z:1.02},{id:'compare',label:'对照桥',x:0,z:-1.57},{id:'label',label:'标注台',x:3.55,z:1.02}];
const edges={source:['compare'],compare:['source','label'],label:['compare']};
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const keep=(value,options)=>options.includes(value)?value:null;
const slots=['first','second','third'];
export function projectClassroomAdaptationStudio(width,height,study,view={}){
 const w=Number(width),h=Number(height),n=study?.ticks,group=study?.boundaries;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<224||h<330||!Number.isInteger(n)||n<1||n>24||!Array.isArray(group)||group.length<2||!Array.isArray(study.slots))return {available:false,width:w,height:h,targets:[]};
 const station=keep(view.station,Object.keys(edges))??'source',high=view.viewpoint==='overview';
 const theta=high?.17:-.27,co=Math.cos(theta),si=Math.sin(theta),scale=Math.min(w/13.72,h/13.6,(h-159)/8.6);
 function P(x,y,z){const u=x*co-z*si,d=x*si+z*co,q=clip(1.07-.055*d-.031*y,.62,1.56);return [w*.5+u*scale/q,h*.335+(d*(high?.53:.36)-y*(high?.77:.91))*scale/q,q];}
 const allowed=Array.isArray(view.allowedStations)?edges[station].filter(id=>view.allowedStations.includes(id)):edges[station];
 const desks=benches.map((p,i)=>({kind:'station',value:p.id,label:p.label,x:w*(.174+.326*i)-30,y:34,w:60,h:44,allowed:allowed.includes(p.id),anchor:P(p.x,.88,p.z)}));
 const currentSlot=station==='compare'?study.slots.find(x=>x.id===view.slot)??null:null;
 const choices=currentSlot?.choices.filter(x=>Number.isInteger(x)&&x>=0&&x<n)??[];
 const targets=choices.map((value,i)=>({kind:'position',value,label:String(value+1),x:w*(.5+(i-(choices.length-1)/2)*.316)-27,y:h-58,w:54,h:44,allowed:true}));
 const draft=view.draft?.caseId===study.id?view.draft:null;
 const readingOpened=Boolean(view.readingOpened??view.readOpened??view.read);
 return {available:true,width:w,height:h,n,group,high,P,station,desks,currentSlot,position:keep(view.position,choices),
  selectedStation:keep(view.destination,allowed),targets:[...desks.filter(x=>x.allowed),...targets],positionTargets:targets,
  readingOpened,reference:readingOpened?study.referenceTicks:[],positions:draft?.positions??{}};
}
export function hitClassroomAdaptationStudio(s,x,y){
 if(!s?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const t=s.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return t?{kind:t.kind,value:t.value}:null;
}
function poly(c,ps,fill,edge,width=1){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function line(c,ps,color,width=1,dash=[]){
 c.beginPath();c.moveTo(...ps[0].slice(0,2));for(const p of ps.slice(1))c.lineTo(...p.slice(0,2));c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function text(c,t,x,y,color='#f2e8df',font='600 11px system-ui',align='center'){c.textAlign=align;c.textBaseline='middle';c.font=font;c.fillStyle=color;c.fillText(t,x,y);}
function lamp(c,p,r,fill){c.beginPath();c.arc(p[0],p[1],r,0,Math.PI*2);c.fillStyle=fill;c.fill();}
function block(c,P,x,y,z,w,h,d,palette){
 const a=P(x,y,z),b=P(x+w,y,z),e=P(x,y+h,z),f=P(x+w,y+h,z),g=P(x+w,y+h,z+d),k=P(x,y+h,z+d),j=P(x+w,y,z+d);
 poly(c,[b,j,g,f],palette[1],'#303249');poly(c,[a,b,f,e],palette[0],'#32364c');poly(c,[e,f,g,k],palette[2],'#383b53');
}
function room(c,s){
 const {P,width:w,height:h}=s,g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#56516a');g.addColorStop(.50,'#35445d');g.addColorStop(1,'#222b42');c.fillStyle=g;c.fillRect(0,0,w,h);
 poly(c,[P(-6,0,-4.05),P(6,0,-4.05),P(6,0,3.9),P(-6,0,3.9)],'#50566c','#8c8398');
 poly(c,[P(-6,0,-4.05),P(6,0,-4.05),P(6,3.2,-4.05),P(-6,3.2,-4.05)],'#4b4d67','#666985');
 for(let x=-6;x<=6;x+=1.2){
  line(c,[P(x,.01,-4.05),P(x,.01,3.9)],'#6c7084',.65);
  block(c,P,x,.02,-3.88,.14,2.87,.19,['#786d8a','#665b76','#a1909e']);
 }
 for(let z=-4;z<=3;z++)line(c,[P(-6,.01,z),P(6,.01,z)],'#6c7084',.65);
 for(const p of benches.filter(p=>p.id!=='compare')){
  const active=p.id===s.station||p.id===s.selectedStation;
  line(c,[P(p.x,.052,p.z),P(p.x*.53,.052,.14),P(0,.052,-1.57)],active?'#e1c6ad':'#8f8a9d',active?2:1.1,active?[]:[3,4]);
 }
 for(const p of benches){
  const bridge=p.id==='compare',w0=bridge?2.33:1.53;
  block(c,P,p.x-w0/2,.08,p.z-.45,w0,.50,.85,['#736d87','#5a576f','#9e8290']);
  block(c,P,p.x-w0/2-.08,.59,p.z-.52,w0+.16,.13,1.01,['#867b8c','#655e76','#ad929b']);
  if(bridge)for(const x of [-.9,.9])block(c,P,x-.09,.72,p.z-.16,.18,.53,.22,['#a3828d','#78596f','#cb9d9d']);
  lamp(c,P(p.x,.83,p.z+.37),p.id===s.station?3.5:1.9,p.id===s.station?'#f3d1a5':'#a8a5b7');
 }
}
function axis(c,s){
 const {width:w,height:h,n,group}=s,top=h*.526;
 const S=(tick,row,lift=0)=>{const f=clip(tick/n,0,1),q=1+(row-.48)*.072+(f-.5)*(s.high?.045:-.065);return [w*.5+((f-.5)*w*.79+(row-.48)*5)/q,top+row*(s.high?29:33)+(f-.5)*(s.high?8:-8)-lift];};
 const slab=(start,end,lo,hi)=>[S(start,lo),S(end,lo),S(end,hi),S(start,hi)];
 poly(c,slab(0,n,-.10,1.86),'#28364a','#7e829e',1.12);
 poly(c,slab(0,n,.04,.72),'#394c60','#778ca0',.9);poly(c,slab(0,n,.86,1.55),'#4a435b','#958096',.9);
 for(let i=1;i<group.length-1;i++)poly(c,slab(group[i]-.045,group[i]+.045,-.045,1.66),'#c3b29e','#aa9ca3',.4);
 for(let t=0;t<=n;t++){
  line(c,[S(t,.07),S(t,1.57)],group.includes(t)?'#a9a5b9':'#70738a',group.includes(t)?1.15:.61);
  if(t<n&&(n<10||w>=430||t%2===0)){const p=S(t+.5,1.66);text(c,String(t+1),p[0],p[1],'#d8d1dd','600 9px system-ui');}
 }
 text(c,'参考',11,S(0,.37)[1],'#dcebf1','650 10px system-ui','left');
 text(c,'课堂',11,S(0,1.23)[1],'#f3dac3','650 10px system-ui','left');
 const ruler=group.length===3?'两小节 · 共用等长小脉冲':'一小节 · 共用等长小脉冲';
 text(c,ruler,12,top-15,'#ebcdb0','650 10px system-ui','left');
 if(!s.readingOpened){text(c,'到资料架打开本案说明',w*.5,S(0,.37)[1],'#d1dde5','640 11px system-ui');return S;}
 for(const t of s.reference){const p=S(t+.5,.38);poly(c,[[p[0]-4,p[1]-4],[p[0]+4,p[1]-4],[p[0]+4,p[1]+4],[p[0]-4,p[1]+4]],'#b6d4dd','#e0e8e9',.72);}
 for(const [i,slot] of slots.entries()){
  const t=s.positions[slot];if(!Number.isInteger(t)||t<0||t>=n)continue;
  const p=S(t+.5,1.20);lamp(c,p,6,'#e6bf96');text(c,String(i+1),p[0],p[1]+.2,'#363344','750 8px system-ui');
 }
 return S;
}
function button(c,t,on,pre,focus){
 const {x,y,w,h}=t,locked=!t.allowed&&!on;
 poly(c,[[x,y+5],[x+5,y],[x+w-5,y],[x+w,y+5],[x+w,y+h-5],[x+w-5,y+h],[x+5,y+h],[x,y+h-5]],on?'#665666':pre?'#5c5065':locked?'#3a445b':'#45526b',on||focus?'#f1d6ae':pre?'#dcc3a7':'#9c95ac',on||focus?2:1.04);
 text(c,t.kind==='position'?'第'+t.label+'格':t.label,x+w/2,y+16,'#fff0e4','650 11px system-ui');
 text(c,on?'在此':pre?'已预选':locked?'未到路线':'可选',x+w/2,y+31,on?'#ffe3bc':'#ddd7e4','550 9px system-ui');
 if(focus)line(c,[[x+5,y+h-4],[x+w-5,y+h-4]],'#f5dbb6',1,[2,3]);
}
export function drawClassroomAdaptationStudio(canvas,study,view={}){
 const w=canvas?.clientWidth??0,h=canvas?.clientHeight??0,s=projectClassroomAdaptationStudio(w,h,study,view);
 if(!s.available)return s;
 let c;try{c=canvas.getContext('2d');}catch{return {...s,available:false,targets:[]};}
 if(!c)return {...s,available:false,targets:[]};
 const dpr=clip(Number(globalThis.devicePixelRatio)||1,1,2),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 c.setTransform(bw/w,0,0,bh/h,0,0);c.lineCap='round';c.lineJoin='round';room(c,s);text(c,s.high?'OVERVIEW / 俯看':'BRIDGE / 平视',12,16,'#e0d0df','650 10px system-ui','left');
 const focus=view.focus??view.focusedTarget;
 for(const t of s.desks){
  const on=t.value===s.station,pre=t.value===s.selectedStation,focused=focus?.kind===t.kind&&focus.value===t.value;
  line(c,[t.anchor,[t.anchor[0],t.y+t.h+12],[t.x+t.w/2,t.y+t.h]],on||pre?'#d8c2ad':'#91889f',on||pre?1.17:.8,[2,3]);button(c,t,on,pre,focused);
 }
 const S=axis(c,s);
 if(s.position!==null){
  const t=s.positionTargets.find(x=>x.value===s.position);
  if(t){const p=S(t.value+.5,1.48);line(c,[p,[t.x+t.w/2,t.y]],'#c4b3bb',1,[3,4]);}
 }
 for(const t of s.positionTargets)button(c,t,false,t.value===s.position,focus?.kind===t.kind&&focus.value===t.value);
 return s;
}
