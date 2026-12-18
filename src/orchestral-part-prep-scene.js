const P=(x,y)=>[x,y];
const VOICES=Object.freeze(['oboe','flute','bassoon']);
const NAME=Object.freeze({oboe:'双簧管',flute:'长笛',bassoon:'大管',Bb:'B♭',bassBb:'低音 B♭',A:'A'});
const GLYPH=Object.freeze({oboe:'双',flute:'笛',bassoon:'管'});
const PITCH=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=n=>Number.isInteger(n)?PITCH[(n%12+12)%12]+(Math.floor(n/12)-1):'未填';
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const array=x=>Array.isArray(x)?x:[];
const idOf=v=>String(v);
const C={
 paper:'#e8dac3',part:'#d8cec0',ink:'#292936',quiet:'#534655',source:'#265653',sourceLine:'#1f4f50',
 brass:'#d3a270',cream:'#f7e6c7',leather:'#292736',rim:'#74647a',rail:'#ab8c7d',
};
/** Perspective leaves share one room and each retains its own semantic target plane. */
function layout(w,h){
 const stacked=w<592;
 const shape=(x,y,bw,bh,skew)=>({
  x,y,w:bw,h:bh,
  p:(u,v,lift=0)=>{
   const s=.88+.12*v;
   return [x+bw*.5+(u-.5)*bw*s+skew*(v-.48)-lift*.27,y+v*bh-lift];
  }
 });
 return stacked?{
  stacked,master:shape(w*.04,h*.092,w*.92,h*.476,w*.036),
  part:shape(w*.14,h*.652,w*.76,h*.247,-w*.046),
 }:{
  stacked,master:shape(w*.065,h*.157,w*.526,h*.622,w*.048),
  part:shape(w*.649,h*.293,w*.288,h*.519,-w*.05),
 };
}
const center=pts=>[pts.reduce((n,p)=>n+p[0],0)/pts.length,pts.reduce((n,p)=>n+p[1],0)/pts.length];
const rect=(p,x,y,w,h,lift=0)=>[p(x,y,lift),p(x+w,y,lift),p(x+w,y+h,lift),p(x,y+h,lift)];
const determine=view=>{
 const score=view?.score??{},bars=array(score.bars);
 const index=Math.max(0,bars.findIndex(b=>idOf(b.id)===idOf(view?.barId)));
 const b=bars[index]??{id:'—',start:0,end:0,meter:'—'},codes=bars.map(v=>idOf(v.id));
 const start=Number.isInteger(b.start)?b.start:0,end=Number.isInteger(b.end)?b.end:start;
 return {score,bars,b,index,codes,start,end,n:clamp(end-start,0,24)};
};
const uAt=(g,t)=>.112+(t-g.start)*(.852/Math.max(1,g.n));
const midSource=v=>.663+.102*VOICES.indexOf(v);

