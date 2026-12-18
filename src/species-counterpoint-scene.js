// Drawing only: immutable cantus and authored notes share a public MIDI height plane.
const C={ink:'#f5edde',quiet:'#cbc6c1',gold:'#e9bd86',jade:'#b9e3d7',bg:'#25313e',warm:'#ceaa7e'};
const LIMIT=32;
const midi=x=>Number.isInteger(x)&&x>=0&&x<=127?x:null;
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const asArray=a=>Array.isArray(a)?a:[];
const noteNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const name=n=>n===null?'—':noteNames[n%12]+(Math.floor(n/12)-1);
function normalize(view){
 const cantus=asArray(view?.cantus).slice(0,LIMIT).map(midi),n=cantus.length;
 const species=view?.species===4?4:1;
 const subdivisions=Array.from({length:n},(_,i)=>[1,4].includes(view?.subdivisions?.[i])?view.subdivisions[i]:species===4&&i===n-1?1:species);
 const upper=subdivisions.map((count,i)=>Array.from({length:count},(_,k)=>midi(view?.upper?.[i]?.[k])));
 const focusBar=clamp(Number.isInteger(view?.focus?.bar)?view.focus.bar:0,0,Math.max(0,n-1));
 const focusSlot=clamp(Number.isInteger(view?.focus?.slot)?view.focus.slot:0,0,(subdivisions[focusBar]??1)-1);
 const r=view?.range,lo=midi(Array.isArray(r)?r[0]:r?.min),hi=midi(Array.isArray(r)?r[1]:r?.max);
 const score=cantus.filter(n=>n!==null);
 let min=Math.min(lo??52,...score),max=Math.max(hi??79,...score);
 if(max-min<12){min=clamp(min-6,0,115);max=min+12;}
 return {cantus,upper,subdivisions,species,focus:{bar:focusBar,slot:focusSlot},min,max};
}
const centered=(x,y,w,h)=>({x,y,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
export function projectSpeciesControls(w,h,view){
 const s=normalize(view),compact=w<620,n=s.cantus.length,visible=Math.min(n,compact?2:3),
  start=clamp(s.focus.bar-1,0,Math.max(0,n-visible)),plot={left:w*.117,right:w*.951,top:h*.237,bottom:h*.683};
 const width=(plot.right-plot.left)/Math.max(1,visible),bars=[];
 const pitchY=m=>plot.bottom-(clamp(m,s.min,s.max)-s.min)*(plot.bottom-plot.top)/(s.max-s.min);
 const barX=(bar,u)=>plot.left+width*(bar-start+u);
 const noteX=(bar,slot)=>barX(bar,.145+.767*slot/(s.subdivisions[bar]??1));
 for(let bar=start;bar<start+visible;bar++){
  bars.push({kind:'bar',bar,...centered(barX(bar,.5),h*.159,Math.max(44,Math.min(100,width-13)),44)});
 }
 const count=n?s.subdivisions[s.focus.bar]:0,slots=[];
 for(let slot=0;slot<count;slot++){
  const x=count===1?w*.53:w*(.176+.227*slot),y=h*.872;
  slots.push({kind:'slot',bar:s.focus.bar,slot,...centered(x,y,compact?44:55,44)});
 }
 const pair=n<2?null:s.focus.bar>0?[s.focus.bar-1,s.focus.bar]:[0,1];
 return {compact,state:s,plot,width,bars,slots,pair,pitchY,barX,noteX};
}
function polygon(c,points,fill,stroke=null,width=1){
 c.beginPath();for(const [i,[x,y]] of points.entries())i?c.lineTo(x,y):c.moveTo(x,y);
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,s,x,y,color,size,align='center',weight=720,max){
 c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
 if(max)c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function round(c,x,y,w,h,r,fill,outline=null,width=1){
 const a=Math.min(r,w/2,h/2);
 c.beginPath();c.moveTo(x+a,y);c.arcTo(x+w,y,x+w,y+h,a);c.arcTo(x+w,y+h,x,y+h,a);
 c.arcTo(x,y+h,x,y,a);c.arcTo(x,y,x+w,y,a);c.closePath();c.fillStyle=fill;c.fill();
 if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke();}
}
function edge(c,g,w,h){
 const gradient=c.createLinearGradient(0,0,0,h);
 gradient.addColorStop(0,'#282835');gradient.addColorStop(.55,'#354151');gradient.addColorStop(1,'#202b38');
 c.fillStyle=gradient;c.fillRect(0,0,w,h);
 const light=c.createRadialGradient(w*.39,h*.19,3,w*.52,h*.16,Math.min(w*.56,h*.93));
 light.addColorStop(0,'#b77f6563');light.addColorStop(1,'#b77f6500');c.fillStyle=light;c.fillRect(0,0,w,h);
 for(let i=0;i<26;i++){
  const x=w*(.08+.84*i/25);
  polygon(c,[[x,h*.069],[x+w*.03,h*.706]],null,'#ad897c3c',.82);
 }
 polygon(c,[[w*.025,h*.777],[w*.975,h*.752],[w*.975,h*.961],[w*.025,h*.976]],'#704f54','#987983',1.3);
 polygon(c,[[w*.026,h*.755],[w*.972,h*.733],[w*.983,h*.786],[w*.025,h*.807]],'#977365','#d1a186',1.05);
 const p=g.plot,frame=[p.left-14,p.top-11,p.right-p.left+21,p.bottom-p.top+22];
 round(c,frame[0]+5,frame[1]+9,frame[2],frame[3],9,'#28283389','#4b414d');
 round(c,...frame,7,'#45525b','#c1957d',1.25);
 round(c,p.left-6,p.top-5,p.right-p.left+12,p.bottom-p.top+10,4,'#263542','#9d8d87',.8);
}
function scoreGrid(c,g,w,h){
 const {state:s,plot:p,bars,barX,pitchY,compact}=g;
 for(const {bar} of bars){
  const x0=barX(bar,0),x1=barX(bar,1),n=s.subdivisions[bar],active=bar===s.focus.bar;
  if(active){c.fillStyle='#72898329';c.fillRect(x0,p.top,x1-x0,p.bottom-p.top);}
  // Heavy wood joints bound immutable bars; thin divisions subdivide the authored upper.
  polygon(c,[[x0,p.top],[x0,p.bottom]],null,'#aa8d796e',1.3);
  if(bar===bars.at(-1).bar)polygon(c,[[x1,p.top],[x1,p.bottom]],null,'#aa8d796e',1.3);
  for(let k=1;k<n;k++){
   const x=barX(bar,.145+.767*k/n);
   polygon(c,[[x,p.top],[x,p.bottom]],null,'#96a0a250',.64);
  }
 }
 for(let m=s.min;m<=s.max;m++){
  const y=pitchY(m),root=m%12===0;
  polygon(c,[[p.left,y],[p.right,y]],null,root?'#b99e887e':'#9ca3a231',root?1.08:.65);
  if(root||(!compact&&m%12===7)){
   text(c,name(m),p.left-9,y,root?'#f3d3ab':'#c3c9c3',compact?7.8:9.1,'right',680);
  }
 }
 for(const b of bars){
  const active=b.bar===s.focus.bar;
  round(c,b.left+2,b.top+8,b.right-b.left-4,28,6,active?'#d7b485':'#3d4c58',active?'#f7d9ad':'#998c88',active?1.7:1);
  text(c,String(b.bar+1)+' 小节',b.x,b.y,active?'#292936':C.ink,compact?10.5:13);
 }
}
function noteLabel(c,xy,n,color,compact,over=false){
 const [x,y]=xy,r=compact?4.3:5.4;
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle='#e9dbc1';c.lineWidth=.75;c.stroke();
 const dy=over?-10:10;
 text(c,name(n),x,y+dy,color,compact?8.4:10.1,'center',750);
}
function notes(c,g){
 const {state:s,bars,barX,pitchY,noteX,compact}=g;
 const all=[];
 let previous=null;
 for(const {bar} of bars){
  const cd=s.cantus[bar];
  if(cd!==null){
   const start=noteX(bar,0),end=barX(bar,.926),y=pitchY(cd);
   polygon(c,[[start,y],[end,y]],null,C.gold,2.45);
   if(previous)polygon(c,[previous,[start,y]],null,'#e6bb887f',1.28);
   previous=[end,y];noteLabel(c,[start,y],cd,C.gold,compact);
  }else previous=null;
  for(let i=0;i<s.subdivisions[bar];i++){
   const n=s.upper[bar][i],x=noteX(bar,i);
   all.push(n===null?null:{x,y:pitchY(n),n,bar,i});
  }
 }
 let p=null;
 for(const a of all){
  if(!a){p=null;continue;}
  if(p)polygon(c,[[p.x,p.y],[a.x,a.y]],null,'#a5d1c5',2.04);
  p=a;
 }
 for(const a of all)if(a)noteLabel(c,[a.x,a.y],a.n,C.jade,compact,true);
 const {bar,slot}=s.focus;
 if(s.cantus.length&&s.upper[bar]?.[slot]===null){
  const x=noteX(bar,slot);
  // A cursor indicates the time of a blank cell without suggesting an upper pitch.
  c.save();c.setLineDash([2.5,4]);polygon(c,[[x,g.plot.top],[x,g.plot.bottom]],null,'#efc59099',1);c.restore();
 }
}
const stepName=(a,b)=>b===a?'保持':b>a?'上行':'下行';
function calipers(c,g,w,h){
 const {state:s,pair,noteX,pitchY,compact}=g;if(!pair)return;
 const rows=pair.map(bar=>[bar,s.cantus[bar],s.upper[bar]?.[0]??null]);
 const full=rows.every(([,l,u])=>l!==null&&u!==null);
 for(const [bar,l,u] of rows){
  if(l===null||u===null)continue;
  const x=noteX(bar,0)+8,y1=pitchY(l),y2=pitchY(u),n=u-l,y=Math.min(y1,y2)+Math.abs(y1-y2)/2;
  polygon(c,[[x-2,y1],[x+2,y1],[x+2,y2],[x-2,y2]],null,'#dec8a7',1.18);
  round(c,x+5,y-7.4,compact?39:48,14.8,3,'#263442','#ac957f',.62);
  text(c,(n<0?'−':'')+Math.abs(n)+' 半音',x+(compact?24.5:29),y,'#f3dfc3',compact?7.7:9);
 }
 const lbl='第 '+(pair[0]+1)+' / '+(pair[1]+1)+' 小节起点';
 if(full){
  const [a,b]=rows,words=lbl+' · 低声'+stepName(a[1],b[1])+' / 上声'+stepName(a[2],b[2]);
  text(c,words,w*.5,h*.782,'#fff0d4',compact?10.2:12.1,'center',730,w*.91);
 }else{
  text(c,lbl+' · 上声部未写满则不显示两线方向',w*.5,h*.782,'#eadac9',compact?9.7:11.7,'center',680,w*.92);
 }
}
function tray(c,g,w,h){
 const {state:s,slots,compact}=g,n=slots.length;
 for(const v of slots){
  const selected=s.focus.slot===v.slot,filled=s.upper[v.bar][v.slot]!==null;
  const cx=v.x,cy=v.y,pw=compact?40:50,ph=39;
  round(c,cx-pw/2,cy-ph/2+4,pw,ph,7,'#3b2f3b','#977481');
  round(c,cx-pw/2,cy-ph/2,pw,ph,7,selected?'#e5c693':filled?'#4a706a':'#394955',selected?'#ffe2b0':'#aab5af',selected?1.8:1);
  const fc=selected?'#292539':'#f5ebda',lbl=n===1?'长音':String(v.slot+1)+' 格';
  text(c,lbl,cx,cy-(filled?6:0),fc,compact?9.5:11,790);
  if(filled)text(c,name(s.upper[v.bar][v.slot]),cx,cy+9,fc,compact?8.9:10.2,730);
 }
 const caption=n?'第 '+(s.focus.bar+1)+' 小节 · 选上声部写入格':'等待装入定旋律';
 text(c,caption,w*.5,h*.963,'#f0d7be',compact?10.3:12, 'center',710,w*.94);
}
const within=(p,x,y)=>x>=p.left&&x<=p.right&&y>=p.top&&y<=p.bottom;
const same=(x,y)=>x&&y&&x.kind===y.kind&&x.bar===y.bar&&x.slot===y.slot;
export function mountSpecies(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let c;
 try{c=canvas.getContext('2d',{alpha:false});}catch{/* no rendering; native controls are independent */}
 if(!c){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView;
 let view={},paintKey=null,suspended=false,disposed=false,press=null;
 function render(next=view){
  view=next;if(suspended||disposed||canvas.hidden||canvas.ownerDocument.hidden)return;
  const {width:w,height:h}=canvas.getBoundingClientRect();if(w<1||h<1)return;
  const d=Math.min(win.devicePixelRatio||1,2,1700/w),A=Math.round(w*d),B=Math.round(h*d),g=projectSpeciesControls(w,h,view);
  const key=JSON.stringify([w,h,A,B,g.state]);if(key===paintKey)return;paintKey=key;
  if(canvas.width!==A)canvas.width=A;if(canvas.height!==B)canvas.height=B;
  c.setTransform(A/w,0,0,B/h,0,0);
  edge(c,g,w,h);scoreGrid(c,g,w,h);notes(c,g);calipers(c,g,w,h);tray(c,g,w,h);
 }
 function locate(e){
  if(suspended||disposed)return null;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,g=projectSpeciesControls(r.width,r.height,view);
  const p=[...g.slots,...g.bars].find(v=>within(v,x,y));
  return !p?null:p.kind==='bar'?{kind:'bar',bar:p.bar}:{kind:'slot',bar:p.bar,slot:p.slot};
 }
 const reset=()=>{press=null;};
 const far=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>10;
 const down=e=>{
  reset();if(e.isPrimary===false||e.button!==0)return;
  const target=locate(e);if(target)press={target,id:e.pointerId,x:e.clientX,y:e.clientY};
 };
 const move=e=>{if(press?.id===e.pointerId&&far(e))reset();};
 const release=e=>{
  if(press?.id!==e.pointerId)return;
  const target=far(e)?null:locate(e),old=press.target;
  reset();if(same(target,old))onPick(target);
 };
 const key=e=>{
  if(suspended||disposed||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',release],['pointercancel',reset],['pointerleave',reset],['keydown',key]];
 for(const [name,fn] of events)canvas.addEventListener(name,fn);
 const resize=()=>render(),ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(resize):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',resize);
 return {render,suspend(){suspended=true;reset();},resume(){suspended=false;render();},
  dispose(){disposed=true;reset();ro?.disconnect();if(!ro)win.removeEventListener('resize',resize);
   for(const [name,fn] of events)canvas.removeEventListener(name,fn);}};
}
