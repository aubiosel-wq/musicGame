// Scene-only controls. No score, tuning, source example, grade, clock, or audio data belongs here.
const COUNT=12;
const C={ink:'#f6eddd',muted:'#c2c5bd',edge:'#b4a397',amber:'#ecc694',paper:'#e3c59b',draft:'#88b7a5'};
const valid=v=>Number.isInteger(v)&&v>=0&&v<COUNT?v:null;
const asDraft=v=>v?.phase==='draft';
function visualState(view){
 if(!asDraft(view))return {phase:'sealed'};
 const first=valid(view.spanFrom),last=view.spanTo,pair=first!==null&&last===first+2&&last<=COUNT;
 return {phase:'draft',
  station:view.station==='span'?'span':'full',selectedSlot:valid(view.selectedSlot),
  repairSlot:valid(view.repairSlot),returnSlot:valid(view.returnSlot),
  spanFrom:pair?first:null,spanTo:pair?last:null};
}
const box=(x,y,size)=>({left:x-size/2,right:x+size/2,top:y-size/2,bottom:y+size/2});
export function projectJinsControls(w,h,view){
 const state=visualState(view),compact=w<644,cols=compact?4:12,
  xs=compact?[.16,.388,.612,.84]:Array.from({length:12},(_,i)=>.082+.836*i/11),size=compact?44:46;
 const slots=Array.from({length:COUNT},(_,i)=>{
  const x=xs[i%cols]*w,y=(compact?[.351,.509,.667][Math.floor(i/cols)]:.479)*h;
  return {kind:'slot',i,x,y,...box(x,y,size),enabled:state.phase==='draft'};
 });
 const stations=[['span',.238],['full',.762]].map(([id,u])=>{
  const x=w*u,y=h*.861;return {kind:'station',id,x,y,...box(x,y,compact?46:54),enabled:true};
 });
 return {compact,slots,stations,state};
}
function poly(c,points,fill,stroke=null,width=1){
 c.beginPath();for(const [i,[x,y]] of points.entries())i?c.lineTo(x,y):c.moveTo(x,y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function rounded(c,x,y,w,h,r,fill,stroke=null,width=1){
 const q=Math.min(r,w/2,h/2);
 c.beginPath();c.moveTo(x+q,y);c.arcTo(x+w,y,x+w,y+h,q);c.arcTo(x+w,y+h,x,y+h,q);
 c.arcTo(x,y+h,x,y,q);c.arcTo(x,y,x+w,y,q);c.closePath();c.fillStyle=fill;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,t,x,y,fill,size,weight=700,align='center'){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=fill;c.fillText(t,x,y);
}
function room(c,w,h,compact){
 const paint=c.createLinearGradient(0,0,0,h);
 paint.addColorStop(0,'#242a39');paint.addColorStop(.64,'#3d4850');paint.addColorStop(1,'#252e38');
 c.fillStyle=paint;c.fillRect(0,0,w,h);
 const lamp=c.createRadialGradient(w*.50,h*.19,5,w*.59,h*.23,Math.min(w*.75,h*.75));
 lamp.addColorStop(0,'#d2af865d');lamp.addColorStop(1,'#d2af8600');c.fillStyle=lamp;c.fillRect(0,0,w,h);
 const p=(a,b)=>[w*a,h*b];
 poly(c,[p(.123,.15),p(.877,.15),p(.92,.539),p(.08,.539)],'#393944','#9b7e74');
 c.beginPath();
 for(let i=0;i<42;i++){
  const u=i/42;c.moveTo(...p(.137+.727*u,.155));c.lineTo(...p(.092+.811*u,.535));
 }
 c.strokeStyle='#ad8a7548';c.lineWidth=.88;c.stroke();
 poly(c,[p(.08,.539),p(.92,.539),p(.994,.92),p(.007,.92)],'#554c4c','#9a7c71');
 c.beginPath();
 for(let i=0;i<23;i++){
  const u=i/22;c.moveTo(...p(.086+.828*u,.542));c.lineTo(...p(.017+.968*u,.914));
  if(i===22)continue;
  for(let j=0;j<4;j++){
   const v=.56+j*.092+(i%3)*.021; if(v>.91)continue;
   const f=(v-.54)/.38,k=(.086-.069*f)+(.828+.14*f)*u;
   c.moveTo(...p(k,v));c.lineTo(...p(k+(.828+.14*f)/22*.94,v));
  }
 }
 c.strokeStyle='#2a2b38bd';c.lineWidth=.78;c.stroke();
 poly(c,[p(.020,.224),p(.123,.15),p(.08,.539),p(.004,.70)],'#383746','#765e68');
 poly(c,[p(.98,.224),p(.877,.15),p(.92,.539),p(.996,.70)],'#343747','#765e68');
 for(const x of [.18,.39,.61,.82]){
  const r=Math.min(26,w*.06),q=c.createRadialGradient(w*x,h*.173,2,w*x,h*.17,r);
  q.addColorStop(0,'#f5c89077');q.addColorStop(1,'#d6ab8700');c.fillStyle=q;
  c.fillRect(w*x-r,h*.17-r,2*r,2*r);
  c.fillStyle='#f5ca98';c.fillRect(w*x-(compact?2.5:4),h*.172,compact?5:8,2);
 }
 const y0=compact?.270:.349,y1=compact?.765:.624;
 const a=compact?.036:.032,b=1-a;
 poly(c,[p(a,y0+.028),p(b,y0+.028),p(b-.02,y1+.075),p(a+.013,y1+.075)],'#292b37a6');
 poly(c,[p(a,y1),p(b,y1),p(b-.025,y1+.044),p(a+.016,y1+.044)],'#694e53','#a78477');
 poly(c,[p(a,y0),p(b,y0),p(b,y1),p(a,y1)],'#a08770','#e4bb90');
 poly(c,[p(a+.014,y0+.013),p(b-.014,y0+.013),p(b-.014,y1-.013),p(a+.014,y1-.013)],'#3e3a48','#d7b28c');
 for(const x of [.238,.762]){
  c.beginPath();c.ellipse(w*x,h*.895,compact?27:36,compact?7:10,0,0,Math.PI*2);c.fillStyle='#242735a0';c.fill();
  poly(c,[p(x-.08,.855),p(x+.08,.855),p(x+.067,.900),p(x-.067,.900)],'#726169','#a98683');
 }
}
function contents(c,w,h,layout){
 const {compact,slots,stations,state}=layout,blinded=state.phase==='sealed';
 text(c,blinded?'空草稿架 · 不显示原型':'我的草稿 · 标记不表示对错',w*.5,h*(compact?.229:.285),C.ink,compact?13:15,790);
 for(const slot of slots){
  const {i,x,y}=slot,fit=compact?36:39;
  const repair=!blinded&&i===state.repairSlot,returned=!blinded&&i===state.returnSlot,selected=!blinded&&i===state.selectedSlot;
  const included=!blinded&&state.spanFrom!==null&&i>=state.spanFrom&&i<state.spanTo;
  const fill=repair||returned?'#d5b48d':included?'#647e76':'#55505b';
  const border=selected?'#ffe4a9':repair||returned?'#f0cd9d':included?'#b4d7be':'#938286';
  if(selected)rounded(c,x-fit/2-3,y-fit/2-3,fit+6,fit+6,7,'#3e3847','#ebc58b',1.25);
  rounded(c,x-fit/2,y-fit/2,fit,fit,6,fill,border,selected?2:1);
  if(blinded){
   poly(c,[[x-4,y],[x+4,y]],null,'#c0aba17b',1);
   continue;
  }
  const marked=repair||returned,fg=marked?'#302633':C.ink;
  text(c,String(i+1),x,y+(marked?-7:0),fg,marked?10:(compact?11:12),770);
  if(marked)text(c,(repair?'修':'')+(returned?'归':''),x,y+8,fg,compact?10:11,800);
 }
 for(const s of stations){
  const active=!blinded&&s.id===state.station,sz=compact?44:57;
  rounded(c,s.x-sz/2,s.y-sz/2,sz,sz,9,active?'#bbd6c0':'#344452',active?'#e3ebc7':'#98a69e',active?2:1.24);
  const fg=active?'#26352e':C.ink;
  text(c,s.id==='span'?'相邻':'整段',s.x,s.y-4,fg,compact?12:15,790);
  text(c,'草稿',s.x,s.y+10,fg,compact?9:11,640);
 }
 text(c,'两个听位只改变草稿的试听范围',w*.5,h*.969,C.muted,compact?10.2:13);
}
const contains=(q,x,y)=>x>=q.left&&x<=q.right&&y>=q.top&&y<=q.bottom;
const eq=(a,b)=>a&&b&&a.kind===b.kind&&(a.kind==='slot'?a.i===b.i:a.id===b.id);
export function mountJinsArc(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;
 try{c=canvas.getContext('2d',{alpha:false});}catch{/* native controls remain */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView;
 let view={},phaseKey=null,press=null,suspended=false,dead=false;
 function render(next=view){
  view=next;
  if(suspended||dead||canvas.hidden||canvas.ownerDocument.hidden)return;
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(w<=1||h<=1)return;
  const d=Math.min(win.devicePixelRatio||1,2,1700/w),a=Math.round(w*d),b=Math.round(h*d),
   layout=projectJinsControls(w,h,view),key=JSON.stringify([w,h,a,b,layout.state]);
  if(key===phaseKey)return;
  phaseKey=key;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  c.setTransform(a/w,0,0,b/h,0,0);
  room(c,w,h,layout.compact);contents(c,w,h,layout);
 }
 function pick(e){
  if(suspended||dead)return null;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const lc=projectJinsControls(r.width,r.height,view),t=[...lc.stations,...lc.slots].find(q=>q.enabled&&contains(q,x,y));
  return !t?null:t.kind==='station'?{kind:'station',id:t.id}:{kind:'slot',i:t.i};
 }
 const clear=()=>{press=null;};
 const far=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>10;
 const down=e=>{
  clear();if(e.isPrimary===false||e.button!==0)return;
  const hit=pick(e);if(hit)press={hit,x:e.clientX,y:e.clientY,id:e.pointerId};
 };
 const move=e=>{if(press?.id===e.pointerId&&far(e))clear();};
 const up=e=>{
  if(press?.id!==e.pointerId)return;
  const hit=far(e)?null:pick(e),armed=press.hit;
  clear();if(eq(hit,armed))onPick(hit);
 };
 const key=e=>{
  if(!asDraft(view)||suspended||dead||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);
 };
 const listeners=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',clear],['pointerleave',clear],['keydown',key]];
 for(const [type,fn] of listeners)canvas.addEventListener(type,fn);
 const resize=()=>render(),observer=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 if(observer)observer.observe(canvas);else win.addEventListener('resize',resize);
 return {render,suspend(){suspended=true;clear();},resume(){suspended=false;render();},
  dispose(){dead=true;clear();observer?.disconnect();if(!observer)win.removeEventListener('resize',resize);
   for(const [type,fn] of listeners)canvas.removeEventListener(type,fn);
  }};
}