/** The renderer never consumes grade/answer fields; target coordinates are an authored UI only. */
export function projectPartControls(w,h,view){
 const stage=layout(w,h),g=determine(view),p=stage.master.p,tool=view?.tool;
 const n=Math.max(g.bars.length,1),tabWidth=.932/n,marks=g.bars.map((b,i)=>{
  const quad=rect(p,.035+i*tabWidth,.145,tabWidth-.010,.140);
  return {kind:'bar',id:idOf(b.id),quad,point:center(quad),enabled:true};
 });
 const ticks=Array.from({length:g.n},(_,i)=>{
  const tick=g.start+i,d=.852/g.n,quad=rect(p,uAt(g,tick)+.003,.405,d-.006,.135);
  return {kind:'tick',tick,quad,point:center(quad),enabled:['switch','entry','map'].includes(tool)};
 });
 const sources=[];
 for(const q of array(g.score.sources)){
  if(!VOICES.includes(q.voice)||q.end<=g.start||q.start>=g.end||!g.n||typeof q.id!=='string')continue;
  const x=uAt(g,Math.max(g.start,q.start)),to=uAt(g,Math.min(g.end,q.end)),y=midSource(q.voice)-.034;
  const quad=rect(p,x+.004,y,Math.max(.004,to-x-.008),.068);
  const hit=rect(p,x+.003,y-.006,Math.max(.004,to-x-.006),.08);
  sources.push({kind:'source',id:q.id,voice:q.voice,event:q,quad,hit,point:center(quad),enabled:tool==='cue'});
 }
 return {stage,g,marks,ticks,sources};
}
function poly(ctx,pts,fill,edge=null,width=1){
 ctx.beginPath();for(const [i,v] of pts.entries())i?ctx.lineTo(...v):ctx.moveTo(...v);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke();}
}
const inside=(x,y,pts)=>{
 let sign=0;
 for(let i=0;i<pts.length;i++){
  const a=pts[i],b=pts[(i+1)%pts.length],cross=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
  if(Math.abs(cross)<1e-6)continue;if(sign&&sign!==Math.sign(cross))return false;sign=Math.sign(cross);
 }
 return true;
};
function ink(ctx,s,[x,y],color,px,align='left',max=Infinity){
 ctx.font='700 '+px+'px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;
 if(Number.isFinite(max))ctx.fillText(s,x,y,max);else ctx.fillText(s,x,y);
}
function glow(ctx,w,x,y,shade){
 const r=Math.min(w*.22,215),g=ctx.createRadialGradient(x,y,2,x,y,r);
 g.addColorStop(0,shade);g.addColorStop(1,'#ffc79600');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function room(ctx,w,h,stacked){
 const shade=ctx.createLinearGradient(0,0,0,h);
 shade.addColorStop(0,'#242536');shade.addColorStop(.56,'#363139');shade.addColorStop(1,'#232935');
 ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 poly(ctx,[[w*.022,h*.79],[w*.978,h*.79],[w*.88,h*.13],[w*.12,h*.13]],'#413743','#755f6d',.95);
 for(let i=1;i<26;i++){
  const x=i/26;
  poly(ctx,[[w*(.12+.76*x),h*.13],[w*(.02+.96*x),h*.79]],null,'#9a788735',.65);
 }
 glow(ctx,w,w*.33,h*.19,'#f7bc854f');glow(ctx,w,w*.75,h*(stacked?.58:.28),'#9ecdb933');
 poly(ctx,[[0,h*.93],[w,h*.91],[w,h],[0,h]],'#272833','#62515b');
}
function stand(ctx,s,page,letter,small){
 const p=page.p,j=small?5:7,edge=s?'#ab7567':'#777f8e';
 const [x,y]=p(.5,.94),floor=y+(small?23:42);
 poly(ctx,[[x-9,y],[x+10,y],[x+9,floor],[x-5,floor]],'#544752','#97808d');
 poly(ctx,[[x-6,floor-1],[x+7,floor-1],[x+21,floor+5],[x-21,floor+5]],'#73575d','#af8a81');
 poly(ctx,rect(p,-.029,-.033,1.058,1.085,-j),'#4d3d4f',edge,1.55);
 poly(ctx,rect(p,-.029,-.033,1.058,1.085),s?'#745154':'#514b60',edge,1.25);
 poly(ctx,rect(p,-.009,.013,1.018,1.009,-2),s?'#b28572':'#a78d84',edge);
 const g=ctx.createLinearGradient(page.x,page.y,page.x+page.w,page.y+page.h);
 g.addColorStop(0,s?'#f2e1c3':'#efe0c9');g.addColorStop(1,s?'#cbbfaf':'#dcd1c3');
 poly(ctx,rect(p,0,0,1,1),g,'#fbebcd',.9);
 poly(ctx,rect(p,s?.061:.055,-.014,.17,.063,2),s?'#9a573e':'#645563',s?'#e8b181':'#ad9eac');
 ink(ctx,letter,p(s?.145:.14,.015,3),'#fff0cd',small?7.8:9,'center');
}
function mast(ctx,o,view){
 const {stage,g,marks,ticks,sources}=o,{p,w}=stage.master,small=stage.stacked,fs=small?9.4:11.9;
 const draft=view?.draft??{},pending=view?.pending??{};
 ink(ctx,'固定总谱',p(.035,.074),C.ink,small?11.4:15);
 const printed=(g.b.meter==='pickup'?'弱起':String(g.b.meter??''))+(g.b.mark?' · 排练 '+g.b.mark:'');
 ink(ctx,printed,p(.964,.075),C.quiet,fs,'right',w*.60);
 for(const b of marks){
  const cur=b.id===idOf(g.b.id),pendingRest=view?.tool==='rest'&&pending.restFrom!==undefined&&b.id===idOf(pending.restFrom);
  poly(ctx,b.quad,cur?'#354d53':pendingRest?'#c49a77':'#c9b7ad',cur?'#273c41':'#9c807e',cur?1.35:.75);
  const q=g.bars.find(x=>idOf(x.id)===b.id);
  ink(ctx,q?.meter==='pickup'?'弱起':b.id,b.point,cur?'#faf0d6':C.ink,small?9:11,'center');
  const [left,top]=b.quad[0],[right,rise]=b.quad[1],cap=small?7:10;
  // Rehearsal letters are printed barriers on every tab, even when not selected.
  if(q?.mark){
   poly(ctx,[[right-cap-3,rise-4],[right-1,rise-4],[right-1,rise+cap],[right-cap-3,rise+cap]],'#8c5b48','#f3cc9a',.6);
   ink(ctx,String(q.mark),[right-cap*.5-1.5,rise+cap*.2],'#fff0d6',small?7.2:8.8,'center',cap);
  }
  if(pendingRest){
   poly(ctx,[[left+2,top+6],[left+2,top-2],[left+8,top-2],[left+8,top+6]],null,'#aa774d',small?1.45:1.9);
  }
 }
 poly(ctx,[p(.022,.322),p(.976,.322)],null,'#a58d82',.85);
 const n=clamp(g.n,0,24);
 for(let i=0;i<=n;i++){
  const x=uAt(g,g.start+i);poly(ctx,[p(x,.405),p(x,.928)],null,i%2===0?'#7d746960':'#9e8c8155',.65);
 }
 for(const [row,k] of [['本',.592],...VOICES.map(v=>[GLYPH[v],midSource(v)])]){
  ink(ctx,row,p(.033,k),C.quiet,fs,'center');poly(ctx,[p(.092,k+.043),p(.969,k+.043)],null,'#977f735f',.72);
 }
 const d=.852/Math.max(n,1),cur=['map','switch','entry'].includes(view?.tool)&&typeof pending.tick==='number'?pending.tick:null;
 for(const t of ticks){
  const focused=cur===t.tick;
  poly(ctx,t.quad,focused?'#805039':t.enabled?'#c7b8a7':'#d5c5ae',focused?'#623e39':'#a89281',focused?1.1:.66);
  ink(ctx,'+'+(t.tick-g.start),t.point,focused?'#fff1da':C.ink,small?8.6:10,'center',Math.max(8,w*d*.86));
 }
 const meterBar=g.bars[g.index-1]?.meter,barLine=(g.b.mark||meterBar!==undefined&&g.b.meter!==meterBar);
 if(barLine&&n){
  const x=uAt(g,g.start);
  poly(ctx,[p(x,.318),p(x,.925)],null,'#915e4b',1.7);
  poly(ctx,[p(x+.010,.318),p(x+.010,.925)],null,'#915e4b',.83);
 }
 for(const q of array(g.score.own)){
  if(!n||q.end<=g.start||q.start>=g.end)continue;
  const a=uAt(g,Math.max(q.start,g.start)),b=uAt(g,Math.min(q.end,g.end));
  const box=rect(p,a+.004,.562,Math.max(.005,b-a-.008),.055);
  poly(ctx,box,'#605368','#464050',.7);
  const span=Math.abs(box[1][0]-box[0][0]);
  if(span>17)ink(ctx,pitch(q.sounding),center(box),'#fff1d6',small?7.6:9.4,'center',span-2);
 }
 const picked=new Set(array(draft.cueIds));
 for(const q of sources){
  poly(ctx,q.quad,'#7e9d91',C.sourceLine,.87);
  const focused=view?.tool==='cue'&&pending.sourceId===q.id;
  if(focused||picked.has(q.id))poly(ctx,q.quad,null,focused?'#855742':'#663e36',1.45);
  const span=Math.abs(q.quad[1][0]-q.quad[0][0]);
  if(span>17)ink(ctx,pitch(q.event.sounding),q.point,'#17292b',small?7.8:9.3,'center',span-2);
 }
 const rest=array(draft.restGroups).find(r=>{
  const a=g.codes.indexOf(idOf(r.first)),b=g.codes.indexOf(idOf(r.last));return a>=0&&b>=a&&g.index>=a&&g.index<=b;
 });
 if(rest&&n){
  const a=uAt(g,g.start),b=uAt(g,g.end);
  poly(ctx,[p(a,.969),p(a,.939),p(a,.968),p(b,.968),p(b,.939)],null,'#774d4b',1.45);
 }
 const swap=draft.switch;
 if(swap&&n&&Number.isFinite(swap.start)&&Number.isFinite(swap.length)&&swap.length>0){
  const a=Math.max(g.start,swap.start),b=Math.min(g.end,swap.start+swap.length);
  if(b>a)poly(ctx,[p(uAt(g,a),.362),p(uAt(g,a),.334),p(uAt(g,a),.365),p(uAt(g,b),.365),p(uAt(g,b),.334)],null,'#805944',1.35);
 }
 if(Number.isFinite(draft.entranceAt)&&draft.entranceAt>=g.start&&draft.entranceAt<g.end){
  const x=uAt(g,draft.entranceAt+.43);
  poly(ctx,[p(x-.012,.548),p(x+.012,.548),p(x,.564)],'#704b69','#543547',.67);
 }
 if(Number.isFinite(view?.playingTick)&&view.playingTick>=g.start&&view.playingTick<g.end){
  const x=uAt(g,view.playingTick);
  poly(ctx,[p(x,.39),p(x,.927)],null,'#255a52',1.75);
 }
}
function leaf(ctx,o,view){
 const {stage,g}=o,{p,w}=stage.part,small=stage.stacked,fs=small?8.7:10.7,d=view?.draft??{};
 const map=array(d.map),clips=array(d.restGroups),ids=array(d.cueIds),written=array(d.written);
 const labels=ids.map(i=>array(g.score.sources).find(v=>v.id===i)).filter(Boolean).map(v=>{
  const bar=g.bars.find(b=>b.start<=v.start&&v.start<b.end);
  return (NAME[v.voice]??v.voice)+(bar?' '+(bar.meter==='pickup'?'弱起':bar.id)+' +'+(v.start-bar.start):'');
 });
 const textRows=[
  ['时间图',map.length?map.length+' / '+g.bars.length+' 小节已夹入':'未夹入'],
  ['休止夹',clips.length?clips.map(v=>v.first===v.last?String(v.first):v.first+'–'+v.last).join('、'):'未夹入'],
  ['提示・不发声',labels.length?labels.join('、'):'未引用来源'],
  ['换管',d.switch&&Number.isFinite(d.switch.start)?d.switch.start+'–'+(d.switch.start+Number(d.switch.length||0))+' · '+(NAME[d.switch.instrument]??'未定乐器'):'未标注'],
  ['本席回场',Number.isFinite(d.entranceAt)?'格 '+d.entranceAt+(written.length?' · '+written.map(v=>pitch(v.midi)).join('、'):''):'未标注'],
 ];
 ink(ctx,'我的分谱夹',p(.047,.136),C.ink,small?11:15);
 const y0=small?.303:.331,step=small?.140:.128;
 for(const [i,[k,v]] of textRows.entries()){
  const y=y0+i*step;
  poly(ctx,[p(.044,y+.061),p(.958,y+.061)],null,'#9582768c',.63);
  ink(ctx,k,p(.046,y),C.quiet,fs,'left',w*.33);
  ink(ctx,v,p(.437,y),C.ink,fs,'left',w*.48);
 }
 const connect=o.sources.find(v=>ids.includes(v.id));
 if(connect){
  const a=connect.point,b=p(.017,y0+2*step);
  const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2+(small?7:-20);
  ctx.save();ctx.setLineDash([3,4]);poly(ctx,[a,P(x,y),b],null,'#cdb08b',1.44);ctx.restore();
  ctx.beginPath();ctx.arc(...b,2.6,0,Math.PI*2);ctx.fillStyle='#b78c64';ctx.fill();
 }
}
export function mountPartPrep(canvas,{onPick=()=>{},onStep=()=>{}}={}){
 let ctx;
 try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native surface remains */}
 if(!ctx){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';let view=null,suspended=false,dead=false,press=null;
 const win=canvas.ownerDocument.defaultView;
 function render(next=view){
  view=next;if(!next||suspended||dead||canvas.hidden)return;
  const {width:w,height:h}=canvas.getBoundingClientRect();if(w<=1||h<=1)return;
  const d=Math.min(win.devicePixelRatio||1,2,1700/w),bw=Math.round(w*d),bh=Math.round(h*d);
  if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
  ctx.setTransform(bw/w,0,0,bh/h,0,0);
  const o=projectPartControls(w,h,next);
  room(ctx,w,h,o.stage.stacked);
  stand(ctx,false,o.stage.master,'锁定',o.stage.stacked);
  stand(ctx,true,o.stage.part,'草稿',o.stage.stacked);
  mast(ctx,o,next);leaf(ctx,o,next);
 }
 const select=e=>{
  if(!view||suspended||dead)return null;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const a=projectPartControls(r.width,r.height,view);
  const hit=[...a.marks,...a.sources,...a.ticks].find(v=>v.enabled&&inside(x,y,v.hit??v.quad));
  if(!hit)return null;
  return hit.kind==='tick'?{kind:'tick',tick:hit.tick}:{kind:hit.kind,id:hit.id};
 };
 const cancel=()=>{press=null;};
 const equals=(a,b)=>a?.kind===b?.kind&&(a?.kind==='tick'?a.tick===b?.tick:a?.id===b?.id);
 const down=e=>{
  press=null;if(e.isPrimary===false||e.button!==0)return;
  const target=select(e);if(target)press={target,id:e.pointerId,x:e.clientX,y:e.clientY};
 };
 const delta=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y);
 const move=e=>{if(press?.id===e.pointerId&&delta(e)>10)cancel();};
 const up=e=>{
  if(press?.id!==e.pointerId)return;
  const target=delta(e)<=10?select(e):null,prior=press.target;cancel();
  if(target&&equals(prior,target))onPick(target);
 };
 const key=e=>{
  if(suspended||dead||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();onStep(e.key==='ArrowLeft'?-1:1);
 };
 const events=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancel],['pointerleave',cancel],['keydown',key]];
 for(const [name,f] of events)canvas.addEventListener(name,f);
 let observer=null;
 const resize=()=>render();
 if(win.ResizeObserver){observer=new win.ResizeObserver(resize);observer.observe(canvas);}
 else win.addEventListener('resize',resize);
 return {
  render,suspend(){suspended=true;cancel();},
  resume(){suspended=false;render();},
  dispose(){dead=true;cancel();observer?.disconnect();win.removeEventListener('resize',resize);
   for(const [name,f] of events)canvas.removeEventListener(name,f);
  }
 };
}
