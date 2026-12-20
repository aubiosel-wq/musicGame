const SLOT=['support1','support2','prep','launch'];
const LABEL={support1:'支援一',support2:'支援二',prep:'无声准备',launch:'新段开拍',all:'舞台与乐池',stage:'舞台',pit:'乐池'};
const ANCHOR={line1:'第一句收音',line2:'第二句收音',ready:'台上就绪',pit1:'乐池谱点一',pit2:'乐池谱点二',number:'谱面首拍',absolute:'固定格位'};
const INK={voice:'#ecc7bc',pit:'#afd8c5','pit-fixed':'#a6c8d3','number-melody':'#f5d291','number-bass':'#c9e6b5',ready:'#e2bfbe',prep:'#cabadc',launch:'#f5d29a'};
const clip=(x,l,r)=>Math.max(l,Math.min(r,x));
function box(value,x,top,w,h=44){return {kind:'slot',value,left:x-w/2,right:x+w/2,top,bottom:top+h,x,y:top+h/2,w,h};}
export function projectOperaPitHandoff(w,h,study,view={}){
 if(!study||!Number.isFinite(w)||!Number.isFinite(h))return null;
 const slot=SLOT.includes(view.slot)?view.slot:'support1',targets=[];
 if(w>=216&&h>=442){
  const z=Math.min(151,(w-34)/2);
  for(const [i,id] of SLOT.entries())targets.push(box(id,w*(i%2?.75:.25),i<2?178:121,z));
 }
 return {w,h,slot,targets,rail:{l:46,r:w-14,y:232,bottom:h-11}};
}
export function hitOperaPitHandoff(p,x,y){
 if(!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p?.targets.find(q=>x>=q.left&&x<q.right&&y>=q.top&&y<q.bottom)??null;
}
function rect(c,x,y,w,h,ink,edge){if(w<=0||h<=0)return;if(ink){c.fillStyle=ink;c.fillRect(x,y,w,h);}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function path(c,a){c.beginPath();c.moveTo(...a[0]);for(const p of a.slice(1))c.lineTo(...p);}
function line(c,a,ink,w=1){path(c,a);c.strokeStyle=ink;c.lineWidth=w;c.stroke();}
function polygon(c,a,ink,edge){path(c,a);c.closePath();c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function oval(c,x,y,rx,ry,ink,edge){if(rx<=0||ry<=0)return;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=ink;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function text(c,s,x,y,col='#f6e9d7',size=11,align='left',weight=650){c.font=weight+' '+size+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=col;c.fillText(s,x,y);}
function halo(c,x,y,r,ink){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,'#30354400');rect(c,x-r,y-r,2*r,2*r,g);}
function scenery(c,p,study){
 const {w,h}=p,o=w/2,hold=study.id==='transfer',gold='#bfa281';
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,hold?'#3d3548':'#492c3e');sky.addColorStop(.51,hold?'#555c69':'#62485a');sky.addColorStop(1,'#283746');rect(c,0,0,w,h,sky);
 halo(c,o,56,Math.min(210,w*.41),hold?'#c2bdc14c':'#ddac7b60');
 polygon(c,[[w*.11,29],[w*.89,29],[w*.83,95],[w*.17,95]],hold?'#5b5164':'#614151','#bb9d87');
 for(const side of [-1,1]){
  const left=side<0?w*.08:w*.82,right=side<0?w*.20:w*.94;
  polygon(c,[[left,23],[right,23],[right+side*3,93],[left+side*4,93]],hold?'#776176':'#784958',gold);
  for(let i=1;i<5;i++){const x=left+(right-left)*i/5;line(c,[[x,24],[x+side*2,91]],'#ddbba275',i%2?.75:1.1);}
 }
 polygon(c,[[w*.23,76],[w*.77,76],[w*.94,115],[w*.06,115]],hold?'#67626a':'#815e54',gold);
 polygon(c,[[w*.06,115],[w*.94,115],[w*.94,126],[w*.06,126]],'#3c303b',gold);
 for(let i=0;i<13;i++){const n=i/12;line(c,[[w*(.23+.54*n),76],[w*(.06+.88*n),115]],'#c1a48680',.77);}
 for(const side of [-1,1]){
  const x=o+side*w*.15;oval(c,x,101,Math.min(18,w*.065),4.6,'#e2b685a2','#c9a37d');
  const z=o+side*w*.29;line(c,[[z,75],[z,51]],'#ceb69a',1.3);oval(c,z,49,4.5,3.8,'#edd1a680');
 }
 polygon(c,[[w*.10,145],[w*.90,145],[w-5,223],[5,223]],hold?'#4a5a68':'#48525d',gold);
 for(const k of [.09,.28,.55,.95]){const a=w*(.40+.09*k);line(c,[[o-a,145+78*k],[o+a,145+78*k]],'#bca78d82');}
 for(let i=0;i<11;i++){const n=i/10;line(c,[[w*(.10+.80*n),145],[5+(w-10)*n,223]],'#9ca5a47a',i%5?.7:1.15);}
 const desk={x:o,y:135,w:Math.min(54,w*.165)};
 polygon(c,[[desk.x-desk.w*.68,158],[desk.x+desk.w*.69,158],[desk.x+desk.w*.6,168],[desk.x-desk.w*.60,168]],'#302b3c',gold);
 polygon(c,[[desk.x-desk.w*.56,137],[desk.x+desk.w*.56,137],[desk.x+desk.w*.40,124],[desk.x-desk.w*.40,124]],'#b89164','#f0cda5');
 line(c,[[desk.x,126],[desk.x,135]],'#755f55');
 line(c,[[desk.x-desk.w*.4,138],[desk.x-desk.w*.42,158]],'#d4af88',1.3);line(c,[[desk.x+desk.w*.4,138],[desk.x+desk.w*.42,158]],'#d4af88',1.3);
 for(const t of p.targets.filter(t=>t.value.startsWith('support'))){
  const k=t.w*.43,x=t.x,y=t.top-10;
  polygon(c,[[x-k,y-3],[x+k,y-3],[x+k+5,y+14],[x-k-5,y+14]],'#60736c','#d0b693');
 }
 rect(c,9,229,w-18,h-238,'#303d4c','#a28988');
 return {desk,stage:[o,92],pit:[o,193]};
}
const backplates=new WeakMap();
function backdrop(c,p,study){
 const {w,h}=p,d=Math.min(1.5,Math.max(1,c.getTransform?.().a||1));
 if(!c.canvas||typeof document==='undefined'||Math.ceil(w*d)*Math.ceil(h*d)>980000)return scenery(c,p,study);
 let k=backplates.get(c.canvas);
 if(!k||k.w!==w||k.h!==h||k.d!==d||k.id!==study.id){
  const v=document.createElement('canvas');v.width=Math.ceil(w*d);v.height=Math.ceil(h*d);const q=v.getContext('2d');
  if(!q)return scenery(c,p,study);
  q.scale(d,d);k={w,h,d,id:study.id,v,props:scenery(q,p,study)};backplates.set(c.canvas,k);
 }
 c.drawImage(k.v,0,0,w*d,h*d,0,0,w,h);return k.props;
}
function accepted(study,play){
 const p=play?.plan,t=play?.elapsedMs;
 if(!p||p.id!==study.id||!study.takes.some(q=>q.id===p.take)||!['before','draft'].includes(p.version)||!['stage','pit','all'].includes(p.scope)||!Array.isArray(p.events)||!Array.isArray(p.signals)||!Number.isFinite(t)||t<0||!Number.isFinite(p.durationMs)||p.durationMs<=0)return null;
 if(t>=p.durationMs&&(!play.completed||t!==p.durationMs))return null;
 const active=play.completed||play.visual===true?[]:p.events.filter(e=>e.startMs<=t&&t<e.endMs);
 return {p,t,active,visual:play.visual===true,completed:play.completed===true};
}
function stageRole(r){return r==='voice'||r==='number-melody';}
function kindSignal(role){return role==='ready'?'就绪':role==='prep'?'准备':'开拍';}
function diamond(c,x,y,ink){polygon(c,[[x,y-4],[x+4,y],[x,y+4],[x-4,y]],'#33404c',ink);}
function snapshotTime(e,elapsed){return Number.isFinite(e?.startMs)&&Number.isFinite(e?.endMs)&&e.startMs<=elapsed&&e.endMs>e.startMs&&Object.hasOwn(INK,e.role);}
function deviceTime(q,elapsed){return Number.isFinite(q?.atMs)&&q.atMs<=elapsed&&['ready','prep','launch'].includes(q.role);}
function roomRail(c,p,study,run,reduce){
 const {l,r,bottom}=p.rail,y0={stage:263,pit:286,signal:309},y1={stage:367,pit:392,signal:417};
 text(c,'实际呈现 · 全程',14,241,'#f5d6af',10.8);
 for(const [id,s,color] of [['stage','舞台',INK.voice],['pit','乐池',INK.pit],['signal','无声',INK.prep]]){
  const y=y0[id];rect(c,l,y-6,r-l,12,id==='stage'?'#53434e':id==='pit'?'#3a5159':'#4b455c');text(c,s,14,y,color,9.9);
 }
 if(!run){text(c,'尚未呈现时序',p.w/2,337,'#f2dfc6',11.6,'center');text(c,'只显示已写的绑定；试听或静默呈现后再看交接。',p.w/2,355,'#ddcfc6',9.7,'center');return;}
 const ms=run.p.durationMs,unit=study.tickMs,seen=clip(run.t,0,ms),shown=reduce&&!run.completed?Math.floor(seen/unit)*unit:seen,cursor=shown;
 const ev=run.p.events.filter(e=>snapshotTime(e,shown)),sig=run.p.signals.filter(d=>deviceTime(d,shown));
 const x0=t=>l+(r-l)*clip(t/ms,0,1);
 function rows(x,a,b,ys){
  for(const e of ev){const lo=Math.max(a,e.startMs),hi=Math.min(b,shown,e.endMs);if(hi<=lo)continue;const y=ys[stageRole(e.role)?'stage':'pit'],w=x(hi)-x(lo);
   rect(c,x(lo),y-2,w,4,run.active.includes(e)?'#fff1ca':INK[e.role]);}
  for(const e of sig)if(e.atMs>=a&&e.atMs<=b)diamond(c,x(e.atMs),ys.signal,INK[e.role]);
 }
 text(c,LABEL[run.p.scope]+' · '+run.p.take.toUpperCase(),p.w-14,241,'#f0dec7',10.7,'right');
 for(const t of [0,ms/4,ms/2,3*ms/4,ms])line(c,[[x0(t),254],[x0(t),317]],'#a39b8d78',.7);
 rows(x0,0,ms,y0);
 if(!run.completed)line(c,[[x0(cursor),249],[x0(cursor),319]],'#fff0d0',1.35);
 const launch=sig.find(e=>e.role==='launch');
 if(!launch){text(c,'开拍尚未呈现',14,335,'#f3d5a4',10.9);text(c,'走到写入的第一拍，才展开它前后的时序。',p.w/2,359,'#ead7c5',9.7,'center');return;}
 const a=Math.max(0,launch.atMs-12*unit),b=Math.min(ms,launch.atMs+12*unit),x=t=>l+(r-l)*clip((t-a)/(b-a),0,1);
 text(c,'第一拍前后',14,335,'#f6d9a8',10.8);text(c,(a/unit)+'–'+(b/unit)+' 格',p.w-14,335,'#eddfc8',10.2,'right');
 for(const [id,n,color] of [['stage','舞台',INK.voice],['pit','乐池',INK.pit],['signal','无声',INK.prep]]){
  rect(c,l,y1[id]-7,r-l,14,id==='stage'?'#57464e':id==='pit'?'#3c535b':'#504a60');text(c,n,14,y1[id],color,9.9);
 }
 const every=Math.max(3,Math.ceil(23*(b-a)/unit/(r-l)));
 for(let k=a/unit;k<=b/unit;k++){
  const xx=x(k*unit);line(c,[[xx,348],[xx,Math.min(bottom,429)]],k%every===0?'#abaa997b':'#89968a45',k%every===0?.88:.52);
 }
 for(let t=launch.atMs;t<=Math.min(shown,b);t+=study.numberBeatTicks*unit)line(c,[[x(t),350],[x(t),403]],t===launch.atMs?'#f9d497':'#d5b57581',t===launch.atMs?1.35:.65);
 rows(x,a,b,y1);
 if(!run.completed&&cursor>=a&&cursor<=b)line(c,[[x(cursor),345],[x(cursor),Math.min(bottom,429)]],'#fff0d0',1.35);
}
function brief(b){
 if(!b||!Object.hasOwn(ANCHOR,b.anchor)||!Number.isFinite(b.offset))return '未写入';
 if(b.anchor==='absolute')return '固定第 '+b.offset+' 格';
 return ANCHOR[b.anchor]+' '+(b.offset>0?'+':'')+b.offset;
}
export function drawOperaPitHandoff(c,p,study,view={}){
 if(!c||!p||!study||!p.targets.length)return p;
 c.save();const d=backdrop(c,p,study),run=accepted(study,view.play),active=run?.active??[];
 const spoken=active.some(e=>e.role==='voice'),stageNumber=active.some(e=>e.role==='number-melody'),pitNumber=active.some(e=>e.role==='number-bass');
 const pitHit=active.some(e=>e.role==='pit'||e.role==='pit-fixed');
 if(spoken||stageNumber)halo(c,...d.stage,Math.min(49,p.w*.16),stageNumber?'#f4ca8188':'#e8b8a680');
 if(pitHit||pitNumber)halo(c,...d.pit,Math.min(43,p.w*.15),pitNumber?'#cde5a786':'#9bdbbc81');
 text(c,'上下两层',13,17,'#ffdab0',12);text(c,run?(run.completed?'上次呈现 · ':run.visual?'静默 · ':'试听 · ')+(run.p.version==='draft'?'当前稿':'原稿'):'已写入的绑定',p.w-13,17,'#f4e5d4',10.7,'right');
 text(c,stageNumber?'台上 · 新段':spoken?'台上 · 台词式轮廓':'舞台上层',d.stage[0],d.stage[1]-5,'#fff0d8',11.7,'center');
 text(c,pitNumber?'乐池 · 新段':pitHit?'乐池 · 承接有声':'乐池下层',d.pit[0],171,'#f2e5d4',10.7,'center');
 const reached=run?.p.signals.filter(q=>deviceTime(q,run.t)).at(-1);
 text(c,reached?'已过无声'+kindSignal(reached.role):'低指挥台',d.desk.x,d.desk.y-21,'#f5d7ad',9.65,'center');
 for(const t of p.targets){
  const sel=t.value===p.slot,col=t.value.startsWith('support')?INK.pit:t.value==='prep'?INK.prep:INK.launch;
  rect(c,t.left,t.top,t.w,t.h,sel?col:'#384553',col);
  text(c,LABEL[t.value],t.x,t.y-5,sel?'#2d3c48':col,12.1,'center',750);
  text(c,brief(view.draft?.[t.value]),t.x,t.y+11,sel?'#444957':'#f1dfd6',9.3,'center');
 }
 roomRail(c,p,study,run,view.reducedMotion);c.restore();return p;
}
