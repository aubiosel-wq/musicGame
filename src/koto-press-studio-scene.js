// Deliberately unwarped teaching clock underneath a projected instrument surface.
import {kotoPressPitchAt} from './koto-press-studio-audio.js';
export const KOTO_PRESS_BANK_SIZE=4;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const target=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
export function projectKotoPress(w,h,view={}){
 const s=view.study??{},rows=(s.strings??[]).slice(KOTO_PRESS_BANK_SIZE*(view.stringBank??0),KOTO_PRESS_BANK_SIZE*((view.stringBank??0)+1));
 const startList=view.rail==='repluck'?s.repluckSlots:s.pressSlots;
 const times=(startList??[]).slice(KOTO_PRESS_BANK_SIZE*(view.timeBank??0),KOTO_PRESS_BANK_SIZE*((view.timeBank??0)+1));
 const strings=rows.map((r,i)=>{
  const y=105+i*51,lean=i*4,plate=w*.165+lean,bx=w*.50+lean,ex=w*.90+lean*.22;
  return {...target('string',r.id,plate,y,50,44),note:r,pressX:w*.297+lean,bridgeX:bx,endX:ex};
 });
 const ticks=times.map((t,i)=>target('tick',t,times.length===1?w/2:24+(w-48)*i/(times.length-1),h-46));
 const left=25,right=w-19,tickX=t=>left+(right-left)*t/Math.max(1,s.totalTicks??22);
 return {w,h,targets:[...strings,...ticks],strings,ticks,left,right,tickX,clockTop:h-167,clockBottom:h-93};
}
export function hitKotoPress(p,x,y){return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom);}
function poly(c,points,fill,stroke){
 c.beginPath();c.moveTo(...points[0]);for(const v of points.slice(1))c.lineTo(...v);
 c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function line(c,x,y,X,Y,color,width=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function label(c,s,x,y,ink='#fff0cf',size=11,align='center',weight=650){
 c.fillStyle=ink;c.textAlign=align;c.font=weight+' '+size+'px system-ui,sans-serif';c.fillText(s,x,y);
}
function chip(c,t,copy,select,color){
 c.fillStyle=select?'#f2c38c':'#46515b';c.strokeStyle=select?'#ffe0b0':'#ad998f';c.lineWidth=select?1.8:1;
 c.beginPath();c.roundRect(t.left,t.top,t.w,t.h,7);c.fill();c.stroke();
 label(c,copy,t.x,t.y+4,select?'#372d3d':color,12);
}
function body(c,w){
 const g=c.createLinearGradient(0,68,w,290);g.addColorStop(0,'#684639');g.addColorStop(.43,'#8a6048');g.addColorStop(.78,'#6b4740');g.addColorStop(1,'#49323d');
 poly(c,[[w*.055,74],[w*.886,69],[w*.98,259],[w*.104,282]],g,'#e0ae80');
 poly(c,[[w*.104,282],[w*.98,259],[w*.972,273],[w*.123,293]],'#3b2a33','#a77666');
 for(let i=0;i<28;i++){
  const y=79+i*7.1,edge=i/28;
  c.beginPath();c.moveTo(w*(.063+edge*.046),y);
  c.bezierCurveTo(w*.32,y-7+(i%5),w*.57,y+6-(i%4),w*(.892+edge*.085),y-edge*13);
  c.strokeStyle=i%4?'#d3a47725':'#f4b57a55';c.lineWidth=i%4?.6:1.1;c.stroke();
 }
 for(const x of [w*.117,w*.887])line(c,x,81,x+w*.04,266,'#e0a07138',2);
}
function pressure(c,s,t,press,active){
 const frac=press?.string===s.note.id?
  t===null?.6:t<press.startTick||t>=press.releaseTick?0:Math.min(1,(t-press.startTick)/(press.reachTick-press.startTick)):0;
 const a=s.x+22,b=s.bridgeX,y=s.y,sw=s.pressX,drop=(press?.cents??0)/200*18*frac;
 c.beginPath();c.moveTo(a,y);c.quadraticCurveTo(sw,y+drop,b,y);
 c.strokeStyle=frac>0?'#ffd290':'#e4b89d';c.lineWidth=frac>0?2.6:1.2;c.stroke();
 if(frac>0){
  c.beginPath();c.ellipse(sw,y+drop*.49,8,4,0,0,2*Math.PI);c.fillStyle='#f4c17d68';c.fill();
  line(c,sw,y-10,sw,y-3+drop*.5,'#ffcd91',1.6);
 }
 if(active){
  const glow=c.createLinearGradient(b,y,s.endX,y);glow.addColorStop(0,'#fff0bc');glow.addColorStop(.5,'#abf3de');glow.addColorStop(1,'#e5e4bf');
  c.beginPath();c.moveTo(b,y);
  for(let i=1;i<=16;i++){
   const u=i/16,amplitude=2.9*Math.sin(Math.PI*u),osc=Math.sin(u*16+active.at/23+active.pitch.cents*.014);
   c.lineTo(b+(s.endX-b)*u,y+amplitude*osc);
  }
  c.strokeStyle=glow;c.lineWidth=2.7;c.stroke();
 }else line(c,b,y,s.endX,y,'#ece3d0',1.1);
 poly(c,[[b-7,y+10],[b-2,y-7],[b+5,y-7],[b+11,y+10]],'#b98b66','#f2c9a4');
 poly(c,[[b-2,y-7],[b+5,y-7],[b+8,y-4],[b,y-4]],'#e1b894','#fff0cf');
}
export function drawKotoPress(c,p,v){
 const {w,h,strings,ticks,tickX}=p,s=v.study;
 const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#352933');bg.addColorStop(.59,'#633f36');bg.addColorStop(1,'#282f40');c.fillStyle=bg;c.fillRect(0,0,w,h);
 const rim=c.createRadialGradient(w*.49,147,0,w*.49,147,w*.75);rim.addColorStop(0,'#efb98028');rim.addColorStop(1,'#b0989000');c.fillStyle=rim;c.fillRect(0,0,w,312);
 label(c,'木台近景 / 13 弦中当前放大 '+(strings[0]?.note.id??'')+'–'+(strings.at(-1)?.note.id??''),w/2,24,'#ffe0b5',11);
 label(c,'押手侧',w*.24,51,'#ffcf9e');label(c,'固定筝柱',w*.51,51,'#f4dbb9');label(c,'发声侧',w*.78,51,'#c3f1df');
 body(c,w);
 const ms=Number.isFinite(v.playMs)?v.playMs:null,events=v.plan?.events??[],press=v.plan?.press??null,t=ms===null?null:ms/s.tickMs;
 for(const row of strings){
  const playing=ms===null?null:events.find(e=>e.string===row.note.id&&e.atMs<=ms&&ms<e.atMs+e.durationMs);
  const pitch=playing?kotoPressPitchAt(playing,ms):null;
  pressure(c,row,t,press,pitch?{at:ms,pitch}:null);
  chip(c,row,row.note.id+' · '+row.note.label,v.selectedString===row.note.id,'#f5ead6');
  label(c,pitch?Math.round(pitch.hz)+' Hz':row.note.pitch,row.endX-2,row.y-9,pitch?'#d7fff0':'#fff1dd',10,'right');
 }
 const y0=p.clockTop,y1=p.clockBottom,cy=c.createLinearGradient(0,y0,0,y1+13);cy.addColorStop(0,'#303f4d');cy.addColorStop(1,'#253743');c.fillStyle=cy;c.fillRect(0,y0,w,y1-y0+9);
 label(c,'拨弦不移动 · '+(v.mode==='fixed'?'固定谱面':'方案 '+String(v.mode).toUpperCase()),p.left,y0+14,'#e7d9c8',10,'left');
 const trackY=y1-13,xn=tickX(s.plucked.startTick),xr=tickX(s.reference.startTick);
 line(c,p.left,trackY,p.right,trackY,'#90a2aa');
 line(c,xn,y0+21,xn,y1+1,'#f3c292',1.5);label(c,'拨 t'+s.plucked.startTick,xn,y1+13,'#ffd5a2',9);
 line(c,xr,y0+21,xr,y1+1,'#a4d9d1',1.3);label(c,'参照 t'+s.reference.startTick,xr,y1+13,'#b7f2dd',9);
 for(const e of events.filter(a=>a.voice==='main')){
  const points=e.knots.map(k=>[tickX(k.atMs/s.tickMs),trackY-k.cents*.115]);
  if(!points.length)continue;
  c.beginPath();c.moveTo(...points[0]);for(const vertex of points.slice(1))c.lineTo(...vertex);
  c.strokeStyle='#c2ede3';c.lineWidth=2.3;c.stroke();
  const [x,y]=points[0];c.beginPath();c.arc(x,y,3,0,2*Math.PI);c.fillStyle='#ffd2a0';c.fill();
 }
 if(press){
  const a=tickX(press.startTick),b=tickX(press.reachTick);c.save();c.setLineDash([3,3]);line(c,a,y0+23,b,y0+23,'#ffcf92',1.4);c.restore();
 }
 if(ms!==null){const play=tickX(clamp(t,0,s.totalTicks));line(c,play,y0+19,play,y1+2,'#fff2b8',1.4);}
 for(const q of ticks)chip(c,q,'t'+q.value,v.selectedTick===q.value,'#f3ece2');
 label(c,(v.rail==='reach'?'到达':v.rail==='repluck'?'另一次拨弦':'押手开始')+' · 预选时点',w/2,h-8,'#f5e2ca',10);
}
