// A projected acoustic gate and two mouth *markers*, not an anatomical model.
// The chronometric rail deliberately uses an unwarped horizontal time axis.
import {italianEventKind} from './italian-stop-diction-studio-audio.js';
export const DICTION_BANK_SIZE=4;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const target=(kind,value,x,y,w=44,h=44)=>({kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
export function projectItalianStopDiction(w,h,view={}){
 const s=view.study??{},rail=view.rail==='next'?'next':'cut',slots=rail==='next'?s.onsetSlots:s.endSlots;
 const bank=view.timeBank??0,ticks=(slots??[]).slice(bank*DICTION_BANK_SIZE,(bank+1)*DICTION_BANK_SIZE);
 const stations=[target('rail','cut',w*.18,113,61,46),target('rail','next',w*.82,113,61,46)];
 const release=['one','two'].map((v,i)=>target('release',v,w/2+(i===0?-32:32),217,56,44));
 const clock=ticks.map((t,i)=>target('tick',t,ticks.length===1?w/2:25+(w-50)*i/(ticks.length-1),h-45));
 const left=24,right=w-15,atX=ms=>left+(right-left)*ms/Math.max(1,s.durationMs??1700);
 return {w,h,rail,stations,release,clock,targets:[...stations,...release,...clock],left,right,atX,clockTop:h-168,clockBottom:h-89};
}
export function hitItalianStopDiction(p,x,y){return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom);}
function rect(c,x,y,w,h,fill,stroke,r=5){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function plate(c,t,s,selected){
 rect(c,t.left,t.top,t.w,t.h,selected?'#f2ca91':'#435568',selected?'#ffe2b2':'#9baeb4',7);
 label(c,s,t.x,t.y+4,selected?'#323143':'#fff1dd',11);
}
function label(c,s,x,y,color='#fff0d1',size=11,align='center'){
 c.fillStyle=color;c.font='650 '+size+'px system-ui,sans-serif';c.textAlign=align;c.fillText(s,x,y);
}
function line(c,x,y,X,Y,color,w=1){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
function poly(c,xy,fill,stroke){
 c.beginPath();c.moveTo(...xy[0]);for(const a of xy.slice(1))c.lineTo(...a);
 c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function lamp(c,x,y,active,fill){
 if(active){
  const light=c.createRadialGradient(x,y,2,x,y,22);light.addColorStop(0,fill+'bb');light.addColorStop(1,fill+'00');
  c.fillStyle=light;c.fillRect(x-22,y-22,44,44);
 }
 c.beginPath();c.ellipse(x,y,13,10,0,0,2*Math.PI);c.fillStyle=active?fill:'#3c4c5b';c.fill();c.strokeStyle='#c1b59e';c.stroke();
}
const activeAt=(e,ms)=>Number.isFinite(ms)&&e.atMs<=ms&&ms<e.atMs+e.durationMs;
export function drawItalianStopDiction(c,p,v){
 const {w,h,clockTop,clockBottom,atX}=p,s=v.study,events=v.plan?.events??[],time=v.playMs;
 const room=c.createLinearGradient(0,0,0,h);room.addColorStop(0,'#303846');room.addColorStop(.55,'#39475b');room.addColorStop(1,'#1f3044');c.fillStyle=room;c.fillRect(0,0,w,h);
 const floor=c.createLinearGradient(0,36,0,265);floor.addColorStop(0,'#596061');floor.addColorStop(1,'#303c51');
 poly(c,[[w*.28,48],[w*.72,48],[w-9,267],[8,267]],floor,'#778e92');
 for(let i=0;i<=12;i++)line(c,w*(.27+.038*i),48,w*i/12,265,i%3?'#81939446':'#a1aaa16f');
 for(const f of [.19,.38,.60,.77,.94]){const y=48+217*f,x=w*.28*(1-f);line(c,x,y,w-x,y,'#718d914f');}
 const gateL=w*.34,gateR=w*.66,top=64,base=188,mid=w*.50;
 poly(c,[[gateL-7,base],[gateL,top+22],[mid-18,top],[mid+18,top],[gateR,top+22],[gateR+7,base]],'#344b55','#c2a58d');
 poly(c,[[gateL+7,base-8],[gateL+12,top+29],[mid-12,top+12],[mid+12,top+12],[gateR-12,top+29],[gateR-7,base-8]],'#253847','#9caa9e');
 const voices=events.filter(e=>italianEventKind(e)==='vowel'),bursts=events.filter(e=>italianEventKind(e)==='burst'),pianos=events.filter(e=>italianEventKind(e)==='piano');
 const v1=voices[0],v2=voices[1],firstRelease=bursts[0]?.atMs,end1=v1?v1.atMs+v1.durationMs:null;
 const closed=Number.isFinite(time)&&end1!==null&&Number.isFinite(firstRelease)&&end1<=time&&time<firstRelease;
 const spark=bursts.some(e=>activeAt(e,time)),opening=(gateR-gateL)*.30;
 for(const f of [-1,1]){
  const pillar=mid+f*(closed?3:opening);
  poly(c,f<0?[[gateL+7,base-8],[gateL+12,top+28],[pillar,top+31],[pillar,base-8]]:
    [[pillar,base-8],[pillar,top+31],[gateR-12,top+28],[gateR-7,base-8]],closed?'#736056':'#445864',closed?'#f1c98b':'#839c9c');
  line(c,pillar,top+36,pillar,base-13,closed?'#e9c18f':'#a1a890',2);
 }
 if(spark){c.beginPath();c.arc(mid,141,12,0,2*Math.PI);c.strokeStyle='#fff0b7';c.lineWidth=2.5;c.stroke();}
 label(c,'发声廊 · 闭塞门和固定谱钟',w/2,26,'#ffe1ae',12);
 label(c,closed?'闭塞':spark?'正在释放':'释放门',mid,178,closed||spark?'#ffdfaa':'#d8d9d0',10);
 lamp(c,w*.18,149,activeAt(v1??{},time),'#9ce9dd');lamp(c,w*.82,149,activeAt(v2??{},time),'#efc398');
 for(const t of p.stations)plate(c,t,t.value==='cut'?'前元音':'后元音',v.rail===t.value);
 for(const t of p.release)plate(c,t,t.value==='one'?'一次':'两次',v.release===t.value);
 label(c,'释放次数 · 预选',mid,254,'#efe1c8',10);
 c.fillStyle='#263c4d';c.fillRect(0,clockTop,w,clockBottom-clockTop+9);
 label(c,(v.mode==='fixed'?'固定谱钟':v.mode==='b'?'B · 长闭塞':'A · 短闭塞'),p.left,clockTop+14,'#e4dfcb',10,'left');
 const y=clockBottom-21,py=clockBottom-4;
 line(c,p.left,y,p.right,y,'#9da9a5');line(c,p.left,py,p.right,py,'#778ba4');
 if(end1!==null&&Number.isFinite(firstRelease)&&firstRelease>end1){
  c.fillStyle='#d3aa6a2d';c.fillRect(atX(end1),clockTop+20,atX(firstRelease)-atX(end1),y-clockTop-12);
 }
 const beat=s.vowels?.[1]?.atMs;
 if(Number.isFinite(beat)){const x=atX(beat);line(c,x,clockTop+17,x,clockBottom+3,'#dedbb0',1.45);}
 for(const [i,e] of voices.entries()){
  const x=atX(e.atMs),X=atX(e.atMs+e.durationMs),ink=i===0?'#a5e1d9':'#f3cc97';
  line(c,x,y,X,y,ink,activeAt(e,time)?6:3.8);
  if(X-x>23)label(c,'/'+e.vowel+'/',(x+X)/2,y-7,ink,10);
 }
 for(const e of bursts){
  const x=atX(e.atMs);poly(c,[[x,y-6],[x+4,y],[x,y+6],[x-4,y]],activeAt(e,time)?'#fff4bc':'#e6a877','#5b493d');
 }
 for(const e of pianos){
  const x=atX(e.atMs);rect(c,x-3,py-3,6,6,activeAt(e,time)?'#e4e2ff':'#96add3',null,1);
 }
 if(Number.isFinite(time)){const x=atX(clamp(time,0,s.durationMs));line(c,x,clockTop+18,x,clockBottom+3,'#fff0b5',1.4);}
 for(const t of p.clock)plate(c,t,'t'+t.value,v.selectedTick===t.value);
 label(c,(p.rail==='next'?'下一元音开始':'前元音结束')+' · 预选不写入',mid,h-9,'#f2e2cc',10);
}
