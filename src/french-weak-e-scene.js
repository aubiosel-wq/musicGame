// Two different objects: a poem-count shelf and an immutable music clock.
// No expected e, grade, phoneme or human performance enters the renderer.
const PICKS=['brume','ending'];
const NOTES=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const clip=(n,a,b)=>Math.min(b,Math.max(a,n));
const valid=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const name=n=>Number.isInteger(n)&&valid(n,0,127)?NOTES[n%12]+(Math.floor(n/12)-1):'–';
const targetsOf=s=>PICKS.map(id=>s?.targets?.find?.(t=>t.id===id)).filter(Boolean);
function hitBox(kind,value,x,y,w,h=44){
 return {kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};
}
export function projectFrenchWeakE(w,h,study,view={}){
 if(!valid(w,1,Number.MAX_VALUE)||!valid(h,1,Number.MAX_VALUE)||
  !valid(study?.tickMs,1,10000)||!valid(study?.durationMs,1,60000)||!Array.isArray(study.notes))return null;
 const words=targetsOf(study), take=words.some(t=>t.id===view.target)?view.target:words[0]?.id;
 const clock={left:42,right:w-17,voice:189,piano:233,markers:[253,268]};
 const x=ms=>clock.left+(clock.right-clock.left)*clip(ms/study.durationMs,0,1);
 const available=w>=216&&h>=455&&words.length===2, hits=[];
 if(available){
  words.forEach((t,i)=>hits.push(hitBox('target',t.id,w*(i?.75:.25),87,Math.min(150,(w-36)/2))));
  for(const [i,n] of study.notes.slice(0,6).entries()){
   if(!/^n[1-6]$/.test(n?.id))continue;
   hits.push(hitBox('anchor',n.id,w*((i%3+.5)/3),315+50*Math.floor(i/3),Math.min(148,(w-32)/3)));
  }
  hits.push(hitBox('anchor','none',w/2,415,Math.min(172,w-36)));
 }
 return {w,h,clock,x,words,take,available,targets:hits};
}
export function hitFrenchWeakE(p,x,y){
 if(!p?.available||!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=p.w||y>=p.h)return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
function seg(c,points,ink,width=1){
 c.beginPath();c.moveTo(...points[0]);for(const x of points.slice(1))c.lineTo(...x);
 c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function poly(c,points,fill,edge){
 c.beginPath();c.moveTo(...points[0]);for(const x of points.slice(1))c.lineTo(...x);c.closePath();c.fillStyle=fill;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function rect(c,x,y,w,h,fill,edge){
 if(w<=0||h<=0)return;
 if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x,y,w,h);}
}
function text(c,s,x,y,col='#f5e9d5',fs=11,align='left',max=Infinity,weight=650){
 c.font=weight+' '+fs+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;
 if(Number.isFinite(max))c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function diamond(c,x,y,col){
 poly(c,[[x,y-5],[x+4,y],[x,y+5],[x-4,y]],'#344953',col);
}
const BRASS='#efcaa0', PALE='#f3e8d5', SOFT='#d9e1d6', MINT='#b2d5c5';
const pickText=v=>v===true?'已写：计入':v===false?'已写：不计':'诗律尚未写';
function plate(c,t,hot,upper,lower){
 rect(c,t.left+2,t.top+4,t.w,t.h,'#20313b7e');
 rect(c,t.left,t.top,t.w,t.h,hot?BRASS:'#3e5560',hot?'#ffe4b6':'#bdaf99');
 text(c,upper,t.x,t.y-6,hot?'#2b3c41':PALE,11.3,'center',t.w-10,740);
 text(c,lower,t.x,t.y+10,hot?'#344752':SOFT,9.0,'center',t.w-10);
}
function shelves(c,p,study,draft){
 const {h,w}=p,g=c.createLinearGradient(0,0,0,h);
 g.addColorStop(0,'#303d48');g.addColorStop(.38,'#536663');g.addColorStop(1,'#2a424e');
 rect(c,0,0,w,h,g);
 poly(c,[[19,44],[w-20,44],[w-7,108],[10,108]],'#677166','#bcac8e');
 poly(c,[[10,108],[w-7,108],[w-6,117],[8,117]],'#3e5151','#9f9b86');
 for(const x of [21,w-21])seg(c,[[x,111],[x+(x<25?-3:3),131]],'#b9a286',1.5);
 text(c,'诗律计数 · 不使用音符时钟',12,17,BRASS,11.2);
 if(typeof study.text==='string')text(c,study.text,w/2,42,PALE,11,'center',w-30);
 p.targets.filter(t=>t.kind==='target').forEach(t=>{
  const word=p.words.find(x=>x.id===t.value)?.word??t.value;
  plate(c,t,t.value===p.take,word,pickText(draft?.verse?.[t.value]));
 });
 poly(c,[[18,135],[w-20,135],[w-7,285],[8,285]],'#465e65','#a6a98f');
 rect(c,8,285,w-16,4,'#243c49','#889d96');
 text(c,'谱面分配 · 固定音核与钢琴',13,151,BRASS,11.2,'left',w-26);
 text(c,'下方实线起字；空心钉延续音节',13,166,SOFT,9.7,'left',w-26);
}
function duration(c,x,y,a,b,col,showStart=true){
 rect(c,x(a),y-4,x(b)-x(a),8,col);
 if(showStart)seg(c,[[x(a),y-6],[x(a),y+6]],'#f6eacb',.95);
}
function score(c,p,study,view){
 const {x,clock,w}=p,dt=study.tickMs,span=study.durationMs;
 const rows=[['音核',clock.voice],['钢琴',clock.piano],['提示',clock.markers[0]],['提示',clock.markers[1]]];
 for(const [name,y] of rows){text(c,name,13,y,SOFT,9.5);seg(c,[[clock.left,y],[clock.right,y]],'#91a59b',.75);}
 for(const n of study.notes){
  const a=n?.atTick*dt,b=n?.endTick*dt;
  if(!valid(a,0,span)||!valid(b,0,span)||b<=a)continue;
  duration(c,x,clock.voice,a,b,n.syllabic==='continue'?MINT:BRASS,n.syllabic!=='continue');
  text(c,name(n.midi),(x(a)+x(b))/2,clock.voice-12,PALE,8.8,'center',Math.max(10,x(b)-x(a)-2));
  if(typeof n.lyric==='string')text(c,n.lyric,(x(a)+x(b))/2,clock.voice+20,n.syllabic==='continue'?MINT:PALE,8.8,'center',Math.max(10,x(b)-x(a)-2));
  if(n.syllabic==='continue')diamond(c,x(a),clock.voice+10,MINT);
  else seg(c,[[x(a),clock.voice+5],[x(a),clock.voice+11]],BRASS,1.1);
 }
 if(Array.isArray(view.piano))for(const n of view.piano){
  if(n?.role!=='piano'||!valid(n.startMs,0,span)||!valid(n.endMs,0,span)||n.endMs<=n.startMs)continue;
  duration(c,x,clock.piano,n.startMs,n.endMs,MINT);
 }
 const answer=study.answerTick*dt;
 if(valid(answer,0,span)){
  seg(c,[[x(answer),clock.piano-8],[x(answer),clock.piano+8]],MINT,1);
  const at=clip(x(answer),49,w-65);
  text(c,'固定琴回应',at,clock.piano-12,SOFT,8.8,'center');
 }
 for(const [i,word] of p.words.entries()){
  const choice=view.draft?.anchors?.[word.id],y=clock.markers[i];
  const n=study.notes.find(o=>o.id===choice), at=n?.atTick*dt;
  if(choice==='none'){text(c,word.word+'：明确没有',clock.left+4,y,SOFT,9.0,'left',w-64);continue;}
  if(!n||!valid(at,0,span))continue;
  const ev=Array.isArray(view.markers)?view.markers.find(z=>z?.role==='marker'&&z.target===word.id&&z.note===choice&&z.startMs===at&&valid(z.endMs,at,span)):null;
  if(ev&&ev.endMs>at)rect(c,x(at),y-2,x(ev.endMs)-x(at),4,BRASS);
  diamond(c,x(at),y,BRASS);
  const right=x(at)>w*.60;
  text(c,word.word,x(at)+(right?-7:7),y,PALE,9.1,right?'right':'left',Math.max(30,w*.34));
 }
 const play=view.play;
 if(play?.id===study.id&&play.running!==false&&valid(play.elapsedMs,0,span-1e-6)){
  const t=view.reducedMotion?Math.floor(play.elapsedMs/dt)*dt:play.elapsedMs;
  seg(c,[[x(t),clock.voice-6],[x(t),clock.piano+7]],'#fff4d0',1.25);
 }
 const y=281;
 text(c,'0 ms',clock.left,y,SOFT,8.7,'left');
 text(c,span+' ms',clock.right,y,SOFT,8.7,'right');
}
export function drawFrenchWeakE(c,p,study,view={}){
 if(!c||!p?.available||!study)return p;
 c.save();shelves(c,p,study,view.draft);score(c,p,study,view);
 for(const t of p.targets.filter(t=>t.kind==='anchor')){
  const n=study.notes.find(q=>q.id===t.value);
  const hot=view.pendingAnchor===t.value;
  if(t.value==='none')plate(c,t,hot,'明确没有独立起音','只预选，写入才生效');
  else plate(c,t,hot,'音 '+t.value.slice(1),n?.syllabic==='continue'?'延续已开始的音节':'谱上有起字位置');
 }
 text(c,'空心提示标记不是唱出的弱 e',p.w/2,p.h-12,SOFT,9.6,'center',p.w-24);
 c.restore();return p;
}
