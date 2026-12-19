// Original perspective band room. All time and playback light evidence is a
// projection of the fixture's signed clock, never of a grading decision.
const q=(x,y,z)=>[x,y,z];
const lim=(x,a,b)=>Math.max(a,Math.min(x,b));
const vsub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const m=Math.hypot(...a);return a.map(v=>v/m);};
const stations=[
 {id:'drums',label:'鼓手',brief:'固定拍点',tone:'#e5a995',place:q(-3.4,1.13,5.65)},
 {id:'bass',label:'贝斯',brief:'学员两音',tone:'#9ee2dc',place:q(.21,1.56,4.05)},
 {id:'keys',label:'键盘',brief:'固定入场',tone:'#edd398',place:q(3.30,1.19,6.03)},
];
const schemes={
 guide:{turn:[-2.55,4.24,-12.3],aim:[0,1.53,5.4],warm:'#684f61',side:'#3a4f60',deck:'#4d494d',trim:'#b28f82',back:'#2b3447',sky:'#181f30',ceiling:'#635163',carpet:'#535763',on:'#ecc7a6'},
 transfer:{turn:[2.96,4.66,-12.1],aim:[0,1.49,5.32],warm:'#52485d',side:'#3e5e62',deck:'#354b50',trim:'#9d8ca9',back:'#30384f',sky:'#162c37',ceiling:'#46616b',carpet:'#575469',on:'#d2e5ec'},
};
const color=Object.freeze({count:'#d69891',beat:'#e6ad99',learner:'#9fddd8',keys:'#e8cb8e','teacher-demo':'#c1aedd','teacher-shadow':'#c1aedd'});
const stationFor=Object.freeze({beat:'drums',count:'drums',learner:'bass',keys:'keys','teacher-demo':'teacher','teacher-shadow':'teacher'});
const cache=new WeakMap();
function boxTarget(x,y,w,h){return{x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};}
function lens(t,f){
 const forward=unit(vsub(t.aim,t.turn)),side=unit(cross([0,1,0],forward)),up=unit(cross(forward,side));
 const point=a=>{const v=vsub(a,t.turn),d=dot(v,forward);return[dot(v,side)/d,-dot(v,up)/d,d];};
 const bounds=[q(-6.4,0,-.4),q(6.4,0,-.4),q(-6.4,0,10.4),q(6.4,0,10.4),q(-6.4,4.9,9.8),q(6.4,4.9,9.8)].map(point);
 const X=bounds.map(a=>a[0]),Y=bounds.map(a=>a[1]),loX=Math.min(...X),hiX=Math.max(...X),loY=Math.min(...Y),hiY=Math.max(...Y);
 const mag=Math.min((f.w-3)/(hiX-loX),(f.h-5)/(hiY-loY)),x=f.x+f.w*.5-(loX+hiX)*mag*.5,y=f.y+f.h*.54-(loY+hiY)*mag*.5;
 return a=>{const st=point(a);return[x+st[0]*mag,y+st[1]*mag,st[2]];};
}
export function projectPopBandRehearsal(w,h,study,view={}){
 const skin=schemes[study.id]??schemes.guide,frame={x:9,y:9,w:Math.max(1,w-18),h:Math.max(70,h-170)},project=lens(skin,frame);
 const points=stations.map(s=>({...s,anchor:project(s.place).slice(0,2)}));
 const targets=[];
 if(frame.w>=153&&frame.h>=65){
  const stride=frame.w/3;
  for(const [i,s] of [...points].sort((a,b)=>a.anchor[0]-b.anchor[0]).entries()){
   const x=lim(s.anchor[0],frame.x+i*stride+24,frame.x+(i+1)*stride-24);
   const y=lim(s.anchor[1]-4,frame.y+27,frame.y+frame.h-24);
   targets.push({...boxTarget(x,y,44,44),kind:'station',value:s.id,id:'world-'+s.id,place:'world',anchor:s.anchor,label:s.label,ink:s.tone});
  }
 }
 const gap=6,width=(w-18-2*gap)/3;
 if(width>=44)for(const [i,s] of stations.entries()){
  targets.push({...boxTarget(9+width/2+i*(width+gap),h-28,width,44),kind:'station',value:s.id,id:'pad-'+s.id,place:'pad',label:s.label,brief:s.brief,ink:s.tone});
 }
 const plan=view.plan;
 const learner=Number.isFinite(plan?.learnerStartMs)?plan.learnerStartMs:study.countInTicks*study.tickMs;
 const duration=Number.isFinite(plan?.durationMs)?plan.durationMs:learner+study.tickMs*study.tickCount;
 const rail={x1:49,x2:w-19,y:h-126,learner,duration,rows:{drums:h-112,bass:h-99,keys:h-86,teacher:h-73}};
 return {w,h,frame,project,points,targets,skin,rail};
}
export function hitPopBandRehearsal(p,x,y){
 return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function shape(c,p,pts,fill,edge,width=.8,closed=Boolean(fill)){
 c.beginPath();
 for(const [i,a] of pts.entries()){
  const [x,y]=p(a);if(i)c.lineTo(x,y);else c.moveTo(x,y);
 }
 if(closed)c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}
 if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function round(c,x,y,w,h,r,fill,stroke){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=.84;c.stroke();}
}
function cbox(c,p,x,y,z,w,h,d,inks){
 const X=x+w,Y=y+h,Z=z+d;
 shape(c,p,[q(x,y,z),q(x,y,Z),q(x,Y,Z),q(x,Y,z)],inks[1],inks[3]);
 shape(c,p,[q(X,y,z),q(X,y,Z),q(X,Y,Z),q(X,Y,z)],inks[1],inks[3]);
 shape(c,p,[q(x,Y,z),q(X,Y,z),q(X,Y,Z),q(x,Y,Z)],inks[2],inks[3]);
 shape(c,p,[q(x,y,z),q(X,y,z),q(X,Y,z),q(x,Y,z)],inks[0],inks[3]);
}
function light(c,x,y,r,ink){
 const alpha=ink.length===9?ink:ink+'78',g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,alpha);g.addColorStop(1,alpha.slice(0,7)+'00');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function circle(c,x,y,r,ink,edge){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=.8;c.stroke();}
}
function oval(c,x,y,xr,yr,angle,ink,edge,lineWidth=.84){
 c.beginPath();c.ellipse(x,y,xr,yr,angle,0,Math.PI*2);c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=lineWidth;c.stroke();}
}
function label(c,x,y,msg,px,ink='#f7eadf',align='center',weight=690){
 c.font=weight+' '+px+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink;c.fillText(msg,x,y);
}
const flat=a=>a;
function clip(c,p){const f=p.frame;c.beginPath();c.roundRect(f.x,f.y,f.w,f.h,7);c.clip();}
function soundPanel(c,p,x,z,w,h,skin){
 cbox(c,p,x,.46,z,w,h,.13,[skin.warm,skin.side,skin.ceiling,'#c29a8f9a']);
 for(let i=.08;i<w-.04;i+=.142){shape(c,p,[q(x+i,.56,z-.013),q(x+i,.46+h-.10,z-.013)],null,'#d2a49836',.63);}
}
function person(c,p,x,y,z,accent,wide=.53){
 const hd=p(q(x,y+1.63,z-.035));
 shape(c,p,[q(x-wide/2,y,z),q(x+wide/2,y,z),q(x+wide*.44,y+1.39,z),q(x-wide*.42,y+1.39,z)],accent,'#c7a59a70');
 circle(c,hd[0],hd[1],3.85,'#c7a18d','#706079');
}
function mic(c,p,x,z){
 shape(c,p,[q(x-.42,.08,z-.21),q(x,.08,z),q(x+.42,.08,z-.18)],null,'#c4b1b2',1.1);
 shape(c,p,[q(x,0,z),q(x,1.88,z),q(x-.47,1.99,z-.02)],null,'#d1c3c2',1.1);
 const [sx,sy]=p(q(x-.47,1.99,z-.02));oval(c,sx,sy,4,1.8,-.19,'#6c6d7d','#e9c4a4');
}
function drumkit(c,p,t){
 person(c,p,-3.44,.22,6.33,'#534758',.61);
 const [kx,ky]=p(q(-3.48,.66,5.43)),scale=Math.abs(p(q(-2.88,.66,5.43))[0]-kx),r=Math.max(8,scale);
 oval(c,kx,ky,r*1.08,r*.91,-.07,'#a37174','#edc3a7',1.1);
 oval(c,kx-1,ky,r*.86,r*.72,-.07,'#4c4757','#d9b8a8');
 circle(c,kx+2,ky-1,Math.max(2,.12*r),'#b6b1b3','#594f60');
 for(const [x,z,y] of [[-4.2,5.87,1.12],[-2.78,5.87,1.12],[-3.58,6.08,1.42]]){
  const [a,b]=p(q(x,y,z));oval(c,a,b,6,3,-.18,'#b78787','#d3ab97');
  shape(c,p,[q(x,0,z),q(x,y-.18,z)],null,'#b1a9b2',.9);
 }
 for(const [x,z,y] of [[-4.57,6.07,1.73],[-2.55,6.19,1.86],[-2.72,5.53,1.49]]){
  shape(c,p,[q(x-.28,.025,z+.19),q(x,.025,z),q(x+.31,.025,z+.12)],null,'#b6a29b',.78);
  shape(c,p,[q(x,0,z),q(x,y,z)],null,'#dcd4c9',1);
  const [a,b]=p(q(x,y,z));oval(c,a,b,Math.max(6,.78*scale),Math.max(2,.18*scale),-.13,'#d6aa85','#f3d8a3');
 }
}
function bass(c,p,t){
 const amp=['#474454','#282d42','#686173','#ba9a8f9e'];
 cbox(c,p,-1.12,.02,5.53,.98,1.07,.55,amp);
 for(let i=0;i<5;i++)shape(c,p,[q(-1.03,.21+i*.12,5.516),q(-.24,.21+i*.12,5.516)],null,'#c0aebe77',.7);
 const [ax,ay]=p(q(-.4,.88,5.51));circle(c,ax,ay,1.7,'#e39387');
 person(c,p,-.02,.01,4.61,'#496775',.66);
 const [x,y]=p(q(-.09,.83,4.41));oval(c,x,y,8.15,5.6,-.36,'#9db9a9','#e5debc');
 oval(c,x-1.5,y-1,5.2,2.6,-.37,'#5a767d','#88a6a0');
 shape(c,p,[q(.05,.91,4.414),q(1.06,1.55,4.44)],null,'#dfbe94',3.1);
 shape(c,p,[q(.05,.91,4.402),q(1.05,1.55,4.428)],null,'#6f625e',.61);
 shape(c,p,[q(.92,1.47,4.444),q(1.25,1.66,4.48)],null,'#dbaf85',2.5);
 for(const i of [0,1,2]){
  const [g,h]=p(q(1.04+i*.078,1.535+i*.05,4.421));circle(c,g,h,1.16,'#dde1d6','#616272');
 }
}
function keyboard(c,p,t){
 person(c,p,3.36,.30,6.89,'#715769',.6);
 shape(c,p,[q(2.18,.11,6.02),q(3.55,1.19,6.20),q(4.23,.11,6.03)],null,'#c0aea5',1.5);
 shape(c,p,[q(4.22,.11,6.47),q(2.47,1.16,6.35),q(2.04,.12,6.56)],null,'#a699a0',1.25);
 cbox(c,p,1.99,1.13,5.96,2.77,.19,.72,['#2e3444','#3b3d50','#5f5164','#d0b0a1']);
 for(let i=0;i<17;i++){
  const x=2.08+i*.147;
  shape(c,p,[q(x,1.329,6.00),q(x+.128,1.329,6.00),q(x+.128,1.329,6.41),q(x,1.329,6.41)],'#eadbcc','#92828e',.44);
  if(i%7!==2&&i%7!==6)shape(c,p,[q(x+.101,1.354,6.22),q(x+.155,1.354,6.22),q(x+.155,1.354,6.43),q(x+.101,1.354,6.43)],'#454254','#938797',.4);
 }
 mic(c,p,4.23,6.66);
}
function shell(c,p,study){
 const {w,h,frame:f,project:P,skin:s}=p,grad=c.createLinearGradient(0,0,w,h);
 grad.addColorStop(0,'#242736');grad.addColorStop(.57,'#343443');grad.addColorStop(1,'#202937');c.fillStyle=grad;c.fillRect(0,0,w,h);
 c.save();clip(c,p);
 const wall=c.createLinearGradient(f.x,f.y,f.x+f.w,f.y+f.h);
 wall.addColorStop(0,s.sky);wall.addColorStop(1,s.back);c.fillStyle=wall;c.fillRect(f.x,f.y,f.w,f.h);
 shape(c,P,[q(-6.37,0,9.65),q(6.37,0,9.65),q(6.37,4.79,9.65),q(-6.37,4.79,9.65)],s.back,s.trim);
 shape(c,P,[q(-6.37,0,.1),q(-6.37,0,9.65),q(-6.37,4.79,9.65),q(-6.37,4.79,.1)],s.warm,s.trim);
 shape(c,P,[q(6.37,0,.1),q(6.37,0,9.65),q(6.37,4.79,9.65),q(6.37,4.79,.1)],s.side,s.trim);
 if(study.style==='loft'){
  // The transfer takes place in a long-window rehearsal loft instead of
  // the enclosed acoustic club. These panes have no teaching inputs.
  for(const x of [-5.72,4.26])soundPanel(c,P,x,9.37,1.43,3.33,s);
  cbox(c,P,-3.65,2.72,9.26,7.40,1.68,.16,['#605361','#3d4c60','#8c7685','#b3a6b2']);
  for(let i=0;i<5;i++){
   const x=-3.48+i*1.43;
   shape(c,P,[q(x,2.85,9.237),q(x+1.35,2.85,9.237),q(x+1.35,4.25,9.237),q(x,4.25,9.237)],i%2?'#727f8c':'#586c80','#c6bcc3',.84);
   shape(c,P,[q(x+.04,3.44,9.232),q(x+1.30,3.44,9.232)],null,'#decabea8',.72);
   shape(c,P,[q(x+.17,2.88,9.224),q(x+.17,3.21,9.224),q(x+.56,3.21,9.224),q(x+.56,3.01,9.224),q(x+.85,3.01,9.224),q(x+.85,3.32,9.224),q(x+1.26,3.32,9.224),q(x+1.26,2.88,9.224)],'#434f67',null);
  }
  shape(c,P,[q(-3.62,2.72,9.20),q(3.72,2.72,9.20)],null,'#deb49f',1.35);
  for(const x of [-2.92,-.08,2.97]){const [a,b]=P(q(x,3.33,9.23));light(c,a,b,f.w*.16,'#a8dcf13c');}
 }else for(const x of [-5.72,-3.8,-1.89,.09,2.08,4.26])soundPanel(c,P,x,9.37,1.43,3.33,s);
 for(const x of [-3.9,0,3.9]){
  cbox(c,P,x-.29,4.06,8.4,.58,.26,.43,['#645064','#4b475d','#7b626f','#b99b93']);
  const [a,b]=P(q(x,4.02,8.44));light(c,a,b,f.w*.13,s.on+'2e');circle(c,a,b,2.05,s.on);
 }
 shape(c,P,[q(-6.36,0,-.2),q(6.36,0,-.2),q(6.36,0,10),q(-6.36,0,10)],s.deck,s.trim);
 for(let x=-5.9;x<6;x+=.58)shape(c,P,[q(x,.012,-.15),q(x,.012,10)],null,'#b9989464',.72);
 for(let z=.35;z<10;z+=.98)shape(c,P,[q(-6.36,.009,z),q(6.36,.009,z)],null,'#282d3c85',.7);
 for(const [x,z,W,D] of [[-4.96,5.2,2.62,1.8],[-1.45,3.9,2.66,1.84],[1.83,5.62,3.15,1.92]]){
  shape(c,P,[q(x,.026,z),q(x+W,.026,z),q(x+W,.026,z+D),q(x,.026,z+D)],s.carpet,'#be9fa6a2',1.13);
  for(let j=.2;j<D-.08;j+=.26)shape(c,P,[q(x+.07,.036,z+j),q(x+W-.07,.036,z+j)],null,'#d6bdc03b',.47);
 }
 const cable='#272b41';
 shape(c,P,[q(-1,.054,5.55),q(-1.58,.054,5.31),q(-1.31,.054,4.16),q(-.95,.054,3.88),q(.28,.054,4.55)],null,cable,1.6);
 shape(c,P,[q(4.54,.054,6.22),q(5.14,.054,5.83),q(5.39,.054,4.92),q(5.16,.054,4.39),q(5.29,.054,3.61)],null,cable,1.25);
 if(study.id==='transfer'){
  for(const [x,z] of [[-5.2,4.1],[3.9,3.60]])shape(c,P,[q(x,.035,z),q(x+.74,.035,z),q(x+.74,.035,z+.055),q(x,.035,z+.055)],'#e8ca9a','#ae85877a');
 }else{
  shape(c,P,[q(-5.73,3.33,9.33),q(-4.24,3.33,9.33),q(-4.24,3.96,9.33),q(-5.73,3.96,9.33)],'#997982','#d6b394');
 }
 keyboard(c,P,s);drumkit(c,P,s);bass(c,P,s);mic(c,P,1.26,3.7);
 c.restore();round(c,f.x,f.y,f.w,f.h,7,null,'#b29a90');
}
function plate(c,p,study){
 const a=c.canvas,d=a?.ownerDocument;
 if(!d?.createElement||a.width>2100||a.height>1300||a.width<1||a.height<1){shell(c,p,study);return;}
 const key=[a.width,a.height,p.w,p.h,study.id].join('|');let prior=cache.get(c);
 if(prior?.key!==key){
  try{
   const buffer=d.createElement('canvas');buffer.width=a.width;buffer.height=a.height;
   const ctx=buffer.getContext('2d',{alpha:false});if(!ctx){shell(c,p,study);return;}
   ctx.setTransform(buffer.width/p.w,0,0,buffer.height/p.h,0,0);
   shell(ctx,p,study);prior={key,buffer};cache.set(c,prior);
  }catch{shell(c,p,study);return;}
 }
 c.drawImage(prior.buffer,0,0,p.w,p.h);
}
function scheduled(play){
 if(!play?.plan?.events||!Number.isFinite(play.elapsedMs)||play.elapsedMs<0)return [];
 return play.plan.events.filter(e=>e.atMs<=play.elapsedMs&&play.elapsedMs<e.endMs);
}
export function drawPopBandRehearsal(c,p,study,view={}){
 plate(c,p,study);
 const {w,h,project:P,frame:f,rail:r}=p,selected=view.activeStation??view.selectedStation??'bass';
 const actors=new Set(scheduled(view.play).map(e=>stationFor[e.role]));
 c.save();clip(c,p);
 for(const s of p.points){
  if(!actors.has(s.id))continue;
  light(c,s.anchor[0],s.anchor[1],19,s.tone+'82');
  circle(c,s.anchor[0],s.anchor[1],3.0,s.tone,'#faf2e2');
 }
 if(actors.has('teacher')){
  const [x,y]=P(q(.82,2.02,3.69));light(c,x,y,17,'#c3afe8a8');circle(c,x,y,3.05,'#d7bbf0','#f2e7ef');
 }
 c.restore();
 label(c,f.x+11,f.y+14,study.id==='transfer'?'迁移排练 / 原创棚景':'引导排练 / 原创棚景',10.5,'#fff0dc','left');
 for(const t of p.targets){
  const active=t.value===selected;
  if(t.place==='world'){
   shape(c,flat,[t.anchor,[t.x,t.y]],null,active?'#f4ce9f':'#d2c2c09d',active?1.2:.72);
   circle(c,t.anchor[0],t.anchor[1],2.2,t.ink);
   circle(c,t.x,t.y,10,active?'#edcca5':'#293448ee',active?'#ffdfb7':t.ink);
   label(c,t.x,t.y,t.label.slice(0,1),10,active?'#292534':'#fcf1e5');
  }else{
   round(c,t.left,t.top,t.w,t.h,5,active?'#e6c89f':'#323e50',active?'#ffe0b8':'#a38a84');
   const ink=active?'#2d2736':'#fff0e5';
   label(c,t.x,t.y-7,t.label,11,ink);label(c,t.x,t.y+9,t.brief,9.15,ink);
  }
 }
 const span=Math.max(1,r.duration),x=m=>r.x1+(r.x2-r.x1)*lim(m,0,span)/span,bound=x(r.learner);
 label(c,13,r.y-18,'排练时轨 / '+study.meter,10.2,'#f2cfab','left');
 label(c,r.x1,r.y-7,'预备',8.8,'#dfc6c8','left');label(c,bound+3,r.y-7,'学员段',8.8,'#f0dec9','left');
 for(const [id,short] of [['drums','鼓手'],['bass','贝斯'],['keys','键盘'],['teacher','教师']]){
  const y=r.rows[id];label(c,r.x1-8,y,short,9.25,id==='bass'?'#c5e7e3':'#e1d3dc','right');
  shape(c,flat,[[r.x1,y],[r.x2,y]],null,'#9891a27c',.72);
 }
 const wholeTicks=Math.round(span/study.tickMs);
 const beat=Number.isInteger(study.pulseTicks)&&study.pulseTicks>0?study.pulseTicks:2;
 for(let t=0;t<=wholeTicks;t++){
  const px=x(t*study.tickMs),major=t%Math.max(1,beat)===0;
  shape(c,flat,[[px,r.y],[px,r.rows.teacher+4]],null,major?'#a19aa04e':'#88849548',major ? .72 : .46);
 }
 shape(c,flat,[[bound,r.y-1],[bound,r.rows.teacher+4]],null,'#ffd6a3',1);
 const plan=view.plan,heard=view.play?.plan?.events?new Set(view.play.plan.events.map(e=>e.id)):null;
 for(const event of plan?.events??[]){
  const pos=r.rows[stationFor[event.role]];
  if(pos===undefined||!Number.isFinite(event.atMs)||!Number.isFinite(event.endMs))continue;
  const head=x(event.atMs),tail=x(event.endMs),ink=color[event.role]??'#cecad0';
  c.save();
  if(heard&&!heard.has(event.id))c.globalAlpha=.30;
  round(c,head,pos-2.25,Math.max(2.15,tail-head),4.5,1.25,ink,null);
  if(event.role==='teacher-demo'||event.role==='teacher-shadow')shape(c,flat,[[head,pos-3],[head,pos+3]],null,'#f0ddf5',.78);
  c.restore();
 }
 if(view.play?.plan&&Number.isFinite(view.play.elapsedMs)&&view.play.elapsedMs>=0){
  const n=view.reducedMotion?Math.floor(view.play.elapsedMs/study.tickMs)*study.tickMs:view.play.elapsedMs,playX=x(n);
  shape(c,flat,[[playX,r.y-1],[playX,r.rows.teacher+4]],null,'#fff5d4',1.28);
 }
}
