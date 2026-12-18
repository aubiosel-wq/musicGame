// Projected stage only; the floor seams are time, height is pitch. No grading or answer data enters the render key.
const LIMIT=32, BEATS=4;
const C={ink:'#f4eade',quiet:'#d2c6ba',jade:'#bcf0d9',brass:'#f2c389',witness:'#ffd39a'};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const midi=n=>Number.isInteger(n)&&n>=0&&n<=127?n:null;
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const label=n=>n===null?'—':names[n%12]+(Math.floor(n/12)-1);
const rawArray=a=>Array.isArray(a)?a:[];
const pad=(kind,at,x,y,w,h)=>({kind,...(kind==='bar'?{bar:at}:{tick:at}),x,y,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
function normalize(view){
 const cantus=rawArray(view?.cantus).slice(0,LIMIT).map(midi),t=cantus.length*BEATS;
 const focusTick=clamp(Number.isInteger(view?.focusTick)?view.focusTick:0,0,Math.max(0,t-1)),focusBar=Math.floor(focusTick/BEATS);
 const witnessTick=Number.isInteger(view?.witnessTick)&&view.witnessTick>=0&&view.witnessTick<t?view.witnessTick:null;
 const lo=midi(view?.range?.[0]??view?.range?.min),hi=midi(view?.range?.[1]??view?.range?.max);
 const pitches=cantus.filter(v=>v!==null),min=Math.min(lo??50,...pitches),max=Math.max(min+12,hi??79,...pitches);
 const unique=new Map();
 for(const v of rawArray(view?.written).slice(0,LIMIT*BEATS)){
  const at=v?.at??v?.[0],length=v?.length??v?.[1],note=midi(v?.midi??v?.[2]),tieOut=(v?.tieOut??v?.tie??v?.[3])===true;
  if(!Number.isInteger(at)||at<0||at>=t||![1,2,4].includes(length)||at+length>t||note===null||unique.has(at))continue;
  unique.set(at,{at,length,midi:note,tieOut});
 }
 const written=[...unique.values()].sort((a,b)=>a.at-b.at);
 return {cantus,written,min,max,focusTick,focusBar,witnessTick};
}
export function projectFloridControls(w,h,view){
 const state=normalize(view),{cantus,focusTick,focusBar,written}=state,compact=w<610,n=cantus.length,nShown=Math.min(n,compact?2:3);
 // On a downbeat show the previous preparation; elsewhere keep the upcoming joint at hand.
 const first=clamp(focusBar-(focusTick%BEATS===0||!compact?1:0),0,Math.max(0,n-nShown)),start=first*BEATS,end=(first+nShown)*BEATS;
 const plot={left:w*(compact?.134:.104),right:w*.95,top:h*.233,bottom:h*.686};
 const unit=(plot.right-plot.left)/Math.max(1,end-start),tickX=t=>plot.left+unit*(t-start);
 const pitchY=p=>plot.bottom-(clamp(p,state.min,state.max)-state.min)/(state.max-state.min)*(plot.bottom-plot.top);
 const bars=Array.from({length:nShown},(_,i)=>pad('bar',first+i,tickX((first+i)*BEATS+2),h*.157,Math.max(44,Math.min(104,unit*BEATS-16)),44));
 const gap=Math.max(44,Math.min(97,w*.222));
 const slots=n?Array.from({length:BEATS},(_,i)=>pad('tick',focusBar*BEATS+i,w/2+gap*(i-1.5),h*.888,compact?44:62,44)):[];
 const at=new Map(written.map(v=>[v.at,v]));
 // This is connection geometry, not legality or a declaration of dissonance.
 const forwards=v=>{const b=at.get(v.at+v.length);return v.tieOut&&v.length===2&&v.at%BEATS===2&&b?.length===2&&b.midi===v.midi;};
 const predecessors=new Set(written.filter(forwards).map(v=>v.at+v.length));
 const clips=written.filter(v=>v.at<end&&v.at+v.length>start).map(v=>{
  const boundary=v.at+v.length,joinAfter=forwards(v),joinBefore=predecessors.has(v.at),startsHere=v.at>=start,endsHere=boundary<=end;
  const l=startsHere?tickX(v.at)+(joinBefore?0:Math.min(4.5,unit*.135)):plot.left;
  const r=endsHere?tickX(boundary)-(joinAfter?0:Math.min(5,unit*.155)):plot.right;
  return {...v,x1:l,x2:r,y:pitchY(v.midi),joinBefore,joinAfter,startsHere,endsHere};
 });
 const links=clips.filter(v=>v.joinAfter&&v.at+v.length>start&&v.at+v.length<end).map(v=>({
  at:v.at+v.length,x:tickX(v.at+v.length),y:v.y,crossesBar:(v.at+v.length)%BEATS===0}));
 return {state,compact,plot,unit,start,end,tickX,pitchY,bars,slots,clips,links};
}
function line(c,points,color,weight=1,fill=null){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(color){c.strokeStyle=color;c.lineWidth=weight;c.stroke();}
}
function rect(c,x,y,w,h,r,fill,stroke=null,width=1){
 const a=Math.min(r,w/2,h/2);
 c.beginPath();c.moveTo(x+a,y);c.arcTo(x+w,y,x+w,y+h,a);c.arcTo(x+w,y+h,x,y+h,a);
 c.arcTo(x,y+h,x,y,a);c.arcTo(x,y,x+w,y,a);c.closePath();c.fillStyle=fill;c.fill();
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
}
function dot(c,x,y,r,fill,edge=null){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=.9;c.stroke();}
}
function text(c,s,x,y,color,size,align='center',weight=730,max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function wash(c,x,y,x2,y2,stops){
 const g=c.createLinearGradient(x,y,x2,y2);for(const [p,k] of stops)g.addColorStop(p,k);return g;
}
function floor(c,g,w,h){
 const {plot:p}=g;
 c.fillStyle=wash(c,0,0,0,h,[[0,'#322d37'],[.46,'#394650'],[1,'#222d3a']]);c.fillRect(0,0,w,h);
 const light=c.createRadialGradient(w*.47,h*.205,1,w*.47,h*.205,Math.min(w*.66,h*.96));
 light.addColorStop(0,'#e2aa7b70');light.addColorStop(1,'#d3a17700');c.fillStyle=light;c.fillRect(0,0,w,h);
 // Rear vertically slatted room; supports and footplate pitch toward the viewer.
 for(let i=0;i<21;i++){
  const x=w*(.04+.92*i/20),xx=x+(x-w/2)*.05;
  line(c,[[x,h*.039],[xx,h*.777]],i%5===0?'#e0bc9947':'#b8a09535',i%5===0?1.5:.77);
 }
 line(c,[[w*.022,h*.767],[w*.967,h*.743],[w*.988,h*.837],[w*.014,h*.857]],'#9d7d73',1.2,'#756061');
 line(c,[[w*.025,h*.839],[w*.983,h*.813],[w*.982,h*.956],[w*.025,h*.971]],'#9e7d75',1,'#594653');
 for(const x of [p.left-12,p.right+11])line(c,[[x-4,p.top-24],[x+4,p.top-20],[x+9,p.bottom+33],[x-9,p.bottom+29]],'#c8a17d',1.05,'#756458');
 rect(c,p.left-8,p.top-7,p.right-p.left+16,p.bottom-p.top+19,7,'#242f3b','#bf9f81',1.25);
 rect(c,p.left,p.top,p.right-p.left,p.bottom-p.top,3,wash(c,0,p.top,0,p.bottom,[[0,'#344550'],[1,'#293945']]),'#897e78',.8);
}
function lattice(c,g,w,h){
 const {state:s,compact,plot:p,bars,tickX,pitchY,start,end,unit}=g;
 if(!bars.length){text(c,'等待装入定旋律',w/2,h*.45,C.ink,16);return;}
 c.fillStyle='#92baad15';c.fillRect(tickX(s.focusBar*BEATS),p.top,unit*BEATS,p.bottom-p.top);
 for(let m=s.min;m<=s.max;m++){
  const y=pitchY(m),octave=m%12===0;
  line(c,[[p.left,y],[p.right,y]],octave?'#e1b68c69':'#91a3a42c',octave?1.06:.57);
  if(octave)text(c,label(m),p.left-6,y,C.brass,compact?8.1:9.8,'right');
 }
 for(let t=start;t<=end;t++){
  const x=tickX(t),joint=t%BEATS===0;
  if(joint){
   const b=compact?2.5:3.9;
   line(c,[[x-b,p.top-3],[x+b,p.top-5],[x+b,p.bottom+7],[x-b,p.bottom+5]],'#cea77d',.54,'#9a7461');
   line(c,[[x-1.2,p.top],[x-1.2,p.bottom+4]],'#f0c2918a',.7);
   dot(c,x,p.top+3,1.3,'#e9b788');dot(c,x,p.bottom+2,1.3,'#d6a86f');
  }else line(c,[[x,p.top],[x,p.bottom]],'#b8c6c341',.75);
 }
 const cursor=tickX(s.focusTick);
 c.save();c.setLineDash([3,3]);line(c,[[cursor+2,p.top+3],[cursor+2,p.bottom-1]],'#f5d4a4ba',1);c.restore();
 for(const b of bars){
  const active=b.bar===s.focusBar;
  rect(c,b.left+2,b.y-13,b.right-b.left-4,26,6,active?'#d7b282':'#465461',active?'#fee2b3':'#b59c8f',active?1.65:.85);
  text(c,'第 '+(b.bar+1)+' 小节',b.x,b.y,active?'#2d2932':C.ink,compact?10.2:13);
 }
}
function cantusLane(c,g){
 for(const {bar} of g.bars){
  const pitch=g.state.cantus[bar];if(pitch===null)continue;
  const y=g.pitchY(pitch),x=g.tickX(bar*BEATS)+4,r=g.tickX((bar+1)*BEATS)-5;
  line(c,[[x,y-2],[r,y-2],[r,y+3],[x,y+4]],'#d9a876',.83,'#665446');
  line(c,[[x,y],[r,y]],C.brass,2.05);dot(c,x,y,3.3,C.brass,'#fbdab6');
  text(c,label(pitch),x+4,y+9,C.brass,g.compact?8.8:10.5,'left');
 }
}
function upperRibbons(c,g){
 const {compact,state,plot:p,clips,links}=g,height=compact?9:12;
 c.save();c.beginPath();c.rect(p.left-.3,p.top-12,p.right-p.left+.6,p.bottom-p.top+21);c.clip();
 for(const v of clips){
  const x=v.x1,end=v.x2,y=v.y,active=v.at===state.focusTick;
  if(end<=x)continue;
  // Contact-dark extrusion, bright front weave, literal width; tie continuations do not get attack rivets.
  line(c,[[x,y+2],[end,y+2],[end,y+height/2+4],[x,y+height/2+4]],null,1,'#13292e');
  const band=wash(c,0,y-height/2,0,y+height/2,[[0,active?'#c7f9dd':'#a9e8d0'],[.48,active?'#92d1bf':'#79baa9'],[1,'#477f7d']]);
  c.fillStyle=band;c.fillRect(x,y-height/2,end-x,height);
  line(c,[[x,y-height/2+.4],[end,y-height/2+.4]],active?'#e5ffea':'#d0efdf',.76);
  if(!v.joinBefore&&v.startsHere){
   dot(c,x,y,compact?3.8:4.7,active?'#e6ffde':'#a6e7ce','#3d6464');
   text(c,label(v.midi),x+3,y-height/2-7,C.jade,compact?9.4:11.3,'left');
  }
  if(v.endsHere&&!v.joinAfter){
   line(c,[[end,y-height/2],[end,y+height/2]],'#d2ecdc',.85);
   if(v.tieOut){
    // Only a user's unattached tie request, not a score result.
    c.save();c.setLineDash([1.5,2]);line(c,[[end-4,y+4],[end,y+8],[end+4,y+4]],'#d3ead4',1.2);c.restore();
   }
  }
 }
 for(const {x,y,crossesBar} of links){
  const lift=crossesBar?(compact?14:17):(compact?9:11),span=compact?9:13;
  c.beginPath();c.moveTo(x-span,y-height*.46);c.quadraticCurveTo(x,y-height*.46-lift,x+span,y-height*.46);
  c.strokeStyle='#203844';c.lineWidth=3.8;c.stroke();c.strokeStyle='#c8f1dc';c.lineWidth=1.54;c.stroke();
  if(crossesBar)dot(c,x,y-height*.46-lift/2,1.3,'#e1ffeb');
 }
 c.restore();
}
function tray(c,g,w,h){
 const {state:s,compact,bars,slots,clips,tickX,start,end,plot:p}=g;
 if(s.witnessTick!==null&&s.witnessTick>=start&&s.witnessTick<=end){
  const x=tickX(s.witnessTick),y=p.bottom+12;
  line(c,[[x,y-1],[x,y+18]],C.witness,1.4);
  line(c,[[x,y],[x+10,y],[x+7,y+4.5],[x+10,y+9],[x,y+9]],C.witness,1.25,'#3b3942');
 }
 if(!bars.length)return;
 const subject=s.written.find(v=>v.at===s.focusTick),incoming=clips.some(v=>v.at===s.focusTick&&v.joinBefore);
 const status=subject?label(subject.midi)+' · '+subject.length+' 拍'+(incoming?' · 延续':' · 发音'):'未在本拍写新音';
 const claim=s.witnessTick===null?'尚未标旗':'已标：第 '+(Math.floor(s.witnessTick/BEATS)+1)+' 小节第 '+(s.witnessTick%BEATS+1)+' 拍';
 text(c,status,w*.5,h*.773,C.ink,compact?10:12,'center',760,w*.92);
 for(const v of slots){
  const selected=v.tick===s.focusTick,filled=s.written.some(q=>q.at===v.tick),held=!filled&&s.written.some(q=>q.at<v.tick&&v.tick<q.at+q.length);
  const cellW=compact?40:54,cellH=34;
  rect(c,v.x-cellW/2,v.y-cellH/2+4,cellW,cellH,7,'#332b3b','#997f82');
  rect(c,v.x-cellW/2,v.y-cellH/2,cellW,cellH,7,selected?'#efcca0':filled?'#4a726f':'#3d4d59',selected?'#fff0cf':'#acb5af',selected?1.61:.85);
  // The text tracks authored structure, never music-theory validity.
  text(c,(v.tick%BEATS+1)+' 拍',v.x,v.y-4.7,selected?'#28232a':C.ink,compact?9.4:11);
  text(c,filled?'音片':held?'持续':'空',v.x,v.y+7.2,selected?'#40313b':'#e0d7c9',compact?8.2:9.4);
 }
 text(c,claim,w*.5,h*.973,C.witness,compact?9.6:11.2,'center',740,w*.93);
}
const inside=(v,x,y)=>x>=v.left&&x<=v.right&&y>=v.top&&y<=v.bottom;
const same=(a,b)=>a&&b&&a.kind===b.kind&&a.tick===b.tick&&a.bar===b.bar;
export function mountFlorid(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let context;try{context=canvas.getContext('2d',{alpha:false});}catch{/* independent native editor */}
 if(!context){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView;
 let view={},key=null,press=null,suspended=false,disposed=false;
 const reset=()=>{press=null;};
 const available=()=>!suspended&&!disposed&&!canvas.hidden&&!canvas.ownerDocument.hidden;
 function render(next=view){
  view=next;
  if(!available())return;
  const {width:w,height:h}=canvas.getBoundingClientRect();if(w<1||h<1)return;
  const d=Math.min(win.devicePixelRatio||1,2,1720/w),a=Math.round(w*d),b=Math.round(h*d),g=projectFloridControls(w,h,view);
  const nk=JSON.stringify([w,h,a,b,g.state]);if(key===nk)return;key=nk;
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  context.setTransform(a/w,0,0,b/h,0,0);
  floor(context,g,w,h);lattice(context,g,w,h);cantusLane(context,g);upperRibbons(context,g);tray(context,g,w,h);
 }
 function target(e){
  if(!available())return null;
  const r=canvas.getBoundingClientRect(),g=projectFloridControls(r.width,r.height,view),x=e.clientX-r.left,y=e.clientY-r.top;
  const q=[...g.slots,...g.bars].find(p=>inside(p,x,y));
  return q?(q.kind==='bar'?{kind:'bar',bar:q.bar}:{kind:'tick',tick:q.tick}):null;
 }
 const distant=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>10;
 const down=e=>{reset();if(e.isPrimary===false||e.button!==0)return;const hit=target(e);if(hit)press={hit,id:e.pointerId,x:e.clientX,y:e.clientY};};
 const move=e=>{if(press?.id===e.pointerId&&distant(e))reset();};
 const up=e=>{
  if(press?.id!==e.pointerId)return;const next=distant(e)?null:target(e),old=press.hit;reset();
  if(same(next,old))onPick(next);
 };
 const arrows=e=>{
  if(!available()||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',reset],['pointerleave',reset],['keydown',arrows]];
 for(const [name,fn] of events)canvas.addEventListener(name,fn);
 const resize=()=>render(),ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',resize);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;render();},
  dispose(){disposed=true;reset();ro?.disconnect();if(!ro)win.removeEventListener('resize',resize);
   for(const [name,fn] of events)canvas.removeEventListener(name,fn);}};
}
