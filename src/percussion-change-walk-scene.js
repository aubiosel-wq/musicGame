// Stage geometry is a view of the real authored route, never a score/solution.
const PAD={west:{label:'西侧台',edge:'#acc9e3',seat:'#496075'},east:{label:'东侧台',edge:'#c0deca',seat:'#475e5e'}};
const AMBER='#ffdfaa',INK='#ffeed9';
const C=(n,a,b)=>Math.max(a,Math.min(b,n));
const valid=q=>!!q&&Number.isFinite(q.x)&&Number.isFinite(q.z);
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
const r=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
function lens(w,h,floor){
 const eye=[2.35,5.65,7.85],f=unit(sub([0,.14,.49],eye)),u=unit(X(f,[0,1,0])),v=X(u,f);
 function raw(x,y,z){const q=sub([x,y,z],eye),d=dot(f,q);return [dot(u,q)/d,-dot(v,q)/d,d];}
 const b=[];
 for(const x of [floor.minX,floor.maxX])for(const z of [floor.minZ,floor.maxZ])for(const y of [0,1.52])b.push(raw(x,y,z));
 const xx=b.map(x=>x[0]),yy=b.map(x=>x[1]),left=Math.min(...xx),right=Math.max(...xx),top=Math.min(...yy),bottom=Math.max(...yy);
 const scale=Math.min((w-29)/(right-left),Math.max(100,h-204)/(bottom-top),930);
 const ax=(w-scale*(left+right))/2,ay=(h-97-scale*(top+bottom))/2;
 return {eye,point:(x,y,z)=>{const [a,b,d]=raw(x,y,z);return {x:ax+scale*a,y:ay+scale*b,d};}};
}
function line(c,a,ink,w=1,dash=[]){
 if(a.length<2)return;
 c.setLineDash(dash);c.beginPath();a.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));
 c.strokeStyle=ink;c.lineWidth=w;c.stroke();if(dash.length)c.setLineDash([]);
}
function surface(c,a,fill,edge){
 c.beginPath();a.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=fill;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function rect(c,x,y,w,h,fill,edge){
 c.beginPath();c.roundRect(x,y,w,h,6);c.fillStyle=fill;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function oval(c,q,rx,ry,fill,edge){
 if(rx<=0||ry<=0)return;
 c.beginPath();c.ellipse(q.x,q.y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();
 if(edge){c.lineWidth=1;c.strokeStyle=edge;c.stroke();}
}
function text(c,s,x,y,ink=INK,size=12,max=undefined,align='center',bold=680){
 c.fillStyle=ink;c.font=bold+' '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;
 if(max===undefined)c.fillText(s,x,y);else c.fillText(s,x,y,max);
}
function halo(c,q,rx,color){
 const g=c.createRadialGradient(q.x,q.y,1,q.x,q.y,rx);g.addColorStop(0,color);g.addColorStop(1,'#ffffff00');
 c.fillStyle=g;c.fillRect(q.x-rx,q.y-rx,2*rx,2*rx);
}
function painter(c,P,box,palette){
 const {minX:a,maxX:b,minZ:d,maxZ:e}=box,y=box.height;
 const A=(x,v,z)=>P(x,v,z);
 const planes=[
  [[A(b,0,e),A(b,0,d),A(b,y,d),A(b,y,e)],palette[1]],
  [[A(a,0,e),A(b,0,e),A(b,y,e),A(a,y,e)],palette[2]],
  [[A(a,y,d),A(b,y,d),A(b,y,e),A(a,y,e)],palette[0]],
 ];
 for(const n of planes.sort((x,z)=>z[0].reduce((a,q)=>a+q.d,0)-x[0].reduce((a,q)=>a+q.d,0)))surface(c,...n,'#9d8570');
}
export function projectPercussionChangeWalk(w,h,study,view={}){
 const st=study?.stage;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<218||h<430||!st?.floor||!st.rack||!valid(st.nodes?.home))return null;
 const {point:P,eye}=lens(w,h,st.floor),targets=[];
 const list=['west','east'].map(id=>({id,q:st.routes?.[id]?.path?.at(-1)})).filter(x=>valid(x.q));
 const padWidth=Math.min(100,Math.max(64,(w-64)/3)),padHeight=44;
 for(const {id,q} of list){
  const base=P(q.x,.08,q.z),a=P(q.x,.92,q.z);
  const x=C(a.x,padWidth/2+8,w-padWidth/2-8),y=C(a.y-27,58,h-165);
  targets.push({kind:'pad',value:id,x,y,w:padWidth,h:padHeight,anchor:base,left:x-padWidth/2,
   right:x+padWidth/2,top:y-padHeight/2,bottom:y+padHeight/2});
 }
 if(targets.length!==2)return null;
 if(targets[0].right+5>targets[1].left){
  // At narrow views retain distinct operable badges with explicit world leaders.
  for(const [i,t] of targets.entries()){
   const x=w*(i?.74:.26);Object.assign(t,{x,left:x-padWidth/2,right:x+padWidth/2});
  }
 }
 const mounted=Object.hasOwn(PAD,view.draft?.pad)?view.draft.pad:null;
 const run=view.play,live=['score','sources','draft'].includes(run?.scope)&&Number.isFinite(run.elapsedMs)&&
  run.elapsedMs>=0&&run.elapsedMs<study.durationMs;
 const test=live&&run.scope==='draft'?run.pose:null;
 let pose=st.nodes.home;
 if(valid(test)&&test.pad===mounted){
  const route=st.routes[mounted],shape=route?.segments?.[test.segment];
  if((test.phase==='home'||test.phase==='blocked')&&r(test,st.nodes.home)<1e-6)pose=test;
  else if((test.phase==='setup'||test.phase==='ready')&&route&&r(test,route.path.at(-1))<1e-6)pose=test;
  else if(test.phase==='walking'&&shape&&Math.abs(r(shape.from,test)+r(test,shape.to)-r(shape.from,shape.to))<1e-7)pose=test;
 }
 return {w,h,P,eye,st,targets,pose,mounted,live,stageBottom:h-133};
}
export function hitPercussionChangeWalk(p,x,y){
 if(!p||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>t.left<=x&&x<t.right&&t.top<=y&&y<t.bottom)??null;
}
function shell(c,p){
 const {P,w,h,st}=p,{minX:l,maxX:r,minZ:b,maxZ:f}=st.floor;
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#312d3d');sky.addColorStop(.59,'#505d64');sky.addColorStop(1,'#273842');
 c.fillStyle=sky;c.fillRect(0,0,w,h);
 const shell=(v,fill,edge)=>surface(c,v.map(x=>P(...x)),fill,edge);
 shell([[l,0,b],[r,0,b],[r,1.46,b],[l,1.46,b]],'#544a55','#947f76');
 for(let x=l+.11;x<r-.07;x+=.28)line(c,[P(x,.16,b+.01),P(x,1.40,b+.01)],'#baa38155');
 line(c,[P(l,.21,b+.02),P(r,.21,b+.02)],'#c9a483',1.45);
 shell([[l,0,b],[r,0,b],[r,0,f],[l,0,f]],'#626561','#baa587');
 shell([[l,0,f],[r,0,f],[r,-.12,f],[l,-.12,f]],'#3d444a','#9d8974');
 for(let x=l+.19;x<r;x+=.51)line(c,[P(x,.005,b),P(x,.005,f)],'#ded4ad35',.85);
 for(let z=b+.17;z<f;z+=.38)line(c,[P(l,.005,z),P(r,.005,z)],'#d5c6aa32',.85);
 for(const x of [-2.34,2.34]){
  const q=P(x,1.25,b+.03);halo(c,q,Math.min(60,w*.185),'#edcb9a54');oval(c,q,7,3.3,'#efd7a9','#fae6bf');
 }
}
function floorPlan(c,p,view){
 const {P,st,live,mounted}=p;
 c.save();c.lineCap='round';c.lineJoin='round';
 for(const [id,route] of Object.entries(st.routes)){
  const current=live&&view.play.scope==='draft'&&id===mounted&&['walking','setup','ready'].includes(p.pose.phase);
  const v=route.path.map(q=>P(q.x,.020,q.z));
  line(c,v,'#35404a',6);
  line(c,v,current?'#f3ddaa':'#b6baaa',current?2.2:1.22,current?[]:[3,5]);
  for(const q of route.path.slice(1,-1)){
   const u=P(q.x,.021,q.z);oval(c,u,4.2,2.9,'#b4b1a6','#463c46');
  }
 }
 const q=st.nodes.home,base=P(q.x,.025,q.z);
 oval(c,base,17,6,'#4d565d','#e4c391');
 for(const t of p.targets){
  const a=st.routes[t.value].path.at(-1),u=P(a.x,.024,a.z);
  oval(c,u,18.5,7,mounted===t.value?'#b5a28a':PAD[t.value].seat,PAD[t.value].edge);
 }
 c.restore();
}
function rack(c,p,o){
 const {P}=p;
 const g={...o,height:.91};
 painter(c,P,g,['#828384','#535c67','#68737b']);
 for(const x of [o.minX+.18,o.maxX-.17]){
  line(c,[P(x,.05,o.maxZ+.008),P(x,.82,o.maxZ+.008)],'#bcb19e',1.55);
  line(c,[P(x,.75,o.minZ),P(x,.75,o.maxZ)],'#d6c3a0',1.1);
 }
 const w=P((o.minX+o.maxX)/2,.43,o.maxZ+.01);
 text(c,'器架',w.x,w.y,'#fff0d8',10.9,40);
}
function cymbal(c,p,q,strong){
 const {P}=p,Z=q.z-.08,at=P(q.x,1.01,Z),end=P(q.x,.045,Z),a=P(q.x-.36,1.02,Z),b=P(q.x+.36,1.02,Z);
 if(strong)halo(c,at,Math.min(62,p.w*.185),'#ffd77a62');
 line(c,[end,at],'#392f3e',3.5);line(c,[end,at],'#c3b29f',2);
 for(const [dx,dz] of [[-.19,.11],[.18,.09],[.035,-.13]])line(c,[P(q.x,.31,Z),P(q.x+dx,.033,Z+dz)],'#b6a394',1.25);
 const width=Math.abs(b.x-a.x)/2;
 oval(c,at,width,Math.max(4,width*.27),strong?'#efd28b':'#ac8b5e','#f2d29a');
 oval(c,{x:at.x,y:at.y-.9},Math.max(1,width*.19),Math.max(1,width*.12),'#ebc789','#9d784d');
}
function snare(c,p,q,active){
 const {P}=p,a=P(q.x-.26,.71,q.z),b=P(q.x+.26,.71,q.z),u=P(q.x,.71,q.z),under=P(q.x,.47,q.z);
 const k=Math.max(6,Math.abs(b.x-a.x)*.5);
 if(active)halo(c,u,Math.min(48,p.w*.16),'#c5f1e25c');
 for(const [dx,dz] of [[-.19,.09],[.19,.12],[.04,-.13]])line(c,[under,P(q.x+dx,.03,q.z+dz)],'#d6bda4',1.55);
 const body=[{x:u.x-k,y:u.y}, {x:u.x+k,y:u.y}, {x:under.x+k*.91,y:under.y},{x:under.x-k*.91,y:under.y}];
 surface(c,body,'#b38d7c','#eed4b1');
 oval(c,u,k,k*.24,active?'#def0dc':'#e4d9c0','#9b7467');
 for(let i=-2;i<=2;i++){const x=u.x+i*k*.35;line(c,[{x,y:u.y+k*.14},{x:x+.5,y:under.y-.8}],'#f6d7aa',.9);}
}
function walker(c,p,view,strong){
 const {P,pose:q}=p,g=P(q.x,.015,q.z),hip=P(q.x,.43,q.z),head=P(q.x,.87,q.z),
  l=P(q.x-.115,.65,q.z),rr=P(q.x+.115,.65,q.z),a=P(q.x-.074,.06,q.z),b=P(q.x+.075,.06,q.z);
 oval(c,g,10,3.5,'#302939a0');
 line(c,[hip,a],'#23323b',2.75);line(c,[hip,b],'#23323b',2.75);
 surface(c,[l,rr,{x:hip.x+5,y:hip.y},{x:hip.x-5,y:hip.y}],strong?'#d5986e':'#999dae','#292f3f');
 oval(c,head,4.5,4.6,'#edd0ae','#6a554f');
 if(strong){const at=P(q.x+.1,.52,q.z);oval(c,at,3.8,3.0,'#ed976d','#583e43');}
}
const PHASE={home:'初始位置',blocked:'仍在原地，未能出发',walking:'正在沿所写路线换位',setup:'到台，正在布置',ready:'布置完成，在该台待入'};
function timeStrip(c,p,study,view){
 const {w,h,live}=p,a=67,b=w-11,y0=h-105,y1=h-83;
 const tick=t=>a+(b-a)*C(t,0,study.ticks)/study.ticks;
 c.save();
 rect(c,8,h-133,w-16,123,'#293745','#c0a58f');
 const run=live?view.play:null;
 const word=run?(run.scope==='draft'?(PHASE[p.pose.phase]??'初始位置'):run.scope==='sources'?'来源对照，不换位':'固定原段，不换位'):'尚未呈现 · 乐段时尺';
 text(c,word,15,h-120,'#f2d4a9',11.5,w-30,'left',750);
 for(const [label,y,col] of [['手部',y0,run?.handBusy?'#ff946e':'#dba488'],['钹声',y1,run?.cymbalRinging?'#ffe28a':'#caa976']]){
  text(c,label,21,y,col,11.2,42,'left');
  line(c,[{x:a,y},{x:b,y}],'#81909c',1);
 }
 const span=(s,e,y,col)=>{
  const x=tick(s),z=tick(e);if(z>x){c.fillStyle=col;c.fillRect(x,y-4,z-x,8);}
 };
 span(study.hand.atTick,study.hand.endTick,y0,run?.handBusy?'#e8906d':'#a67164');
 for(const e of study.cymbalEvents)span(e.atTick,e.endTick,y1,run?.cymbalRinging?'#f0c975':'#a88962');
 for(let step=0;step<=study.ticks;step+=study.barTicks){
  const x=tick(step);line(c,[{x,y:y0-9},{x,y:y1+9}],'#a7a8a083',.8);
 }
 const at=tick(study.reentry.atTick);
 line(c,[{x:at,y:y0-10},{x:at,y:y1+13}],run?.reentryActive?'#bfece0':'#a6c7c7',1.45,[2,3]);
 text(c,'小军鼓谱点',b,h-65,run?.reentryActive?'#c9f4e4':'#bdc9cc',10.2,80,'right');
 if(run){
  const x=tick(run.elapsedMs/study.tickMs);
  line(c,[{x,y:y0-11},{x,y:y1+12}],'#fff0d1',1.5);
 }
 const voice=run?.visual,isolated=run?.scope==='sources';
 const labels=[
  [isolated?'手 · 此路不呈现':run?.handBusy?'手 · 占用中':'手 · 未占用',run?.handBusy?'#ffc09f':INK],
  [isolated?'钹 · 此路不呈现':run?.cymbalRinging?(voice?'钹 · 合成时段':'钹 · 仍在响'):'钹 · 未响',run?.cymbalRinging?'#ffe29e':INK],
  [run?.cueActive?(voice?'提示 · 时段':'提示 · 当前响'):'提示 · 未响',run?.cueActive?'#d8e6eb':INK],
  [isolated?'军鼓 · 此路不呈现':run?.reentryActive?(voice?'军鼓 · 时段':'军鼓 · 当前响'):'军鼓 · 未响',run?.reentryActive?'#bcdfce':INK],
 ];
 if(run){
  for(const [i,[label,col]] of labels.entries()){
   const x=14+(i%2)*(w-29)*.50,y=h-44+Math.floor(i/2)*20,tw=(w-32)/2;
   rect(c,x,y-8,tw,17,'#394756','#685c64');text(c,label,x+tw/2,y+.8,col,10.8,tw-6);
  }
 }else{
  text(c,'手部占用和钹声余振分开记',15,h-40,'#e7e0d2',11,w-30,'left');
  text(c,'谱点是固定入口；到位由写入路线和时刻决定。',15,h-21,'#ddd6cc',10.2,w-26,'left');
 }
 c.restore();
}
function doorwayBadges(c,p,view){
 for(const t of p.targets){
  const col=PAD[t.value],on=view.pad===t.value,has=p.mounted===t.value;
  const a=t.anchor,b={x:t.x,y:t.bottom};
  line(c,[a,b],'#28323d',3);line(c,[a,b],col.edge,1.3);
  rect(c,t.left,t.top+3,t.w,t.h-1,'#162631');
  rect(c,t.left,t.top,t.w,t.h-1,on?'#f4d4a5':col.seat,col.edge);
  text(c,col.label,t.x,t.y-6,on?'#312831':INK,13,t.w-7);
  text(c,has?'当前已装鼓':on?'预选 · 未写':'选这个台位',t.x,t.y+9,on?'#423736':col.edge,10.3,t.w-8);
 }
}
export function drawPercussionChangeWalk(c,p,study,view={}){
 if(!p)return;
 c.save();shell(c,p);floorPlan(c,p,view);
 const {st,P}=p,live=p.live?view.play:null,base=st.nodes.home;
 const paint=[
  [P((st.rack.minX+st.rack.maxX)/2,0,(st.rack.minZ+st.rack.maxZ)/2).d,()=>rack(c,p,st.rack)],
  [P(base.x,0,base.z-.08).d,()=>cymbal(c,p,base,!!live?.cymbalRinging)],
  [P(p.pose.x,0,p.pose.z+.018).d,()=>walker(c,p,view,!!live?.handBusy)],
 ];
 if(p.mounted){
  const q=st.routes[p.mounted].path.at(-1);
  paint.push([P(q.x,0,q.z-.04).d,()=>snare(c,p,q,live?.scope==='draft'&&!!live.reentryActive)]);
 }
 for(const item of paint.sort((a,b)=>b[0]-a[0]))item[1]();
 text(c,'换器台 · 定点透视',p.w/2,19,AMBER,13,p.w-26);
 doorwayBadges(c,p,view);timeStrip(c,p,study,view);c.restore();
}
