import {auditionPlan} from './school-choir-release-room-model.js';

const parts=['a','b'],fields=['closure','release'];
const ink={a:'#a9dfce',b:'#dfc6ed',cue:'#f9d297',closure:'#bee5d7',release:'#f7ca92'};
const label={a:'甲声部',b:'乙声部',closure:'元音截止',release:'收声标记',all:'两排与下句','a-next':'甲与下句','b-next':'乙与下句'};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function hitBox(kind,value,left,top,w,h=44){return {kind,value,left,top,right:left+w,bottom:top+h,w,h,x:left+w/2,y:top+h/2};}
export function projectSchoolChoirReleaseRoom(w,h,study,view={}){
 if(!study||!Number.isFinite(w)||!Number.isFinite(h))return null;
 const section=parts.includes(view.section)?view.section:'a',field=fields.includes(view.field)?view.field:'closure',targets=[];
 if(w>=216&&h>=416){
  const sz=Math.min(160,w*.39),belt=Math.min(158,(w-32)/2);
  targets.push(hitBox('section','b',w*.69-sz/2,66,sz),hitBox('section','a',w*.30-sz/2,123,sz));
  targets.push(hitBox('field','closure',w*.25-belt/2,195,belt),hitBox('field','release',w*.75-belt/2,195,belt));
 }
 const options=study.sections.flatMap(s=>[...s.closureOptions,...s.releaseOptions]);
 const start=clamp(Math.min(...options)-3,0,study.totalTicks),end=clamp(Math.max(study.next.endTick,...options)+2,start+1,study.totalTicks);
 return {w,h,section,field,targets,rail:{left:40,right:w-15,top:251,detail:306,bottom:h-12,start,end,total:study.totalTicks}};
}
export function hitSchoolChoirReleaseRoom(p,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p?.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
function fill(c,x,y,w,h,col,edge){if(w<=0||h<=0)return;if(col){c.fillStyle=col;c.fillRect(x,y,w,h);}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function line(c,ps,col,width=1){c.beginPath();c.moveTo(...ps[0]);for(const a of ps.slice(1))c.lineTo(...a);c.strokeStyle=col;c.lineWidth=width;c.stroke();}
function poly(c,ps,col,edge){c.beginPath();c.moveTo(...ps[0]);for(const a of ps.slice(1))c.lineTo(...a);c.closePath();c.fillStyle=col;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function text(c,s,x,y,col='#f6e8d8',size=11,align='left',weight=650){c.font=weight+' '+size+'px system-ui,sans-serif';c.fillStyle=col;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);}
function circle(c,x,y,r,col,edge){c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(col){c.fillStyle=col;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function lamp(c,x,y,r,col){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'#32324000');fill(c,x-r,y-r,2*r,2*r,g);}
function backdrop(c,p,study){
 const {w,h}=p,mid=w*.51,roof=study.id==='transfer'?'#263a51':'#493542',gold='#be9b77',shadow='#282b37';
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,roof);sky.addColorStop(.47,study.id==='transfer'?'#446273':'#695052');sky.addColorStop(1,'#2b3743');fill(c,0,0,w,h,sky);
 lamp(c,mid,71,Math.min(w*.4,190),study.id==='transfer'?'#9bb9d449':'#ecb18051');
 for(let i=0;i<=10;i++){const a=(i/10-.5)*w;line(c,[[mid+a,1],[mid+a*.54,74]],i%2?'#b3a39061':'#e5b99171',i%2?1:1.7);}
 poly(c,[[mid-w*.24,76],[mid+w*.22,76],[w-3,245],[4,245]],study.id==='transfer'?'#46585c':'#615249',gold);
 for(let i=0;i<=8;i++){const a=(i/8-.5)*w;line(c,[[mid+a*.48,76],[mid+a,245]],i%4?'#a9958173':'#cfb58b',i%4?.75:1.25);}
 for(const k of [.10,.22,.38,.58,.80,.98]){const y=76+169*k,a=w*(.21+.28*k);line(c,[[mid-a,y],[mid+a,y]],'#9e96877c');}
 for(const t of p.targets.filter(q=>q.kind==='section')){
  const b=t.value==='b',x=t.x,top=t.top-19,span=t.w/2+8,deep=b?9:16;
  poly(c,[[x-span,top+22],[x+span,top+22],[x+span+deep,top+59],[x-span-deep,top+59]],b?'#423b55':'#374e53',ink[t.value]+'b8');
  poly(c,[[x-span-deep,top+59],[x+span+deep,top+59],[x+span+deep,top+67],[x-span-deep,top+67]],shadow,gold);
  for(const k of [-.61,0,.61]){
   const xx=x+k*span;line(c,[[xx,top+8],[xx,top+34]],'#d3b896',1.6);
   poly(c,[[xx-8,top+5],[xx+8,top+5],[xx+7,top-6],[xx-7,top-6]],b?'#8e7794':'#738a82',ink[t.value]+'b0');
  }
 }
 const doorway={x:w*.75,y:156,r:Math.min(49,w*.111)};
 line(c,[[doorway.x-doorway.r,doorway.y+24],[doorway.x-doorway.r,doorway.y-12],[doorway.x,doorway.y-22],[doorway.x+doorway.r,doorway.y-12],[doorway.x+doorway.r,doorway.y+24]],gold,2.6);
 fill(c,doorway.x-doorway.r+3,doorway.y+17,doorway.r*2-6,4,'#947960');
 fill(c,9,248,w-18,h-257,'#2b3946','#9a857a');
 return doorway;
}
const backgrounds=new WeakMap(),draftPlans=new WeakMap();
function scenery(c,p,study){
 const {w,h}=p,d=Math.min(1.5,Math.max(1,c.getTransform?.().a||1));
 if(!c.canvas||typeof document==='undefined'||Math.ceil(w*d)*Math.ceil(h*d)>980000)return backdrop(c,p,study);
 let b=backgrounds.get(c.canvas);
 if(!b||b.w!==w||b.h!==h||b.d!==d||b.id!==study.id){
  const bitmap=document.createElement('canvas');bitmap.width=Math.ceil(w*d);bitmap.height=Math.ceil(h*d);
  const out=bitmap.getContext('2d');if(!out)return backdrop(c,p,study);
  out.scale(d,d);b={w,h,d,id:study.id,bitmap,doorway:backdrop(out,p,study)};backgrounds.set(c.canvas,b);
 }
 c.drawImage(b.bitmap,0,0,w*d,h*d,0,0,w,h);return b.doorway;
}
function authored(study,draft){
 if(!draft||typeof draft!=='object')return null;
 const current=draftPlans.get(draft);if(current?.id===study.id)return current.plan;
 const plan=auditionPlan(study.id,draft,{version:'draft',scope:'all'});draftPlans.set(draft,{id:study.id,plan});return plan;
}
function accepted(study,play){
 const plan=play?.plan,elapsed=play?.elapsedMs;
 if(!plan||plan.id!==study.id||!['before','draft'].includes(plan.version)||!study.scopes.includes(plan.scope)||!Array.isArray(plan.events)||!Number.isFinite(elapsed))return null;
 if(elapsed>=plan.durationMs&&(!play.completed||elapsed!==plan.durationMs))return null;
 const active=play.visual===true||play.completed||elapsed<0?[]:plan.events.filter(e=>e.startMs<=elapsed&&elapsed<e.endMs);
 return {plan,elapsed,active,visual:play.visual===true,completed:play.completed===true};
}
const validEvent=e=>e&&['a','b','cue'].includes(e.section)&&typeof e.role==='string'&&
 Number.isFinite(e.startMs)&&Number.isFinite(e.endMs)&&e.endMs>e.startMs;
function pulseDiamond(c,x,y,color,bright){
 poly(c,[[x,y-4],[x+4,y],[x,y+4],[x-4,y]],bright?'#ffeac2':'#293947',color);
}
function timeRulers(c,p,study,plan,run,reduced){
 const q=p.rail,{left,right,total,start,end}=q,dx=right-left,x0=t=>left+dx*clamp(t,0,total)/total,
  x=t=>left+dx*clamp((t-start)/(end-start),0,1),tempo=study.tickMs;
 const events=Array.isArray(plan?.events)?plan.events.filter(validEvent):[];
 const sy={a:273,b:281,cue:289},yy={a:343,b:369,cue:395};
 text(c,'全句',14,259,'#ead4bf',10.5);text(c,'0',left,259,'#ead4bf',9.4,'center');text(c,String(total),right,259,'#ead4bf',9.4,'center');
 for(const [i,y] of Object.entries(sy)){fill(c,left,y-2,dx,4,'#4b5b66');text(c,i==='a'?'甲':i==='b'?'乙':'下',18,y,'#dbcbb8',8.9,'center');}
 fill(c,x0(start),269,x0(end)-x0(start),24,'#ead3a222','#b3a17a8a');
 for(const e of events){const l=x0(e.startMs/tempo),r=x0(e.endMs/tempo),y=sy[e.section];
  if(e.role==='release-marker')line(c,[[l,y-3],[l,y+3]],ink.release,1);
  else if(r>l)fill(c,l,y-1.5,r-l,3,ink[e.section]);
 }
 text(c,'句尾展开',14,q.detail,'#f7d6a7',10.5);text(c,start+'–'+end+' 格',p.w-15,q.detail,'#e5d3be',10.3,'right');
 const loY=q.detail+21,hiY=Math.min(q.bottom-8,407),step=Math.max(2,Math.ceil((end-start)*21/dx));
 for(let k=start;k<=end;k++){
  const a=x(k),key=k===start||k===end||(k%step===0&&k-start>=step*.7&&end-k>=step*.7);
  line(c,[[a,loY],[a,hiY]],key?'#8995998f':'#75838e58',key?.82:.5);
  if(key)text(c,String(k),a,q.detail+12,'#eadcc5',9.1,'center');
 }
 for(const [id,y] of Object.entries(yy)){
  fill(c,left,y-7,dx,14,id==='a'?'#36505b':id==='b'?'#51455c':'#414c55');
  text(c,id==='a'?'甲':id==='b'?'乙':'下句',14,y,ink[id],9.4);
 }
 for(const s of study.sections){const a=x(s.writtenReleaseTick),y=yy[s.id];
  c.save();c.setLineDash?.([1.5,2]);line(c,[[a,y-10],[a,y+10]],'#edca90',1);c.restore();
 }
 const nc=x(study.next.atTick),ne=x(study.next.endTick),ny=yy.cue;
 fill(c,nc,ny-4,ne-nc,8,null,'#ead2a2');
 const voiceEnd=new Map(study.sections.map(s=>[s.id,s.notes.at(-1).id]));
 for(const e of events){
  const startTick=e.startMs/tempo,endTick=e.endMs/tempo;
  if(endTick<=start||startTick>=end)continue;
  const a=x(startTick),b=x(endTick),y=yy[e.section],hot=run?.active.includes(e);
  if(e.role==='release-marker'){
   if(b>a)fill(c,a,y+4,b-a,2.5,hot?'#fff2cc':ink.release);
   pulseDiamond(c,a,y+5,'#f7c992',hot);
  }else if(e.role==='vowel-tone'||e.role==='next-entry'){
   if(b>a)fill(c,a,y-2,b-a,4.5,hot?'#fff2cc':ink[e.section]);
   if(e.role==='vowel-tone'&&voiceEnd.get(e.section)===e.id&&endTick>=start&&endTick<=end)circle(c,b,y,2.15,hot?'#fff3da':'#293947',ink[e.section]);
  }
 }
 if(run&&!run.completed&&run.elapsed>=0){
  const tick=run.elapsed/tempo,shown=reduced?Math.floor(tick):tick,cx=x0(shown);
  line(c,[[cx,266],[cx,292]],'#fff1cf',1.4);
  if(shown>=start&&shown<=end){const a=x(shown);line(c,[[a,loY],[a,hiY]],'#fff1cf',1.4);}
 }
}
export function drawSchoolChoirReleaseRoom(c,p,study,view={}){
 if(!c||!p||!study||!p.targets.length)return p;
 c.save();const arch=scenery(c,p,study),run=accepted(study,view.play),plan=run?.plan??authored(study,view.draft);
 const head=run?(run.completed?'上次呈现 · ':run.elapsed<0?'待起音 · ':run.visual?'静默 · ':'试听 · ')+(plan.version==='before'?'原稿':'当前稿'):'已写入时间';
 text(c,'双排合唱',12,19,'#f4d4ad',11.5);text(c,head,p.w-12,19,'#f2e3d0',10.5,'right');
 const next=run?.active.some(e=>e.section==='cue'&&e.role==='next-entry');
 if(next)lamp(c,arch.x,arch.y-4,Math.min(35,p.w*.14),'#f7cd84ac');
 text(c,'固定下句',arch.x,arch.y-2,next?'#fff4d7':'#efd5ae',11,'center');
 for(const t of p.targets){
  const desk=t.kind==='section',sel=t.value===(desk?p.section:p.field),color=ink[t.value];
  const voice=desk&&run?.active.some(e=>e.section===t.value&&e.role==='vowel-tone');
  const cue=desk&&run?.active.some(e=>e.section===t.value&&e.role==='release-marker');
  const partActive=!desk&&run?.active.some(e=>e.section===p.section&&e.role===(t.value==='closure'?'vowel-tone':'release-marker'));
  fill(c,t.left,t.top,t.w,t.h,sel?color:'#2c3e4c',color);
  text(c,label[t.value],t.x,t.y-5,sel?'#263d46':color,13,'center',770);
  const sub=desk?(voice?'元音有声':cue?'收声提示':t.value==='a'?'前排':'后排'):
   t.value==='closure'?(partActive?'所选声部仍响':'圆点为有声终点'):(partActive?'所选声部提示':'菱形为短提示');
  text(c,sub,t.x,t.y+11,sel?'#3e4d54':'#f0dfd1',9.2,'center');
  if(voice)circle(c,t.right-8,t.top+7,2.8,'#ffe6ad');
  if(cue)pulseDiamond(c,t.right-8,t.top+7,'#ffe1a4',true);
 }
 timeRulers(c,p,study,plan,run,view.reducedMotion);c.restore();return p;
}
