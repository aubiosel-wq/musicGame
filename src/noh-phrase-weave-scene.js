// Two deliberately identical teaching booths. Public control state and user-written marks only.
// Neither the audio plans, their true timing, nor the grade belongs in this projection.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const takes=['A','B'];
const markerNames={moved:'移动',held:'保持'};
const colors={paper:'#f3e8d9',gold:'#f2cb98',quiet:'#d1c0af',moved:'#ffda9f',held:'#cbece0'};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const unit=a=>{const m=Math.hypot(...a);return a.map(v=>v/m);};
const clock=t=>Number(t).toFixed(2);
const pick=(kind,x,y,width,height,rest)=>({kind,x,y,width,height,left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2,...rest});
function normalize(view){
 const seconds=Number.isFinite(view?.seconds)&&view.seconds>.1&&view.seconds<30?view.seconds:0;
 const take=view?.take==='B'?'B':'A',phase=view?.phase==='probe'?'probe':'before',activeMarker=view?.activeMarker==='held'?'held':'moved';
 const markers={};
 for(const k of ['moved','held']){
  const m=view?.markers?.[k];
  if(takes.includes(m?.take)&&Number.isFinite(m.observedAt)&&m.observedAt>=0&&m.observedAt<=seconds&&seconds){
   markers[k]={take:m.take,observedAt:m.observedAt,token:Number.isInteger(m.token)&&m.token>=1&&m.token<=7?m.token:null};
  }
 }
 return {seconds,take,phase,activeMarker,markers};
}
export function projectNohControls(w,h,view){
 const state=normalize(view),seconds=state.seconds,axis={left:w*.128,right:w*.919};
 const half=w*.246,cw=Math.min(124,Math.max(68,w*.29)),bw=Math.min(116,Math.max(50,w*.235));
 const controls=[
  pick('take',w*.254,h*.131,bw,44,{take:'A'}),
  pick('take',w*.746,h*.131,bw,44,{take:'B'}),
  pick('phase',w/2-half*.681,h*.565,cw,44,{phase:'before'}),
  pick('phase',w/2+half*.681,h*.565,cw,44,{phase:'probe'}),
 ];
 const secondX=t=>axis.left+clamp(t/Math.max(.1,seconds),0,1)*(axis.right-axis.left);
 const secondsAt=x=>clamp(Math.round(clamp((x-axis.left)/(axis.right-axis.left),0,1)*seconds*20)/20,0,seconds);
 const rails=seconds?takes.map((take,i)=>pick('time',(axis.left+axis.right)/2,h*(.744+i*.110),axis.right-axis.left,44,{take})):[];
 const marks=Object.entries(state.markers).map(([kind,m])=>({kind,take:m.take,token:m.token,seconds:m.observedAt,
  x:secondX(m.observedAt),y:rails.find(t=>t.take===m.take)?.y??0}));
 return {state,controls,rails,marks,axis,secondX,secondsAt};
}
function line(c,points,stroke,width=1,fill=null){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function round(c,x,y,w,h,r,fill,stroke=null,width=1){
 const R=Math.min(w/2,h/2,r);
 c.beginPath();c.moveTo(x+R,y);c.arcTo(x+w,y,x+w,y+h,R);c.arcTo(x+w,y+h,x,y+h,R);c.arcTo(x,y+h,x,y,R);c.arcTo(x,y,x+w,y,R);c.closePath();
 c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,s,x,y,color,size=12,weight=730,align='center',max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function disk(c,x,y,r,fill,stroke=null){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function grad(c,x,y,x2,y2,stops){
 const p=c.createLinearGradient(x,y,x2,y2);for(const [i,v] of stops)p.addColorStop(i,v);return p;
}
function projector(center,y,span,h){
 // Each booth has the identical local eye, lens, vanishing point, and scenic materials.
 const eye=[.40,2.37,-5.15],towards=[0,.48,1.57],fwd=unit(sub(towards,eye)),rt=unit(cross([0,1,0],fwd)),up=unit(cross(fwd,rt));
 const lens=Math.min(span*1.02,h*.405);
 return world=>{
  const p=sub(world,eye),z=Math.max(.42,dot(p,fwd));
  return [center+lens*dot(p,rt)/z,y-lens*dot(p,up)/z,z];
 };
}
const V=(x,y,z)=>[x,y,z];
const poly=(c,q,a,fill,edge=null,n=.8)=>line(c,a.map(q),edge,n,fill);
function box(c,q,x,y,z,w,h,d,[front,side,top,edge]){
 const x2=x+w,y2=y+h,z2=z+d;
 poly(c,q,[V(x,y,z),V(x2,y,z),V(x2,y2,z),V(x,y2,z)],front,edge,.64);
 poly(c,q,[V(x2,y,z),V(x2,y,z2),V(x2,y2,z2),V(x2,y2,z)],side,edge,.64);
 poly(c,q,[V(x,y2,z),V(x2,y2,z),V(x2,y2,z2),V(x,y2,z2)],top,edge,.64);
}
function background(c,w,h){
 c.fillStyle=grad(c,0,0,0,h,[[0,'#332d35'],[.39,'#535052'],[.68,'#2c3e49'],[1,'#283640']]);c.fillRect(0,0,w,h);
 const light=c.createLinearGradient(0,0,0,h*.64);
 light.addColorStop(0,'#bc94652b');light.addColorStop(.68,'#d5a87745');light.addColorStop(1,'#c99a6300');
 c.fillStyle=light;c.fillRect(0,0,w,h*.643);
 for(let i=0;i<20;i++){const x=w*(.02+i*.96/19);line(c,[[x,h*.015],[x,h*.44]],'#dbb5941e',.79);}
}
const timber=['#806357','#554448','#a27a61','#ac8f77'];
const thinTimber=['#69554d','#4c4245','#a18166','#9b826e'];
function booth(c,w,h,center,selected){
 const width=w*.444,top=h*.175,bottom=h*.442,left=center-width/2;
 round(c,left+2,top+3,width,bottom-top+1,6,'#211f2b89','#8d786d');
 round(c,left,top,width,bottom-top,5,grad(c,0,top,0,bottom,[[0,'#5a5153'],[1,'#464349']]),selected?'#f1ce9a':'#a28c7c',selected?1.45:.89);
 c.save();c.beginPath();c.rect(left+1,top+1,width-2,bottom-top-2);c.clip();
 const q=projector(center,h*.309,width,h),wall=4.8;
 poly(c,q,[V(-4.6,0,wall),V(4.6,0,wall),V(4.6,3.0,wall),V(-4.6,3.0,wall)],'#a4886e','#c1a58a');
 for(let i=0;i<9;i++){
  const x=-4.5+i,colors=['#b39a7e','#bd9e82','#ba9c80'];
  poly(c,q,[V(x,.29,wall-.04),V(x+.86,.29,wall-.04),V(x+.86,2.43,wall-.04),V(x,2.43,wall-.04)],colors[i%3],'#88756a',.68);
 }
 poly(c,q,[V(-4.6,1.27,wall-.15),V(4.6,1.27,wall-.15)],null,'#7c655b',1.21);
 poly(c,q,[V(-4.6,2.44,wall-.15),V(4.6,2.44,wall-.15)],null,'#dfbda2a3',.92);
 for(let i=0;i<11;i++){
  const x=-4.4+.8*i;
  poly(c,q,[V(x,0,-2.1),V(x+.799,0,-2.1),V(x+.799,0,wall),V(x,0,wall)],['#876757','#795e52','#806757','#7d6255'][i%4],'#4e483e',.73);
  const z=-1.4+i%4*.81;poly(c,q,[V(x,0,z),V(x+.799,0,z)],null,'#bb9b814f',.64);
 }
 box(c,q,-3.91,.03,1.20,7.82,.18,2.13,timber);
 box(c,q,-3.88,.06,.82,7.76,.09,.41,thinTimber);
 for(const x of [-3.48,3.38]){
  box(c,q,x,0,1.46,.16,2.52,.22,timber);
  box(c,q,x-.09,0,1.32,.32,.12,.47,thinTimber);
 }
 box(c,q,-4.34,2.38,1.46,8.65,.18,.27,timber);
 // Identical empty reading stands, no performer, instrument profile, or event coordinates.
 box(c,q,-1.91,.23,2.02,.79,.09,.92,['#684d45','#4b3e42','#9b7b65','#9c836e']);
 box(c,q,-1.55,.32,2.40,.08,.68,.08,thinTimber);
 box(c,q,-1.78,.95,2.27,.55,.12,.41,timber);
 box(c,q,1.13,.23,2.02,.79,.09,.92,['#684d45','#4b3e42','#9b7b65','#9c836e']);
 box(c,q,1.47,.32,2.40,.08,.68,.08,thinTimber);
 box(c,q,1.28,.95,2.27,.55,.12,.41,timber);
 const light=grad(c,0,top,0,bottom,[[0,'#dfbd903f'],[.53,'#e6ae7610'],[1,'#2b25353f']]);
 c.fillStyle=light;c.fillRect(left,top,width,bottom-top);
 c.restore();
}
function controls(c,g,w,h){
 const {state:s}=g;
 booth(c,w,h,w*.254,s.take==='A');booth(c,w,h,w*.746,s.take==='B');
 // Tangible common actuator: the two calibration sliders move equally and carry no actual cue data.
 const probe=s.phase==='probe',dx=Math.min(13,w*.035),y=h*.480,xL=w*.254,xR=w*.746;
 line(c,[[w*.105,y],[w*.895,y]],'#36313b',6);
 line(c,[[w*.105,y-1],[w*.895,y-1]],'#d2ac80',2);
 for(const x of [xL,xR]){
  const next=x+(probe?dx:0);
  line(c,[[x,h*.442],[x,y]],'#bc9a81',1.45);
  round(c,next-8,y-6,16,12,3,probe?'#e5ba86':'#b89577','#4f4444',.9);
 }
 const mx=w*.5,my=y-3.6;
 disk(c,mx,my,9.4,'#56494a','#b99d80');
 line(c,[[mx,my],[mx+(probe?12:-9),my-13]],'#dda974',2.75);
 disk(c,mx+(probe?12:-9),my-13,2.85,'#f2c693','#755b54');
 for(const b of g.controls){
  const isTake=b.kind==='take',active=isTake?b.take===s.take:b.phase===s.phase;
  const bw=b.width-3,yy=b.y-13;
  round(c,b.x-bw/2+2,yy+3,bw,26,5,'#252431','#8b746a');
  round(c,b.x-bw/2,yy,bw,26,5,active?'#ead0a4':'#475661',active?'#fff0ce':'#b6a695',active?1.6:.93);
  const title=isTake?b.take+' 案':b.phase==='before'?'原态':'局部挪拍';
  text(c,title,b.x,b.y,active?'#2c2932':colors.paper,w<410?10.8:13.3,760);
 }
 text(c,probe?'同一局部探针已作用于两案':'两案仍在同一原态',w*.5,h*.628,colors.quiet,w<410?10.2:12.4,710,'center',w*.94);
}
function track(c,g,w,h){
 const {state:s,rails,marks,axis,secondX}=g,top=h*.663;
 c.fillStyle=grad(c,0,top,0,h,[[0,'#2b414c'],[1,'#2f3743']]);c.fillRect(0,top,w,h-top);
 line(c,[[0,top],[w,top]],'#c6a27e',1.3);
 if(!s.seconds){text(c,'等待装入绝对秒尺',w*.5,h*.80,colors.paper,12);return;}
 const markers=Object.keys(s.markers);
 for(const r of rails){
  const x1=r.left,x2=r.right,y=r.y;
  line(c,[[x1,y+4],[x2,y+4],[x2,y+8],[x1,y+9]],'#1c2934',.92,'#25313c');
  line(c,[[x1,y],[x2,y],[x2+4,y+4],[x1,y+4]],'#a69985',.8,'#756350');
  line(c,[[x1,y],[x2,y]],'#e0c4a1',1.45);
  round(c,x1-22,y-8,16,18,3,'#334651','#a99e91',.73);
  text(c,r.take,x1-14,y+.5,'#ebdcc8',10.3,800);
  for(let i=0;i<=s.seconds*2;i++){
   const t=i/2,x=secondX(t),whole=i%2===0;
   line(c,[[x,y-3],[x,y+(whole?8:4)]],whole?'#d5c3a7':'#b0b5ac',whole?1.05:.66);
   if(whole&&r.take==='A'&&i%4===0&&x2-x>27)text(c,String(t),x,y-10,colors.quiet,w<410?8.2:9.6,690);
  }
  if(r.take==='A')text(c,clock(s.seconds)+' s',x2,y-11,colors.quiet,w<410?8.9:10.3,720,'right');
 }
 for(const mark of marks){
  const {x,y,kind,seconds}=mark,move=kind==='moved',sy=mark.take==='A'?-1:1,color=colors[kind],brim=y+sy*12;
  line(c,[[x,y-2],[x,y+sy*20]],color,1.55);disk(c,x,y,3.25,color,'#3f515a');
  const ww=w<410?49:61,shift=ww/2+3;
  const other=marks.find(m=>m!==mark&&m.take===mark.take&&Math.abs(m.x-x)<ww+5);
  const mid=other?clamp((x+other.x)/2,w*.115+shift,w*.885-shift):x;
  const cx=clamp(mid+(other?(move?-shift:shift):0),w*.115,w*.885);
  const textY=brim+sy*9,label=(move?'动':'留')+(mark.token??'')+' '+clock(seconds);
  round(c,cx-ww/2,textY-6.5,ww,13,3,'#263744',color,s.activeMarker===kind?1.25:.67);
  text(c,label,cx,textY,color,w<410?8.3:10.1,785);
 }
 const hint='当前标记：'+markerNames[s.activeMarker]+(markers.includes(s.activeMarker)?'（已放置）':'（未放置）');
 text(c,hint,w*.5,h*.971,colors.paper,w<410?10.7:12.6,740,'center',w*.94);
}
const inBox=(q,x,y)=>x>=q.left&&x<=q.right&&y>=q.top&&y<=q.bottom;
const same=(a,b)=>a&&b&&a.kind===b.kind&&a.take===b.take&&a.phase===b.phase;
export function mountNoh(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* independent native form */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const doc=canvas.ownerDocument,win=doc.defaultView;let view={},press=null,key=null,suspended=false,disposed=false;
 const allowed=()=>canvas.isConnected&&!canvas.hidden&&!doc.hidden&&!suspended&&!disposed;
 const showing=r=>r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<win.innerWidth&&r.top<win.innerHeight;
 const reset=()=>{press=null;};
 function render(next=view){
  view=next;if(!allowed())return;
  const {width:w,height:h}=canvas.getBoundingClientRect();if(w<1||h<1)return;
  const g=projectNohControls(w,h,view),d=Math.min(win.devicePixelRatio||1,2,1720/w),a=Math.round(w*d),b=Math.round(h*d);
  const k=JSON.stringify([w,h,a,b,g.state]);if(k===key)return;key=k;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  c.setTransform(a/w,0,0,b/h,0,0);
  background(c,w,h);controls(c,g,w,h);track(c,g,w,h);
 }
 function locate(e){
  if(!allowed()||!e.isTrusted||e.clientX<0||e.clientY<0||e.clientX>=win.innerWidth||e.clientY>=win.innerHeight)return null;
  const r=canvas.getBoundingClientRect();if(!showing(r))return null;
  const g=projectNohControls(r.width,r.height,view),x=e.clientX-r.left,y=e.clientY-r.top;
  const b=[...g.controls,...g.rails].find(p=>inBox(p,x,y));if(!b)return null;
  if(b.kind==='time')return {kind:'time',take:b.take,seconds:g.secondsAt(x)};
  if(b.kind==='take')return {kind:'take',take:b.take};
  return {kind:'phase',phase:b.phase};
 }
 const distant=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>9;
 const down=e=>{reset();if(!e.isTrusted||e.isPrimary===false||e.button!==0)return;
  const hit=locate(e);if(hit)press={hit,id:e.pointerId,x:e.clientX,y:e.clientY};};
 const move=e=>{if(press?.id===e.pointerId&&distant(e))reset();};
 const up=e=>{if(press?.id!==e.pointerId)return;const old=press.hit,other=distant(e)?null:locate(e);reset();if(same(old,other))onPick(old);};
 const arrows=e=>{
  if(!allowed()||!showing(canvas.getBoundingClientRect())||!e.isTrusted||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',reset],['pointerleave',reset],['keydown',arrows]];
 for(const [id,fn] of events)canvas.addEventListener(id,fn);
 const resize=()=>render(),ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',resize);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;render();},dispose(){
  disposed=true;reset();ro?.disconnect();if(!ro)win.removeEventListener('resize',resize);
  for(const [id,fn] of events)canvas.removeEventListener(id,fn);
 }};
}
