// Post-attempt view only. The caller supplies the sanitized local report after
// a deliberate reveal. This module has no mic, reference audio or RAF access.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const selectionId=s=>typeof s==='object'?s?.id:s;
function asWindow(w,limit){
 if(!w||!Number.isFinite(w.fromMs)||!Number.isFinite(w.toMs)||w.fromMs<0||w.toMs<w.fromMs||w.toMs>limit)return null;
 return {fromMs:w.fromMs,toMs:w.toMs};
}
function box(x,y,w,h){return{x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};}
export function projectSightSingingReview(w,h,review,view={}){
 if(!review)return null;
 const slots=[...(review.notes??[]).map(n=>({...n,kind:'note'})),...(review.rests??[]).map(n=>({...n,kind:'rest'}))]
  .filter(n=>Number.isFinite(n.startMs)&&Number.isFinite(n.endMs)&&n.endMs>n.startMs)
  .sort((a,b)=>a.startMs-b.startMs).map((s,index)=>({...s,index}));
 if(!slots.length)return null;
 const maxWritten=slots.at(-1).endMs;
 const available=Number.isFinite(review.durationMs)?review.durationMs:Number.isFinite(view.durationMs)?view.durationMs:Math.max(3e3,maxWritten);
 const durationMs=Math.max(maxWritten,available);
 const sel=selectionId(view.selectedSlot),slot=slots.find(s=>s.id===sel||s.index===sel)??slots[0];
 const x0=56,x1=w-19,y0=65,y1=109,y2=137;
 const time=ms=>x0+clamp(ms/durationMs,0,1)*(x1-x0);
 const width=(w-16-(slots.length-1)*4)/slots.length;
 const targets=width>=44?slots.map(s=>({...box(8+width/2+s.index*(width+4),h-28,width,44),kind:'slot',value:s.id,index:s.index,role:s.kind})):[];
 const onset=slot.kind==='note'?asWindow(slot.observedOnset,durationMs):null;
 const release=slot.kind==='note'?asWindow(slot.observedRelease,durationMs):null;
 const bars={written:{startMs:slot.startMs,endMs:slot.endMs,left:time(slot.startMs),right:time(slot.endMs)},onset:null,release:null};
 if(onset)bars.onset={...onset,left:time(onset.fromMs),right:time(onset.toMs)};
 if(release)bars.release={...release,left:time(release.fromMs),right:time(release.toMs)};
 return {w,h,slots,slot,targets,x0,x1,y0,y1,y2,time,durationMs,bars};
}
export function hitSightSingingReview(p,x,y){
 return p?.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function text(c,t,x,y,size,ink='#f4e9df',align='center',weight=665){
 c.textAlign=align;c.textBaseline='middle';c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=ink;c.fillText(t,x,y);
}
function rect(c,x,y,w,h,r,fill,edge){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=.85;c.stroke();}
}
function line(c,points,ink,width=.75){
 c.beginPath();for(const [i,[x,y]] of points.entries())if(i)c.lineTo(x,y);else c.moveTo(x,y);c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function face(c,points,fill,edge){
 c.beginPath();for(const [i,[x,y]] of points.entries())if(i)c.lineTo(x,y);else c.moveTo(x,y);
 c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=.85;c.stroke();}
}
function boundedMark(c,bar,y,ink,wide){
 if(!bar)return;
 const {left,right}=bar,width=right-left;
 if(width>0){
  c.save();c.beginPath();c.rect(left,y-5,width,10);c.clip();
  c.fillStyle=ink;c.globalAlpha=.28;c.fillRect(left,y-5,width,10);c.globalAlpha=1;
  for(let x=left-9;x<right+7;x+=4.5)line(c,[[x,y+6],[x+8,y-6]],ink,.69);
  c.restore();
 }
 line(c,[[left,y-wide],[left,y+wide]],ink,1.12);
 if(right>left)line(c,[[right,y-wide],[right,y+wide]],ink,1.12);
}
export function drawSightSingingReview(c,p,_review,_view={}){
 if(!p)return;
 const {w,h,slot,x0,x1,y0,y1,y2,durationMs,time,bars}=p;
 const cream='#efd2aa',subtle='#cfc3ce',shadow='#2b2b3c',blue='#a9deea',rose='#dfbccf';
 const grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#3b3b4a');grad.addColorStop(.66,'#293340');grad.addColorStop(1,'#292c40');
 c.fillStyle=grad;c.fillRect(0,0,w,h);
 face(c,[[13,43],[w-13,40],[w-8,h-64],[8,h-62]],'#393b4b','#b08f87');
 face(c,[[8,h-62],[w-8,h-64],[w-12,h-59],[12,h-58]],'#272b3e','#8e7481');
 text(c,'谱段 '+(slot.index+1)+' · '+(slot.kind==='note'?slot.pitch:'休止'),13,21,11.5,cream,'left');
 text(c,'同一时间尺',w-13,21,9.75,subtle,'right');
 if(x1<=x0)return;
 const labels=slot.kind==='rest'?[[y0,'谱面']]:[[y0,'谱面'],[y1,'起音'],[y2,'收音']];
 for(const [y,caption] of labels){
  text(c,caption,x0-9,y,10.3,y===y0?cream:subtle,'right');
  line(c,[[x0,y],[x1,y]],'#c6bbc396',.70);
 }
 const n=4;
 for(let i=0;i<=n;i++){
  const ms=durationMs*i/n,x=time(ms);
  line(c,[[x,y0-14],[x,y2+13]],i===0||i===n?'#ac99a2aa':'#b1a1af77',.62);
  text(c,String(Math.round(ms)),x,y2+24,9,subtle,i===0?'left':i===n?'right':'center');
 }
 const {left,right}=bars.written;
 if(slot.kind==='rest'){
  c.save();c.setLineDash([3,2]);rect(c,left,y0-6,right-left,12,1,null,cream);c.restore();
 }else rect(c,left,y0-5,right-left,10,1,cream,null);
 line(c,[[left,y0-8],[left,y0+8]],cream,1.05);
 line(c,[[right,y0-8],[right,y0+8]],cream,1.05);
 if(slot.kind==='rest'){
  // A rest has an aggregate, never a fabricated continuous microphone span.
  text(c,'观察',x0-9,(y1+y2)/2,10.3,subtle,'right');
  rect(c,x0,y1-11,x1-x0,49,5,shadow,'#a18b9c');
  const count=Number.isInteger(slot.quietFrames)&&Number.isInteger(slot.observedFrames)&&slot.observedFrames>0;
  text(c,count?'安静样本 '+slot.quietFrames+' / '+slot.observedFrames:'没有可靠的安静样本',
    (x0+x1)/2,(y1+y2)/2,10.3,subtle);
 }else {
  if(bars.onset)boundedMark(c,bars.onset,y1,blue,7);
  else text(c,'无可靠边界',(x0+x1)/2,y1,9.5,subtle);
  if(bars.release)boundedMark(c,bars.release,y2,rose,7);
  else text(c,'无可靠边界',(x0+x1)/2,y2,9.5,subtle);
 }
 text(c,'0–'+Math.round(durationMs)+' 毫秒',x1,y2+41,9,subtle,'right');
 for(const t of p.targets){
  const s=p.slots[t.index],picked=s.id===slot.id;
  rect(c,t.left,t.top,t.w,t.h,5,picked?'#e8ccaa':'#41495d',picked?'#ffe3bf':'#aa8b87');
  const ink=picked?'#2e2936':'#fff1e9';
  text(c,'谱段 '+(t.index+1),t.x,t.y-7,9.4,ink);
  text(c,s.kind==='rest'?'休止':s.pitch,t.x,t.y+8,10.5,ink);
 }
}
